"""Draining the queue: claim what is due, ask again, then deliver."""

import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.modules.notifications.anchors import ReminderTargets
from app.modules.notifications.domain import (
    DISPATCH_GRACE,
    ScheduledReminderStatus,
    as_utc,
)
from app.modules.notifications.models import PushSubscription, ReminderRule, ScheduledReminder
from app.modules.notifications.push import PushOutcome, PushSender, ReminderPayload
from app.modules.notifications.repository import ReminderSchedulingRepository

logger = logging.getLogger(__name__)

#: Enough that a backlog clears in a few ticks, small enough that one slow push
#: service cannot hold the loop for a whole tick.
DISPATCH_BATCH_SIZE = 100
MAX_ERROR_LENGTH = 500


@dataclass(frozen=True, slots=True)
class DispatchResult:
    sent: int = 0
    skipped: int = 0
    failed: int = 0


class ReminderDispatcher:
    """Sends the reminders that are due and writes off the ones that are not.

    Everything is asked twice.  Minutes pass between queueing a moment and
    reaching it, and in those minutes the task can be finished, the habit logged
    or the rule switched off — so the queue decides *when*, and this decides
    whether it still means anything.
    """

    def __init__(self, repository: ReminderSchedulingRepository, sender: PushSender) -> None:
        self._repository = repository
        self._sender = sender

    async def run(self, *, now: datetime | None = None) -> DispatchResult:
        moment = now or datetime.now(UTC)
        claimed = await self._repository.claim_due(now=moment, limit=DISPATCH_BATCH_SIZE)
        if not claimed:
            return DispatchResult()
        rules = await self._repository.get_rules(
            rule_ids=[reminder.rule_id for reminder in claimed]
        )
        days = [reminder.target_day for reminder in claimed]
        targets = await self._repository.load_targets(
            rules=list(rules.values()), start_day=min(days), end_day=max(days)
        )
        subscriptions = await self._repository.subscriptions_by_profile(
            profile_ids={reminder.profile_id for reminder in claimed}
        )

        sent = 0
        skipped = 0
        failed = 0
        for reminder in claimed:
            rule = rules.get(reminder.rule_id)
            title = None if rule is None else targets.title(rule=rule)
            reason = self._suppression_reason(
                rule=rule, reminder=reminder, targets=targets, moment=moment
            )
            if reason is not None or rule is None or title is None:
                self._write_off(reminder, reason or "The item no longer exists.")
                skipped += 1
                continue
            try:
                await self._deliver(
                    reminder=reminder,
                    rule=rule,
                    title=title,
                    devices=subscriptions.get(reminder.profile_id, []),
                    moment=moment,
                )
            except Exception:
                logger.exception("Reminder %s could not be dispatched.", reminder.id)
                reminder.status = ScheduledReminderStatus.FAILED
                reminder.last_error = "The reminder could not be dispatched."
                failed += 1
            else:
                sent += 1
        await self._repository.flush()
        return DispatchResult(sent=sent, skipped=skipped, failed=failed)

    async def _deliver(
        self,
        *,
        reminder: ScheduledReminder,
        rule: ReminderRule,
        title: str,
        devices: list[PushSubscription],
        moment: datetime,
    ) -> None:
        payload = ReminderPayload(
            kind=rule.item_type,
            title=title,
            offset_minutes=rule.offset_minutes,
            due_at=as_utc(reminder.fire_at) + timedelta(minutes=rule.offset_minutes),
            scheduled_id=reminder.id,
            rule_id=rule.id,
        )
        failures: list[str] = []
        for device in devices:
            result = await self._sender.send(subscription=device, payload=payload)
            if result.outcome == PushOutcome.DELIVERED:
                device.last_success_at = moment
                device.failure_count = 0
            elif result.outcome == PushOutcome.EXPIRED:
                # The push service says this device is gone; keeping the row would
                # only buy the same rejection tomorrow.
                await self._repository.delete_subscription(device)
            else:
                device.failure_count += 1
                failures.append(result.detail or "The push was rejected.")
        reminder.status = ScheduledReminderStatus.SENT
        reminder.sent_at = moment
        # The in-app card reads the same row, and on iOS it is the only place the
        # two buttons exist.  So a reminder no device accepted is still delivered:
        # the push failure is recorded next to it instead of hiding it.
        reminder.last_error = "; ".join(failures)[:MAX_ERROR_LENGTH] or None

    @staticmethod
    def _suppression_reason(
        *,
        rule: ReminderRule | None,
        reminder: ScheduledReminder,
        targets: ReminderTargets,
        moment: datetime,
    ) -> str | None:
        if rule is None:
            return "The rule no longer exists."
        if not rule.is_enabled:
            return "The reminder was switched off."
        if moment - as_utc(reminder.fire_at) > DISPATCH_GRACE:
            # Arriving hours late reads as a bug rather than a nudge, so a moment
            # the server slept through is written off instead of sent.
            return "The reminder is older than the grace period."
        if not targets.needs_reminder(rule=rule, day=reminder.target_day):
            return "The item is already settled for this day."
        return None

    @staticmethod
    def _write_off(reminder: ScheduledReminder, reason: str) -> None:
        reminder.status = ScheduledReminderStatus.SKIPPED
        reminder.last_error = reason

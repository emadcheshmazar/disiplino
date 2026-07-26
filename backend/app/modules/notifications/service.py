"""Application use cases for reminder rules, settings and push subscriptions."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID

from app.modules.notifications.domain import (
    DUE_CARD_WINDOW,
    PushProvider,
    PushSubscriptionNotFoundError,
    ReminderItemType,
    ReminderRuleNotFoundError,
    ScheduledReminderNotFoundError,
    validate_offsets,
    validate_timezone,
)
from app.modules.notifications.models import (
    NotificationSettings,
    PushSubscription,
    ReminderRule,
    ScheduledReminder,
)
from app.modules.notifications.push import PushOutcome, PushSender, ReminderPayload
from app.modules.notifications.repository import NotificationRepository
from app.modules.notifications.schemas import ReminderSettingsPayload

#: The identifiers a test notification carries; it belongs to no rule, and the
#: Service Worker treats a nil id as "this one has no actions".
TEST_REMINDER_ID = UUID(int=0)


@dataclass(frozen=True, slots=True)
class DueReminder:
    """A delivered reminder the user has not decided on yet."""

    scheduled_id: UUID
    rule_id: UUID
    item_type: ReminderItemType
    item_id: UUID
    title: str
    offset_minutes: int
    target_day: date
    fire_at: datetime
    due_at: datetime


@dataclass(frozen=True, slots=True)
class TestPushReport:
    """What a test notification actually managed to reach."""

    devices: int
    delivered: int
    detail: str | None


class NotificationService:
    def __init__(self, repository: NotificationRepository) -> None:
        self._repository = repository

    async def get_settings(self, *, profile_id: UUID) -> NotificationSettings:
        """Read the profile's notification context, creating the defaults once."""
        settings = await self._repository.get_settings(profile_id=profile_id)
        if settings is None:
            settings = await self._repository.create_settings(
                NotificationSettings(profile_id=profile_id)
            )
        return settings

    async def update_settings(
        self,
        *,
        profile_id: UUID,
        fields: set[str],
        timezone: str | None,
        day_end_time: time | None,
        push_enabled: bool | None,
        default_task_offsets: list[int] | None,
        default_habit_offsets: list[int] | None,
        default_goal_offsets: list[int] | None,
        locale: str | None,
    ) -> NotificationSettings:
        settings = await self.get_settings(profile_id=profile_id)
        if "timezone" in fields and timezone is not None:
            settings.timezone = validate_timezone(timezone)
        if "day_end_time" in fields and day_end_time is not None:
            settings.day_end_time = day_end_time
        if "push_enabled" in fields and push_enabled is not None:
            settings.push_enabled = push_enabled
        if "default_task_offsets" in fields and default_task_offsets is not None:
            settings.default_task_offsets = validate_offsets(default_task_offsets)
        if "default_habit_offsets" in fields and default_habit_offsets is not None:
            settings.default_habit_offsets = validate_offsets(default_habit_offsets)
        if "default_goal_offsets" in fields and default_goal_offsets is not None:
            settings.default_goal_offsets = validate_offsets(default_goal_offsets)
        if "locale" in fields and locale is not None:
            settings.locale = locale
        await self._repository.flush()
        return settings

    async def sync_item_rules(
        self,
        *,
        profile_id: UUID,
        item_type: ReminderItemType,
        item_id: UUID,
        payload: ReminderSettingsPayload | None,
        use_defaults: bool = False,
    ) -> list[ReminderRule]:
        """Make an item's reminders match what its form asked for.

        An offset the payload carries is the offset the user wants running, so a
        rule that was silenced from a notification comes back on when its chip is
        selected again.  An offset the payload drops is removed with its pending
        instances.  The item-level switch turns every rule off without losing the
        offsets, because the user is muting the item, not redesigning it.
        """
        if payload is None and not use_defaults:
            return await self.list_item_rules(
                profile_id=profile_id, item_type=item_type, item_id=item_id
            )
        if payload is None:
            settings = await self.get_settings(profile_id=profile_id)
            offsets = validate_offsets(self._default_offsets(settings, item_type))
            is_enabled = True
        else:
            offsets = validate_offsets(payload.offsets_minutes)
            is_enabled = payload.enabled

        existing = await self.list_item_rules(
            profile_id=profile_id, item_type=item_type, item_id=item_id
        )
        by_offset = {rule.offset_minutes: rule for rule in existing}
        for offset, obsolete in by_offset.items():
            if offset not in offsets:
                await self._repository.delete_rule(obsolete)

        rules: list[ReminderRule] = []
        for offset in offsets:
            rule = by_offset.get(offset)
            if rule is None:
                rule = await self._repository.create_rule(
                    self._new_rule(
                        profile_id=profile_id,
                        item_type=item_type,
                        item_id=item_id,
                        offset_minutes=offset,
                        is_enabled=is_enabled,
                    )
                )
            else:
                await self._set_rule_enabled(rule, is_enabled)
            rules.append(rule)
        await self._repository.flush()
        return rules

    async def list_item_rules(
        self, *, profile_id: UUID, item_type: ReminderItemType, item_id: UUID
    ) -> list[ReminderRule]:
        return await self._repository.list_rules_for_items(
            profile_id=profile_id, item_type=item_type, item_ids=[item_id]
        )

    async def rules_by_item(
        self, *, profile_id: UUID, item_type: ReminderItemType, item_ids: Sequence[UUID]
    ) -> dict[UUID, list[ReminderRule]]:
        """Every item's rules in one query, so a list endpoint stays a single read."""
        grouped: dict[UUID, list[ReminderRule]] = {item_id: [] for item_id in item_ids}
        for rule in await self._repository.list_rules_for_items(
            profile_id=profile_id, item_type=item_type, item_ids=list(grouped)
        ):
            grouped[rule.item_id].append(rule)
        return grouped

    async def acknowledge(self, *, profile_id: UUID, scheduled_id: UUID) -> ScheduledReminder:
        """Close one delivered reminder without touching the rule behind it.

        Calling it twice succeeds, because the same tap can arrive from both the
        notification and the in-app card.
        """
        scheduled = await self._repository.get_scheduled(
            profile_id=profile_id, scheduled_id=scheduled_id
        )
        if scheduled is None:
            raise ScheduledReminderNotFoundError
        if scheduled.acknowledged_at is None:
            scheduled.acknowledged_at = datetime.now(UTC)
            await self._repository.flush()
        return scheduled

    async def disable_rule(self, *, profile_id: UUID, rule_id: UUID) -> ReminderRule:
        """Silence one offset of one item for good, leaving its siblings alone."""
        rule = await self._repository.get_rule(profile_id=profile_id, rule_id=rule_id)
        if rule is None:
            raise ReminderRuleNotFoundError
        await self._set_rule_enabled(rule, False)
        await self._repository.flush()
        return rule

    async def list_due(self, *, profile_id: UUID, now: datetime | None = None) -> list[DueReminder]:
        moment = now or datetime.now(UTC)
        rows = await self._repository.list_unacknowledged(
            profile_id=profile_id, since=moment - DUE_CARD_WINDOW
        )
        titles = await self._repository.get_item_titles(
            profile_id=profile_id,
            task_ids=[rule.item_id for _, rule in rows if rule.task_id is not None],
            habit_ids=[rule.item_id for _, rule in rows if rule.habit_id is not None],
            goal_ids=[rule.item_id for _, rule in rows if rule.goal_id is not None],
        )
        due: list[DueReminder] = []
        for scheduled, rule in rows:
            title = titles.get((rule.item_type, rule.item_id))
            if title is None:
                continue
            due.append(
                DueReminder(
                    scheduled_id=scheduled.id,
                    rule_id=rule.id,
                    item_type=rule.item_type,
                    item_id=rule.item_id,
                    title=title,
                    offset_minutes=rule.offset_minutes,
                    target_day=scheduled.target_day,
                    fire_at=scheduled.fire_at,
                    due_at=scheduled.fire_at + timedelta(minutes=rule.offset_minutes),
                )
            )
        return due

    async def list_subscriptions(self, *, profile_id: UUID) -> list[PushSubscription]:
        return await self._repository.list_subscriptions(profile_id=profile_id)

    async def send_test_notification(
        self, *, profile_id: UUID, sender: PushSender, title: str
    ) -> TestPushReport:
        """Prove the whole path works, so a broken key or permission is visible.

        Every other reminder is silent when it fails; this one is the only place
        the user can find out that the browser said yes but the server cannot
        actually reach it.
        """
        devices = await self._repository.list_subscriptions(profile_id=profile_id)
        payload = ReminderPayload(
            kind=ReminderItemType.TASK,
            title=title,
            offset_minutes=0,
            due_at=datetime.now(UTC),
            scheduled_id=TEST_REMINDER_ID,
            rule_id=TEST_REMINDER_ID,
        )
        delivered = 0
        failures: list[str] = []
        for device in devices:
            result = await sender.send(subscription=device, payload=payload)
            if result.outcome == PushOutcome.DELIVERED:
                device.last_success_at = datetime.now(UTC)
                device.failure_count = 0
                delivered += 1
            elif result.outcome == PushOutcome.EXPIRED:
                await self._repository.delete_subscription(device)
                failures.append(result.detail or "The device is no longer subscribed.")
            else:
                device.failure_count += 1
                failures.append(result.detail or "The push was rejected.")
        await self._repository.flush()
        return TestPushReport(
            devices=len(devices), delivered=delivered, detail="; ".join(failures) or None
        )

    async def register_subscription(
        self,
        *,
        profile_id: UUID,
        provider: PushProvider,
        endpoint: str,
        p256dh_key: str | None,
        auth_key: str | None,
        user_agent: str | None,
    ) -> PushSubscription:
        """Claim a device for this profile, whoever registered it last.

        Re-subscribing must not fail: a browser hands out the same endpoint again
        after a permission prompt, and a shared device can switch profiles.
        """
        subscription = await self._repository.get_subscription(
            provider=provider, endpoint=endpoint
        )
        if subscription is None:
            return await self._repository.create_subscription(
                PushSubscription(
                    profile_id=profile_id,
                    provider=provider,
                    endpoint=endpoint,
                    p256dh_key=p256dh_key,
                    auth_key=auth_key,
                    user_agent=user_agent,
                )
            )
        subscription.profile_id = profile_id
        subscription.p256dh_key = p256dh_key
        subscription.auth_key = auth_key
        subscription.user_agent = user_agent
        subscription.failure_count = 0
        await self._repository.flush()
        return subscription

    async def remove_subscription(
        self, *, profile_id: UUID, provider: PushProvider, endpoint: str
    ) -> None:
        subscription = await self._repository.get_subscription(
            provider=provider, endpoint=endpoint
        )
        if subscription is None or subscription.profile_id != profile_id:
            raise PushSubscriptionNotFoundError
        await self._repository.delete_subscription(subscription)

    async def _set_rule_enabled(self, rule: ReminderRule, is_enabled: bool) -> None:
        if rule.is_enabled == is_enabled:
            return
        rule.is_enabled = is_enabled
        rule.disabled_at = None if is_enabled else datetime.now(UTC)
        if not is_enabled:
            await self._repository.delete_pending_scheduled(rule_id=rule.id)

    @staticmethod
    def _new_rule(
        *,
        profile_id: UUID,
        item_type: ReminderItemType,
        item_id: UUID,
        offset_minutes: int,
        is_enabled: bool,
    ) -> ReminderRule:
        rule = ReminderRule(
            profile_id=profile_id,
            offset_minutes=offset_minutes,
            is_enabled=is_enabled,
            disabled_at=None if is_enabled else datetime.now(UTC),
        )
        if item_type == ReminderItemType.TASK:
            rule.task_id = item_id
        elif item_type == ReminderItemType.HABIT:
            rule.habit_id = item_id
        else:
            rule.goal_id = item_id
        return rule

    @staticmethod
    def _default_offsets(
        settings: NotificationSettings, item_type: ReminderItemType
    ) -> list[int]:
        """Copy the profile default instead of pointing at it.

        A later change to the default must not silently rewrite the reminders of
        items that already exist.
        """
        if item_type == ReminderItemType.TASK:
            return list(settings.default_task_offsets)
        if item_type == ReminderItemType.HABIT:
            return list(settings.default_habit_offsets)
        return list(settings.default_goal_offsets)

"""Turning reminder rules into the exact moments of the next two days."""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from app.modules.notifications.domain import (
    DISPATCH_GRACE,
    MATERIALIZATION_HORIZON,
    ProfileClock,
    ScheduledReminderStatus,
    anchor_at,
    as_utc,
    fire_at,
)
from app.modules.notifications.models import ScheduledReminder
from app.modules.notifications.repository import ReminderSchedulingRepository


@dataclass(frozen=True, slots=True)
class MaterializationResult:
    created: int = 0
    updated: int = 0
    removed: int = 0


class ReminderMaterializer:
    """Keeps the queue equal to what the rules currently mean.

    Every pass recomputes the window from scratch and corrects what it finds, so
    moving a task, renaming a timezone or shifting the end of day takes effect on
    its own.  The `tasks`, `habits` and `goals` modules never have to announce a
    change, which is the only way three modules stay unaware of this one.
    """

    def __init__(self, repository: ReminderSchedulingRepository) -> None:
        self._repository = repository

    async def run(self, *, now: datetime | None = None) -> MaterializationResult:
        moment = now or datetime.now(UTC)
        rules = await self._repository.list_enabled_rules()
        if not rules:
            return MaterializationResult()
        clocks = await self._repository.get_profile_clocks(
            profile_ids={rule.profile_id for rule in rules}
        )
        # A profile that turned notifications off keeps no queue at all, so
        # turning them back on cannot release a burst of stale reminders.
        removed = await self._repository.delete_pending_for_rules(
            rule_ids=[rule.id for rule in rules if not clocks[rule.profile_id].push_enabled]
        )
        live_rules = [rule for rule in rules if clocks[rule.profile_id].push_enabled]
        if not live_rules:
            return MaterializationResult(removed=removed)

        candidates = {
            rule.id: self._candidate_days(
                clock=clocks[rule.profile_id], offset_minutes=rule.offset_minutes, moment=moment
            )
            for rule in live_rules
        }
        every_day = [day for days in candidates.values() for day in days]
        first_day, last_day = min(every_day), max(every_day)
        targets = await self._repository.load_targets(
            rules=live_rules, start_day=first_day, end_day=last_day
        )
        stored = await self._repository.list_scheduled_in_range(
            rule_ids=[rule.id for rule in live_rules], start_day=first_day, end_day=last_day
        )
        stored_by_rule: dict[UUID, dict[date, ScheduledReminder]] = {}
        for reminder in stored:
            stored_by_rule.setdefault(reminder.rule_id, {})[reminder.target_day] = reminder

        created = 0
        updated = 0
        obsolete: list[UUID] = []
        for rule in live_rules:
            wanted: dict[date, datetime] = {}
            for day in candidates[rule.id]:
                if not targets.needs_reminder(rule=rule, day=day):
                    continue
                anchor = anchor_at(
                    day=day,
                    due_time=targets.due_time(rule=rule),
                    day_end_time=clocks[rule.profile_id].day_end_time,
                    timezone=clocks[rule.profile_id].timezone,
                )
                when = fire_at(anchor, rule.offset_minutes)
                if moment - DISPATCH_GRACE <= when <= moment + MATERIALIZATION_HORIZON:
                    wanted[day] = when
            queued = stored_by_rule.get(rule.id, {})
            for day, when in wanted.items():
                existing = queued.get(day)
                if existing is None:
                    await self._repository.add_scheduled(
                        ScheduledReminder(
                            rule_id=rule.id,
                            profile_id=rule.profile_id,
                            target_day=day,
                            fire_at=when,
                            status=ScheduledReminderStatus.PENDING,
                        )
                    )
                    created += 1
                elif (
                    existing.status == ScheduledReminderStatus.PENDING
                    and as_utc(existing.fire_at) != when
                ):
                    # The item moved; a queued row follows it rather than firing
                    # at the moment the item used to have.
                    existing.fire_at = when
                    updated += 1
            obsolete.extend(
                reminder.id
                for day, reminder in queued.items()
                if day not in wanted and reminder.status == ScheduledReminderStatus.PENDING
            )
        removed += await self._repository.delete_scheduled(scheduled_ids=obsolete)
        await self._repository.flush()
        return MaterializationResult(created=created, updated=updated, removed=removed)

    @staticmethod
    def _candidate_days(
        *, clock: ProfileClock, offset_minutes: int, moment: datetime
    ) -> list[date]:
        """The local days whose anchor could fire inside the window.

        A reminder counts back from its anchor, so the search starts at the
        anchor rather than at today: "a week before" a goal three days from now
        is already in the past, while "a week before" one nine days out is not.
        """
        zone = ZoneInfo(clock.timezone)
        offset = timedelta(minutes=offset_minutes)
        first = (moment - DISPATCH_GRACE + offset).astimezone(zone).date()
        last = (moment + MATERIALIZATION_HORIZON + offset).astimezone(zone).date()
        # One day of slack on each side, because a day that gains or loses an hour
        # can push its own anchor outside the range these two bounds describe.
        span = (last - first).days + 2
        return [first + timedelta(days=step) for step in range(-1, span)]

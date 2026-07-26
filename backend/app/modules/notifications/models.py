"""Persistence models owned by the notifications module."""

from datetime import date, datetime, time
from uuid import UUID, uuid4

from app.core.database import Base
from app.modules.notifications.domain import (
    DEFAULT_DAY_END_TIME,
    DEFAULT_GOAL_OFFSETS,
    DEFAULT_HABIT_OFFSETS,
    DEFAULT_LOCALE,
    DEFAULT_TASK_OFFSETS,
    DEFAULT_TIMEZONE,
    PushProvider,
    ReminderItemType,
    ScheduledReminderStatus,
)
from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Time,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship


class NotificationSettings(Base):
    """The per-profile context every anchor is computed in."""

    __tablename__ = "notification_settings"

    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        primary_key=True,
    )
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default=DEFAULT_TIMEZONE)
    day_end_time: Mapped[time] = mapped_column(Time, nullable=False, default=DEFAULT_DAY_END_TIME)
    push_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    default_task_offsets: Mapped[list[int]] = mapped_column(
        JSON, nullable=False, default=lambda: list(DEFAULT_TASK_OFFSETS)
    )
    default_habit_offsets: Mapped[list[int]] = mapped_column(
        JSON, nullable=False, default=lambda: list(DEFAULT_HABIT_OFFSETS)
    )
    default_goal_offsets: Mapped[list[int]] = mapped_column(
        JSON, nullable=False, default=lambda: list(DEFAULT_GOAL_OFFSETS)
    )
    locale: Mapped[str] = mapped_column(String(8), nullable=False, default=DEFAULT_LOCALE)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class ReminderRule(Base):
    """One reminder of one item, stored as a distance to that item's anchor.

    The owning item is three nullable foreign keys with a check constraint rather
    than a polymorphic id, so deleting a task, habit or goal takes its reminders
    with it instead of leaving rows that point at nothing.
    """

    __tablename__ = "reminder_rules"
    __table_args__ = (
        CheckConstraint(
            "(CASE WHEN task_id IS NULL THEN 0 ELSE 1 END)"
            " + (CASE WHEN habit_id IS NULL THEN 0 ELSE 1 END)"
            " + (CASE WHEN goal_id IS NULL THEN 0 ELSE 1 END) = 1",
            name="ck_reminder_rules_exactly_one_item",
        ),
        UniqueConstraint("task_id", "offset_minutes", name="uq_reminder_rules_task_offset"),
        UniqueConstraint("habit_id", "offset_minutes", name="uq_reminder_rules_habit_offset"),
        UniqueConstraint("goal_id", "offset_minutes", name="uq_reminder_rules_goal_offset"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    task_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=True, index=True
    )
    habit_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("habits.id", ondelete="CASCADE"), nullable=True, index=True
    )
    goal_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("goals.id", ondelete="CASCADE"), nullable=True, index=True
    )
    offset_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    #: When the rule was last switched off, so a silenced reminder stays visible
    #: in the item's form as something the user can turn back on.
    disabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
    scheduled_reminders: Mapped[list["ScheduledReminder"]] = relationship(
        back_populates="rule", cascade="all, delete-orphan"
    )

    @property
    def item_type(self) -> ReminderItemType:
        if self.task_id is not None:
            return ReminderItemType.TASK
        if self.habit_id is not None:
            return ReminderItemType.HABIT
        return ReminderItemType.GOAL

    @property
    def item_id(self) -> UUID:
        item_id = self.task_id or self.habit_id or self.goal_id
        if item_id is None:
            raise ValueError("A reminder rule must belong to a task, a habit or a goal.")
        return item_id


class ScheduledReminder(Base):
    """One rule on one local day, resolved to a UTC moment.

    The unique key is the idempotency key: the materializer re-runs every tick and
    upserts against it, so a rescheduled item corrects its row instead of adding one.
    """

    __tablename__ = "scheduled_reminders"
    __table_args__ = (
        UniqueConstraint("rule_id", "target_day", name="uq_scheduled_reminders_rule_day"),
        Index("ix_scheduled_reminders_status_fire_at", "status", "fire_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    rule_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("reminder_rules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_day: Mapped[date] = mapped_column(Date, nullable=False)
    fire_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[ScheduledReminderStatus] = mapped_column(
        Enum(ScheduledReminderStatus, native_enum=False, length=16),
        nullable=False,
        default=ScheduledReminderStatus.PENDING,
    )
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_error: Mapped[str | None] = mapped_column(String(500), nullable=True)
    rule: Mapped[ReminderRule] = relationship(back_populates="scheduled_reminders")


class PushSubscription(Base):
    """A single device the profile can be reached on."""

    __tablename__ = "push_subscriptions"
    __table_args__ = (
        UniqueConstraint("provider", "endpoint", name="uq_push_subscriptions_provider_endpoint"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider: Mapped[PushProvider] = mapped_column(
        Enum(PushProvider, native_enum=False, length=16),
        nullable=False,
        default=PushProvider.WEB_PUSH,
    )
    #: The push service URL for Web Push, or the device token for FCM and APNs.
    endpoint: Mapped[str] = mapped_column(String(512), nullable=False)
    p256dh_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    auth_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    last_success_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    failure_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

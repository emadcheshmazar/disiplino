from datetime import date, datetime
from enum import StrEnum
from uuid import UUID, uuid4

from app.core.database import Base
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship


class GoalStatus(StrEnum):
    ACTIVE = "active"
    COMPLETED = "completed"


class GoalLinkType(StrEnum):
    TASK = "task"
    HABIT = "habit"


class Goal(Base):
    __tablename__ = "goals"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    target_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[GoalStatus] = mapped_column(
        Enum(GoalStatus, native_enum=False, length=16), default=GoalStatus.ACTIVE
    )
    show_on_today: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    image_storage_key: Mapped[str | None] = mapped_column(String(160), nullable=True)
    image_content_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    actions: Mapped[list["GoalAction"]] = relationship(
        back_populates="goal", cascade="all, delete-orphan", order_by="GoalAction.created_at"
    )

    @property
    def has_image(self) -> bool:
        return self.image_storage_key is not None


class GoalAction(Base):
    __tablename__ = "goal_actions"
    __table_args__ = (
        UniqueConstraint("goal_id", "item_type", "item_id", name="uq_goal_actions_goal_item"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    goal_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("goals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_type: Mapped[GoalLinkType] = mapped_column(
        Enum(GoalLinkType, native_enum=False, length=16), nullable=False
    )
    item_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    goal: Mapped[Goal] = relationship(back_populates="actions")

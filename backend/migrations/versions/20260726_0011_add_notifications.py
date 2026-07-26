"""Add notification settings, reminder rules, scheduled reminders and push subscriptions.

Revision ID: 20260726_0011
Revises: 20260725_0010
Create Date: 2026-07-26 00:11:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260726_0011"
down_revision: str | None = "20260725_0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "notification_settings",
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column(
            "timezone", sa.String(length=64), nullable=False, server_default="Asia/Tehran"
        ),
        sa.Column(
            "day_end_time", sa.Time(), nullable=False, server_default=sa.text("'22:00:00'")
        ),
        sa.Column("push_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("default_task_offsets", sa.JSON(), nullable=False),
        sa.Column("default_habit_offsets", sa.JSON(), nullable=False),
        sa.Column("default_goal_offsets", sa.JSON(), nullable=False),
        sa.Column("locale", sa.String(length=8), nullable=False, server_default="fa"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("profile_id"),
    )
    op.create_table(
        "reminder_rules",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("task_id", sa.Uuid(), nullable=True),
        sa.Column("habit_id", sa.Uuid(), nullable=True),
        sa.Column("goal_id", sa.Uuid(), nullable=True),
        sa.Column("offset_minutes", sa.Integer(), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("disabled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "(CASE WHEN task_id IS NULL THEN 0 ELSE 1 END)"
            " + (CASE WHEN habit_id IS NULL THEN 0 ELSE 1 END)"
            " + (CASE WHEN goal_id IS NULL THEN 0 ELSE 1 END) = 1",
            name="ck_reminder_rules_exactly_one_item",
        ),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["habit_id"], ["habits.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("goal_id", "offset_minutes", name="uq_reminder_rules_goal_offset"),
        sa.UniqueConstraint("habit_id", "offset_minutes", name="uq_reminder_rules_habit_offset"),
        sa.UniqueConstraint("task_id", "offset_minutes", name="uq_reminder_rules_task_offset"),
    )
    op.create_index(op.f("ix_reminder_rules_goal_id"), "reminder_rules", ["goal_id"], unique=False)
    op.create_index(
        op.f("ix_reminder_rules_habit_id"), "reminder_rules", ["habit_id"], unique=False
    )
    op.create_index(
        op.f("ix_reminder_rules_profile_id"), "reminder_rules", ["profile_id"], unique=False
    )
    op.create_index(op.f("ix_reminder_rules_task_id"), "reminder_rules", ["task_id"], unique=False)
    op.create_table(
        "scheduled_reminders",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rule_id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("target_day", sa.Date(), nullable=False),
        sa.Column("fire_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="pending"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.String(length=500), nullable=True),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["rule_id"], ["reminder_rules.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("rule_id", "target_day", name="uq_scheduled_reminders_rule_day"),
    )
    op.create_index(
        op.f("ix_scheduled_reminders_profile_id"),
        "scheduled_reminders",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_scheduled_reminders_rule_id"), "scheduled_reminders", ["rule_id"], unique=False
    )
    op.create_index(
        "ix_scheduled_reminders_status_fire_at",
        "scheduled_reminders",
        ["status", "fire_at"],
        unique=False,
    )
    op.create_table(
        "push_subscriptions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("provider", sa.String(length=16), nullable=False, server_default="web_push"),
        sa.Column("endpoint", sa.String(length=512), nullable=False),
        sa.Column("p256dh_key", sa.String(length=255), nullable=True),
        sa.Column("auth_key", sa.String(length=255), nullable=True),
        sa.Column("user_agent", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("last_success_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("failure_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider", "endpoint", name="uq_push_subscriptions_provider_endpoint"
        ),
    )
    op.create_index(
        op.f("ix_push_subscriptions_profile_id"),
        "push_subscriptions",
        ["profile_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_push_subscriptions_profile_id"), table_name="push_subscriptions")
    op.drop_table("push_subscriptions")
    op.drop_index("ix_scheduled_reminders_status_fire_at", table_name="scheduled_reminders")
    op.drop_index(op.f("ix_scheduled_reminders_rule_id"), table_name="scheduled_reminders")
    op.drop_index(op.f("ix_scheduled_reminders_profile_id"), table_name="scheduled_reminders")
    op.drop_table("scheduled_reminders")
    op.drop_index(op.f("ix_reminder_rules_task_id"), table_name="reminder_rules")
    op.drop_index(op.f("ix_reminder_rules_profile_id"), table_name="reminder_rules")
    op.drop_index(op.f("ix_reminder_rules_habit_id"), table_name="reminder_rules")
    op.drop_index(op.f("ix_reminder_rules_goal_id"), table_name="reminder_rules")
    op.drop_table("reminder_rules")
    op.drop_table("notification_settings")

"""Add Habit/HabitLog and Daily Journal persistence.

Revision ID: 20260721_0004
Revises: 20260721_0003
Create Date: 2026-07-21 00:04:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260721_0004"
down_revision: str | None = "20260721_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "habits",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("schedule", sa.String(length=16), nullable=False),
        sa.Column("weekdays", sa.JSON(), nullable=False),
        sa.Column("minimum_value", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("unit", sa.String(length=24), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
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
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_habits_profile_id"), "habits", ["profile_id"], unique=False)
    op.create_table(
        "habit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("habit_id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("is_completed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("value", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column(
            "recorded_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(["habit_id"], ["habits.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("habit_id", "day", name="uq_habit_logs_habit_day"),
    )
    op.create_index(op.f("ix_habit_logs_day"), "habit_logs", ["day"], unique=False)
    op.create_index(op.f("ix_habit_logs_habit_id"), "habit_logs", ["habit_id"], unique=False)
    op.create_index(op.f("ix_habit_logs_profile_id"), "habit_logs", ["profile_id"], unique=False)
    op.create_table(
        "daily_entries",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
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
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("profile_id", "day", name="uq_daily_entries_profile_day"),
    )
    op.create_index(op.f("ix_daily_entries_day"), "daily_entries", ["day"], unique=False)
    op.create_index(
        op.f("ix_daily_entries_profile_id"), "daily_entries", ["profile_id"], unique=False
    )
    op.create_table(
        "daily_photos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("entry_id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("storage_key", sa.String(length=96), nullable=False),
        sa.Column("content_type", sa.String(length=32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(["entry_id"], ["daily_entries.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("storage_key"),
    )
    op.create_index(op.f("ix_daily_photos_entry_id"), "daily_photos", ["entry_id"], unique=False)
    op.create_index(
        op.f("ix_daily_photos_profile_id"), "daily_photos", ["profile_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_daily_photos_profile_id"), table_name="daily_photos")
    op.drop_index(op.f("ix_daily_photos_entry_id"), table_name="daily_photos")
    op.drop_table("daily_photos")
    op.drop_index(op.f("ix_daily_entries_profile_id"), table_name="daily_entries")
    op.drop_index(op.f("ix_daily_entries_day"), table_name="daily_entries")
    op.drop_table("daily_entries")
    op.drop_index(op.f("ix_habit_logs_profile_id"), table_name="habit_logs")
    op.drop_index(op.f("ix_habit_logs_habit_id"), table_name="habit_logs")
    op.drop_index(op.f("ix_habit_logs_day"), table_name="habit_logs")
    op.drop_table("habit_logs")
    op.drop_index(op.f("ix_habits_profile_id"), table_name="habits")
    op.drop_table("habits")

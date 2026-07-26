"""Create Task and TaskDayRecord tables.

Revision ID: 20260720_0002
Revises: 20260720_0001
Create Date: 2026-07-20 00:01:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260720_0002"
down_revision: str | None = "20260720_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "tasks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("priority", sa.String(length=16), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_tasks_profile_id", "tasks", ["profile_id"], unique=False)

    op.create_table(
        "task_day_records",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("task_id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("task_id", "day", name="uq_task_day_records_task_day"),
    )
    op.create_index("ix_task_day_records_task_id", "task_day_records", ["task_id"], unique=False)
    op.create_index(
        "ix_task_day_records_profile_id",
        "task_day_records",
        ["profile_id"],
        unique=False,
    )
    op.create_index("ix_task_day_records_day", "task_day_records", ["day"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_task_day_records_day", table_name="task_day_records")
    op.drop_index("ix_task_day_records_profile_id", table_name="task_day_records")
    op.drop_index("ix_task_day_records_task_id", table_name="task_day_records")
    op.drop_table("task_day_records")
    op.drop_index("ix_tasks_profile_id", table_name="tasks")
    op.drop_table("tasks")

"""Separate dated task occurrences from task templates.

Revision ID: 20260722_0007
Revises: 20260721_0006
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260722_0007"
down_revision: str | None = "20260721_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("due_time", sa.Time(), nullable=True))
    op.create_table(
        "task_occurrences",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("task_id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("occurrence_type", sa.String(length=16), nullable=False, server_default="scheduled"),
        sa.Column("source_occurrence_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="open"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["source_occurrence_id"], ["task_occurrences.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("task_id", "day", "occurrence_type", name="uq_task_occurrences_task_day_type"),
    )
    op.create_index(op.f("ix_task_occurrences_day"), "task_occurrences", ["day"], unique=False)
    op.create_index(op.f("ix_task_occurrences_profile_id"), "task_occurrences", ["profile_id"], unique=False)
    op.create_index(op.f("ix_task_occurrences_source_occurrence_id"), "task_occurrences", ["source_occurrence_id"], unique=False)
    op.execute(
        "INSERT INTO task_occurrences (id, task_id, profile_id, day, occurrence_type, status, created_at, closed_at) "
        "SELECT id, task_id, profile_id, day, 'scheduled', status, created_at, closed_at FROM task_day_records"
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_task_occurrences_source_occurrence_id"), table_name="task_occurrences")
    op.drop_index(op.f("ix_task_occurrences_profile_id"), table_name="task_occurrences")
    op.drop_index(op.f("ix_task_occurrences_day"), table_name="task_occurrences")
    op.drop_table("task_occurrences")
    op.drop_column("tasks", "due_time")

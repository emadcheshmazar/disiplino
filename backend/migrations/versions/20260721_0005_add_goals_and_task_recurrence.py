"""Add lightweight Goals and recurrence fields for Task templates.

Revision ID: 20260721_0005
Revises: 20260721_0004
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260721_0005"
down_revision: str | None = "20260721_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("recurrence_schedule", sa.String(length=16), nullable=True))
    op.add_column("tasks", sa.Column("recurrence_weekdays", sa.JSON(), nullable=True))
    op.add_column("tasks", sa.Column("recurrence_start", sa.Date(), nullable=True))
    op.add_column("tasks", sa.Column("recurrence_end", sa.Date(), nullable=True))
    op.create_table(
        "goals",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("target_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("show_on_today", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("linked_item_type", sa.String(length=16), nullable=True),
        sa.Column("linked_item_id", sa.Uuid(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.ForeignKeyConstraint(["profile_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_goals_profile_id"), "goals", ["profile_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_goals_profile_id"), table_name="goals")
    op.drop_table("goals")
    op.drop_column("tasks", "recurrence_end")
    op.drop_column("tasks", "recurrence_start")
    op.drop_column("tasks", "recurrence_weekdays")
    op.drop_column("tasks", "recurrence_schedule")

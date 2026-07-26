"""Allow a Goal to reference multiple existing actions.

Revision ID: 20260721_0006
Revises: 20260721_0005
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260721_0006"
down_revision: str | None = "20260721_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.create_table(
        "goal_actions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("goal_id", sa.Uuid(), nullable=False),
        sa.Column("item_type", sa.String(length=16), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("goal_id", "item_type", "item_id", name="uq_goal_actions_goal_item"),
    )
    op.create_index(op.f("ix_goal_actions_goal_id"), "goal_actions", ["goal_id"], unique=False)
    op.execute(
        "INSERT INTO goal_actions (id, goal_id, item_type, item_id) "
        "SELECT gen_random_uuid(), id, linked_item_type, linked_item_id FROM goals "
        "WHERE linked_item_type IS NOT NULL AND linked_item_id IS NOT NULL"
    )
    op.drop_column("goals", "linked_item_id")
    op.drop_column("goals", "linked_item_type")


def downgrade() -> None:
    op.add_column("goals", sa.Column("linked_item_type", sa.String(length=16), nullable=True))
    op.add_column("goals", sa.Column("linked_item_id", sa.Uuid(), nullable=True))
    op.drop_index(op.f("ix_goal_actions_goal_id"), table_name="goal_actions")
    op.drop_table("goal_actions")

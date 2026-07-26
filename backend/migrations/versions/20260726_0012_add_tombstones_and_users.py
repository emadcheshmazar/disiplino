"""Add soft-delete tombstones and optional user accounts.

Revision ID: 20260726_0012
Revises: 20260726_0011
Create Date: 2026-07-26 00:12:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260726_0012"
down_revision: str | None = "20260726_0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("labels", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("subtasks", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "goal_actions", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("habit_logs", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.String(length=128), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=False)

    op.add_column("profiles", sa.Column("user_id", sa.Uuid(), nullable=True))
    op.create_index("ix_profiles_user_id", "profiles", ["user_id"], unique=True)
    op.create_foreign_key(
        "fk_profiles_user_id_users",
        "profiles",
        "users",
        ["user_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_profiles_user_id_users", "profiles", type_="foreignkey")
    op.drop_index("ix_profiles_user_id", table_name="profiles")
    op.drop_column("profiles", "user_id")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
    op.drop_column("habit_logs", "deleted_at")
    op.drop_column("goal_actions", "deleted_at")
    op.drop_column("subtasks", "deleted_at")
    op.drop_column("labels", "deleted_at")

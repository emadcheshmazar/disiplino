"""Allow multiple concurrent profile access tokens per account.

Revision ID: 20260801_0013
Revises: 20260726_0012
Create Date: 2026-08-01 00:13:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260801_0013"
down_revision: str | None = "20260726_0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "profile_access_tokens",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"],
            ["profiles.id"],
            name="fk_profile_access_tokens_profile_id",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index(
        "ix_profile_access_tokens_profile_id",
        "profile_access_tokens",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_access_tokens_token_hash",
        "profile_access_tokens",
        ["token_hash"],
        unique=True,
    )
    # Keep existing primary tokens valid as sessions too.
    op.execute(
        """
        INSERT INTO profile_access_tokens (id, profile_id, token_hash, created_at)
        SELECT gen_random_uuid(), id, token_hash, created_at
        FROM profiles
        """
    )


def downgrade() -> None:
    op.drop_index("ix_profile_access_tokens_token_hash", table_name="profile_access_tokens")
    op.drop_index("ix_profile_access_tokens_profile_id", table_name="profile_access_tokens")
    op.drop_table("profile_access_tokens")

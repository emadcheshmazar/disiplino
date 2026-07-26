"""Add an optional cover image to goals.

Revision ID: 20260725_0008
Revises: 20260722_0007
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260725_0008"
down_revision: str | None = "20260722_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("goals", sa.Column("image_storage_key", sa.String(length=160), nullable=True))
    op.add_column("goals", sa.Column("image_content_type", sa.String(length=32), nullable=True))


def downgrade() -> None:
    op.drop_column("goals", "image_content_type")
    op.drop_column("goals", "image_storage_key")

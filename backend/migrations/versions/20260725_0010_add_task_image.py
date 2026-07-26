"""Add an optional photo to tasks.

Revision ID: 20260725_0010
Revises: 20260725_0009
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260725_0010"
down_revision: str | None = "20260725_0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("image_storage_key", sa.String(length=160), nullable=True))
    op.add_column("tasks", sa.Column("image_content_type", sa.String(length=32), nullable=True))


def downgrade() -> None:
    op.drop_column("tasks", "image_content_type")
    op.drop_column("tasks", "image_storage_key")

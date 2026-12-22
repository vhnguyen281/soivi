"""Market indicator releases (append-only, Phase 2 P2-4)

Revision ID: a4d5e6f7b8c9
Revises: f3c4d5e6a7b8
Create Date: 2026-12-22 18:00:00

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a4d5e6f7b8c9"
down_revision: Union[str, Sequence[str], None] = "f3c4d5e6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "indicator_release",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("version", sa.String(16), nullable=False),
        sa.Column("as_of", sa.Date(), nullable=False),
        sa.Column("config_version", sa.String(32), nullable=False),
        sa.Column("config_sha256", sa.String(64), nullable=False),
        sa.Column("code_version", sa.String(64), nullable=False),
        sa.Column("approved_by", sa.String(128), nullable=False),
        sa.Column(
            "approved_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("payload_sha256", sa.String(64), nullable=False),
        sa.UniqueConstraint("version", name=op.f("uq_indicator_release_version")),
        sa.CheckConstraint(
            "length(trim(approved_by)) > 0", name=op.f("ck_indicator_release_reviewer_required")
        ),
    )
    op.execute(
        "CREATE TRIGGER indicator_release_append_only BEFORE UPDATE OR DELETE "
        "ON indicator_release FOR EACH ROW EXECUTE FUNCTION soivi_guard_append_only()"
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS indicator_release_append_only ON indicator_release")
    op.drop_table("indicator_release")

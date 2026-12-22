"""Quarterly SoiVí view: house_view_release and house_view_value (append-only, P2-5)

Revision ID: b5e6f7a8c9d0
Revises: a4d5e6f7b8c9
Create Date: 2026-12-22 20:00:00

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b5e6f7a8c9d0"
down_revision: Union[str, Sequence[str], None] = "a4d5e6f7b8c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = ("house_view_release", "house_view_value")


def upgrade() -> None:
    op.create_table(
        "house_view_release",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("version", sa.String(8), nullable=False),
        sa.Column(
            "cma_release_id", sa.Integer(), sa.ForeignKey("cma_release.id"), nullable=False
        ),
        sa.Column(
            "indicator_release_id",
            sa.Integer(),
            sa.ForeignKey("indicator_release.id"),
            nullable=True,
        ),
        sa.Column("author", sa.String(128), nullable=False),
        sa.Column("approved_by", sa.String(128), nullable=False),
        sa.Column(
            "approved_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("payload_sha256", sa.String(64), nullable=False),
        sa.UniqueConstraint("version", name=op.f("uq_house_view_release_version")),
        sa.CheckConstraint(
            "length(trim(approved_by)) > 0", name=op.f("ck_house_view_release_reviewer_required")
        ),
    )
    op.create_index(
        op.f("ix_house_view_release_cma_release_id"), "house_view_release", ["cma_release_id"]
    )
    op.create_table(
        "house_view_value",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "release_id", sa.Integer(), sa.ForeignKey("house_view_release.id"), nullable=False
        ),
        sa.Column("asset_class", sa.String(32), nullable=False),
        sa.Column("tilt", sa.SmallInteger(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.UniqueConstraint("release_id", "asset_class", name="uq_house_view_value_class"),
        sa.CheckConstraint("tilt in (-1, 0, 1)", name=op.f("ck_house_view_value_tilt_range")),
    )
    op.create_index(op.f("ix_house_view_value_release_id"), "house_view_value", ["release_id"])
    for table in TABLES:
        op.execute(
            f"CREATE TRIGGER {table}_append_only BEFORE UPDATE OR DELETE ON {table} "
            "FOR EACH ROW EXECUTE FUNCTION soivi_guard_append_only()"
        )


def downgrade() -> None:
    for table in reversed(TABLES):
        op.execute(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table}")
    op.drop_index(op.f("ix_house_view_value_release_id"), table_name="house_view_value")
    op.drop_table("house_view_value")
    op.drop_index(op.f("ix_house_view_release_cma_release_id"), table_name="house_view_release")
    op.drop_table("house_view_release")

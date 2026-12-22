"""Stress scenarios approved for the portfolio check-up (append-only, Phase 2 P2-3)

Revision ID: f3c4d5e6a7b8
Revises: e2b3c4d5f6a7
Create Date: 2026-12-22 16:00:00

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "f3c4d5e6a7b8"
down_revision: Union[str, Sequence[str], None] = "e2b3c4d5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "stress_scenario_set",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("version", sa.String(32), nullable=False),
        sa.Column("release_id", sa.Integer(), sa.ForeignKey("cma_release.id"), nullable=False),
        sa.Column("config_sha256", sa.String(64), nullable=False),
        sa.Column("code_version", sa.String(64), nullable=False),
        sa.Column("approved_by", sa.String(128), nullable=False),
        sa.Column(
            "approved_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("payload_sha256", sa.String(64), nullable=False),
        sa.UniqueConstraint("version", name=op.f("uq_stress_scenario_set_version")),
        sa.CheckConstraint(
            "length(trim(approved_by)) > 0", name=op.f("ck_stress_scenario_set_reviewer_required")
        ),
    )
    op.create_index(
        op.f("ix_stress_scenario_set_release_id"), "stress_scenario_set", ["release_id"]
    )
    op.execute(
        "CREATE TRIGGER stress_scenario_set_append_only BEFORE UPDATE OR DELETE "
        "ON stress_scenario_set FOR EACH ROW EXECUTE FUNCTION soivi_guard_append_only()"
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS stress_scenario_set_append_only ON stress_scenario_set")
    op.drop_index(op.f("ix_stress_scenario_set_release_id"), table_name="stress_scenario_set")
    op.drop_table("stress_scenario_set")

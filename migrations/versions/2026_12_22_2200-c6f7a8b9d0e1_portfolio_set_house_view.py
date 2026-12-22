"""Model portfolios follow the SoiVí view: cma_portfolio_set.house_view_release_id (P2-6)

One approved set per VNCMA release and quarterly view, instead of one per release, so the
Satellite portfolios (payload version 2) can follow each new view. Still append-only.

Revision ID: c6f7a8b9d0e1
Revises: b5e6f7a8c9d0
Create Date: 2026-12-22 22:00:00

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c6f7a8b9d0e1"
down_revision: Union[str, Sequence[str], None] = "b5e6f7a8c9d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "cma_portfolio_set",
        sa.Column(
            "house_view_release_id",
            sa.Integer(),
            sa.ForeignKey(
                "house_view_release.id",
                name=op.f("fk_cma_portfolio_set_house_view_release_id_house_view_release"),
            ),
            nullable=True,
        ),
    )
    op.drop_constraint("uq_cma_portfolio_set_release_id", "cma_portfolio_set", type_="unique")
    op.create_index(op.f("ix_cma_portfolio_set_release_id"), "cma_portfolio_set", ["release_id"])
    op.execute(
        "ALTER TABLE cma_portfolio_set ADD CONSTRAINT uq_cma_portfolio_set_release_view "
        "UNIQUE NULLS NOT DISTINCT (release_id, house_view_release_id)"
    )


def downgrade() -> None:
    op.drop_constraint("uq_cma_portfolio_set_release_view", "cma_portfolio_set", type_="unique")
    op.drop_index(op.f("ix_cma_portfolio_set_release_id"), table_name="cma_portfolio_set")
    op.create_unique_constraint(
        "uq_cma_portfolio_set_release_id", "cma_portfolio_set", ["release_id"]
    )
    op.drop_column("cma_portfolio_set", "house_view_release_id")

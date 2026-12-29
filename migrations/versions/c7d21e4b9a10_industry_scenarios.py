"""Scope incidents to the industry scenario catalog."""

import sqlalchemy as sa
from alembic import op

revision = "c7d21e4b9a10"
down_revision = "af817ea2a8c0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("products", sa.Column("exposure_per_unit_cents", sa.Integer(), nullable=True))
    op.add_column("supplier_quotes", sa.Column("response", sa.String(120), nullable=True))
    op.add_column(
        "sales_forecasts", sa.Column("recent_daily_quantity", sa.Integer(), nullable=True)
    )
    op.add_column(
        "incidents",
        sa.Column("industry_id", sa.String(20), nullable=False, server_default="retail"),
    )
    op.add_column(
        "incidents",
        sa.Column(
            "scenario_id", sa.String(40), nullable=False, server_default="supplier-disruption"
        ),
    )
    for name in ("inject_failure", "reset_baseline"):
        op.add_column(
            "workflow_runs",
            sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.false()),
        )


def downgrade() -> None:
    for table, name in (
        ("workflow_runs", "reset_baseline"),
        ("workflow_runs", "inject_failure"),
        ("incidents", "scenario_id"),
        ("incidents", "industry_id"),
    ):
        op.drop_column(table, name, mssql_drop_default=True)
    op.drop_column("sales_forecasts", "recent_daily_quantity")
    op.drop_column("supplier_quotes", "response")
    op.drop_column("products", "exposure_per_unit_cents")

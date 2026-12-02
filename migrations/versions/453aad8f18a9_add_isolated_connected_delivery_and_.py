"""add isolated Connected delivery and verified releases

Revision ID: 453aad8f18a9
Revises: 91f20bc86a41
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "453aad8f18a9"
down_revision: str | None = "91f20bc86a41"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "connected_verified_releases",
        sa.Column("id", sa.String(length=100), nullable=False),
        sa.Column("environment", sa.String(length=40), nullable=False),
        sa.Column("version", sa.String(length=40), nullable=False),
        sa.Column("source_ref", sa.String(length=200), nullable=False),
        sa.Column("commit", sa.String(length=40), nullable=False),
        sa.Column("build_id", sa.String(length=100), nullable=False),
        sa.Column("frontend_revision", sa.String(length=100), nullable=False),
        sa.Column("images", sa.JSON(), nullable=False),
        sa.Column("deployed_at", sa.DateTime(), nullable=False),
        sa.Column("verified_at", sa.DateTime(), nullable=False),
        sa.Column("run_id", sa.String(length=30), nullable=False),
        sa.Column("summary", sa.String(length=500), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_connected_verified_releases_build_id"),
        "connected_verified_releases",
        ["build_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_connected_verified_releases_commit"),
        "connected_verified_releases",
        ["commit"],
        unique=False,
    )
    op.create_index(
        op.f("ix_connected_verified_releases_environment"),
        "connected_verified_releases",
        ["environment"],
        unique=False,
    )
    op.create_index(
        op.f("ix_connected_verified_releases_frontend_revision"),
        "connected_verified_releases",
        ["frontend_revision"],
        unique=False,
    )
    op.create_table(
        "connected_consumer_receipts",
        sa.Column("consumer", sa.String(length=80), nullable=False),
        sa.Column("event_id", sa.String(length=36), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("lease_token", sa.String(length=36), nullable=True),
        sa.Column("lease_until", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column("error_code", sa.String(length=80), nullable=False),
        sa.ForeignKeyConstraint(
            ["event_id"],
            ["outbox_events.id"],
        ),
        sa.PrimaryKeyConstraint("consumer", "event_id"),
    )
    op.create_table(
        "connected_outbox_delivery",
        sa.Column("event_id", sa.String(length=36), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("lease_token", sa.String(length=36), nullable=True),
        sa.Column("lease_until", sa.DateTime(), nullable=True),
        sa.Column("available_at", sa.DateTime(), nullable=False),
        sa.Column("dead_lettered_at", sa.DateTime(), nullable=True),
        sa.Column("error_code", sa.String(length=80), nullable=False),
        sa.CheckConstraint("attempts >= 0"),
        sa.ForeignKeyConstraint(
            ["event_id"],
            ["outbox_events.id"],
        ),
        sa.PrimaryKeyConstraint("event_id"),
    )
    op.add_column(
        "proposed_actions",
        sa.Column("policy_digest", sa.String(length=64), server_default="", nullable=False),
    )
    if op.get_bind().dialect.name == "mssql":
        for constraint in sa.inspect(op.get_bind()).get_unique_constraints("purchase_orders"):
            if constraint["column_names"] == ["proposal_id"]:
                if not constraint["name"]:
                    raise RuntimeError("The legacy SQL Server uniqueness constraint is unnamed.")
                op.drop_constraint(constraint["name"], "purchase_orders", type_="unique")
    op.create_index(
        "ux_purchase_orders_proposal",
        "purchase_orders",
        ["proposal_id"],
        unique=True,
        mssql_where=sa.text("proposal_id IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index(
        "ux_purchase_orders_proposal",
        table_name="purchase_orders",
        mssql_where=sa.text("proposal_id IS NOT NULL"),
    )
    op.drop_column("proposed_actions", "policy_digest", mssql_drop_default=True)
    op.drop_table("connected_outbox_delivery")
    op.drop_table("connected_consumer_receipts")
    op.drop_index(
        op.f("ix_connected_verified_releases_frontend_revision"),
        table_name="connected_verified_releases",
    )
    op.drop_index(
        op.f("ix_connected_verified_releases_environment"), table_name="connected_verified_releases"
    )
    op.drop_index(
        op.f("ix_connected_verified_releases_commit"), table_name="connected_verified_releases"
    )
    op.drop_index(
        op.f("ix_connected_verified_releases_build_id"), table_name="connected_verified_releases"
    )
    op.drop_table("connected_verified_releases")

"""add connected execution checkpoints

Revision ID: 91f20bc86a41
Revises: a5de8b4b2d35
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "91f20bc86a41"
down_revision: str | None = "a5de8b4b2d35"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("workflow_runs") as batch:
        batch.add_column(
            sa.Column("execution_mode", sa.String(20), nullable=False, server_default="manual")
        )
        batch.add_column(
            sa.Column("autonomy_level", sa.Integer(), nullable=False, server_default="3")
        )
        batch.create_check_constraint("ck_workflow_autonomy", "autonomy_level BETWEEN 1 AND 4")
    op.add_column(
        "agent_executions", sa.Column("attempts", sa.Integer(), nullable=False, server_default="0")
    )
    op.add_column("agent_executions", sa.Column("lease_token", sa.String(36), nullable=True))
    op.add_column("agent_executions", sa.Column("lease_until", sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("agent_executions") as batch:
        for column in ("lease_until", "lease_token", "attempts"):
            batch.drop_column(column)
    with op.batch_alter_table("workflow_runs") as batch:
        batch.drop_constraint("ck_workflow_autonomy", type_="check")
        batch.drop_column("autonomy_level")
        batch.drop_column("execution_mode")

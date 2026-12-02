"""Own the Connected mutation admission gate in SQL."""

import sqlalchemy as sa
from alembic import op

revision = "af817ea2a8c0"
down_revision = "453aad8f18a9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "connected_runtime_gate",
        sa.Column("id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("operation", sa.String(80), nullable=True),
        sa.CheckConstraint("id = 1", name="ck_connected_runtime_singleton"),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("connected_runtime_gate")

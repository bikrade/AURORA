import argparse
import logging
import os
from typing import Literal
from uuid import UUID

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, insert, inspect, select, text
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.config import settings
from aurora.connected.models import RuntimeGate
from aurora.db import engine, validate_azure_sql_url
from aurora.seed import seed

logger = logging.getLogger("aurora.connected.initialize")
REFERENCE_TABLES = (
    "countries",
    "stores",
    "warehouses",
    "products",
    "suppliers",
    "supplier_products",
    "supplier_contracts",
    "supplier_performance",
    "inventory",
    "customers",
    "sales_transactions",
    "sales_forecasts",
    "supplier_quotes",
    "procurement_budgets",
    "business_policies",
)
DOMAIN_WRITES = (
    "business_events",
    "incidents",
    "workflow_runs",
    "proposed_actions",
    "approval_requests",
    "purchase_orders",
    "purchase_order_items",
    "executed_actions",
    "audit_logs",
    "business_impact",
    "outbox_events",
)


def seed_empty(db: Session) -> bool:
    if db.bind is None or db.bind.dialect.name != "mssql":
        raise RuntimeError("The controlled cloud initializer requires Azure SQL.")
    tables = set(inspect(db.connection()).get_table_names(schema="dbo"))
    expected = set(m.Base.metadata.tables) | {"alembic_version"}
    if tables != expected:
        raise RuntimeError("The target has missing or unexpected tables; review before seeding.")
    marker = db.execute(
        text(
            "SELECT CAST(value AS nvarchar(200)) FROM sys.extended_properties "
            "WHERE class = 0 AND name = N'AURORA_SYNTHETIC_SEED'"
        )
    ).scalar()
    if marker == "industries-20261229-v1":
        logger.info("The approved seed marker exists; operational data is preserved.")
        return False
    if marker is not None:
        raise RuntimeError(
            "The database has a different initialization marker; review is required."
        )
    for table in m.Base.metadata.sorted_tables:
        if db.execute(select(table).limit(1)).first() is not None:
            raise RuntimeError(f"Refusing cloud seed: table {table.name} is not empty.")
    db.execute(
        text(
            "EXEC sys.sp_addextendedproperty @name=N'AURORA_SYNTHETIC_SEED', "
            "@value=N'industries-20261229-v1'"
        )
    )
    # seed() commits the data and marker together, so a timeout cannot leave a partial seed.
    if not seed(db):
        raise RuntimeError("The empty-only seed did not initialize the approved database.")
    logger.info("Initialized deterministic, labeled synthetic industry data.")
    return True


def grant_user(
    connection: Connection,
    name: str,
    client_id: str,
    purpose: Literal["api", "worker", "release"],
) -> None:
    if purpose not in {"api", "worker", "release"} or name != f"aurora-connected-{purpose}":
        raise ValueError("SQL users must be explicit, allowlisted Connected workloads.")
    # Contained Entra service principals use the application client ID as their SID.
    sid = UUID(client_id).bytes_le.hex()
    existing = connection.execute(
        text("SELECT CONVERT(varchar(32), sid, 2) FROM sys.database_principals WHERE name=:name"),
        {"name": name},
    ).scalar()
    if existing is None:
        connection.execute(text(f"CREATE USER [{name}] WITH SID=0x{sid}, TYPE=E"))
    elif existing.lower() != sid:
        raise RuntimeError(f"SQL user {name} already belongs to a different Entra application.")
    if purpose == "release":
        for table in (
            "incidents",
            "workflow_runs",
            "agent_executions",
            "tool_executions",
            "proposed_actions",
            "approval_requests",
            "purchase_orders",
            "executed_actions",
            "purchase_order_items",
            "procurement_budgets",
            "business_impact",
            "outbox_events",
            "connected_consumer_receipts",
        ):
            connection.execute(text(f"GRANT SELECT ON OBJECT::[{table}] TO [{name}]"))
        connection.execute(
            text(f"GRANT SELECT, UPDATE ON OBJECT::[connected_runtime_gate] TO [{name}]")
        )
        connection.execute(
            text(f"GRANT SELECT, INSERT ON OBJECT::[connected_verified_releases] TO [{name}]")
        )
        return
    reads = (
        set(REFERENCE_TABLES)
        | set(DOMAIN_WRITES)
        | {
            "agent_executions",
            "tool_executions",
            "agent_messages",
        }
    )
    if purpose in {"api", "worker"}:
        reads |= {
            "connected_outbox_delivery",
            "connected_consumer_receipts",
            "connected_verified_releases",
            "connected_runtime_gate",
        }
    for table in sorted(reads):
        connection.execute(text(f"GRANT SELECT ON OBJECT::[{table}] TO [{name}]"))
    if purpose == "api":
        writes = {
            "business_events",
            "incidents",
            "workflow_runs",
            "proposed_actions",
            "approval_requests",
            "purchase_orders",
            "audit_logs",
            "business_impact",
            "inventory",
            "outbox_events",
        }
    else:
        writes = set(DOMAIN_WRITES) | {
            "suppliers",
            "procurement_budgets",
            "agent_executions",
            "tool_executions",
            "connected_outbox_delivery",
            "connected_consumer_receipts",
            "inventory",
        }
    for table in sorted(writes):
        connection.execute(text(f"GRANT INSERT, UPDATE ON OBJECT::[{table}] TO [{name}]"))


def require_safe_target(existing: set[str], marker: str | None, *, first_seed: bool) -> None:
    if first_seed:
        if existing or marker is not None:
            raise RuntimeError(
                "First initialization requires an empty, unmarked target; "
                "no schema or seed changes were attempted."
            )
    elif not existing:
        raise RuntimeError("The initial empty target requires --seed-empty.")
    elif marker != "industries-20261229-v1":
        raise RuntimeError("Unmarked nonempty target; no schema or data changes were attempted.")


def initialize_schema(connection: Connection, *, first_seed: bool) -> None:
    if connection.dialect.name != "mssql" or not connection.in_transaction():
        raise RuntimeError("Connected initialization requires a SQL Server transaction.")
    existing = set(inspect(connection).get_table_names(schema="dbo"))
    marker = connection.execute(
        text(
            "SELECT CAST(value AS nvarchar(200)) FROM sys.extended_properties "
            "WHERE class = 0 AND name = N'AURORA_SYNTHETIC_SEED'"
        )
    ).scalar()
    require_safe_target(existing, marker, first_seed=first_seed)
    migration = Config("alembic.ini")
    migration.attributes["connection"] = connection
    command.upgrade(migration, "head")
    if first_seed:
        with Session(connection, join_transaction_mode="rollback_only") as db:
            seed_empty(db)
    gate = connection.execute(select(RuntimeGate.id).where(RuntimeGate.id == 1)).scalar()
    if gate is None:
        connection.execute(insert(RuntimeGate).values(id=1))


def main() -> None:
    parser = argparse.ArgumentParser(description="Controlled, serialized Connected SQL migration.")
    parser.add_argument(
        "--seed-empty", action="store_true", help="Require an empty database and initialize it."
    )
    args = parser.parse_args()
    config = settings()
    target = validate_azure_sql_url(config.database_url)
    if (
        config.environment != "azure"
        or config.data_source != "synthetic"
        or target.database != "aurora-connected"
        or not target.host
        or not target.host.startswith("sql-aurora-connected-")
        or os.environ.get("AURORA_CONNECTED_CONTROLLED_JOB") != "github-reviewed"
    ):
        parser.error(
            "Only the reviewed job for the dedicated synthetic Connected database may run."
        )
    with engine.connect() as connection:
        locked: object = connection.execute(
            text(
                "DECLARE @result int; EXEC @result = sys.sp_getapplock "
                "@Resource=N'aurora-connected-schema', @LockMode=N'Exclusive', "
                "@LockOwner=N'Session', @LockTimeout=30000; SELECT @result"
            )
        ).scalar_one()
        if not isinstance(locked, int) or locked < 0:
            raise RuntimeError("Another migration/seed job owns the SQL application lock.")
        connection.commit()
        try:
            with connection.begin():
                initialize_schema(connection, first_seed=args.seed_empty)
                purposes: tuple[Literal["api", "worker", "release"], ...] = (
                    "api",
                    "worker",
                    "release",
                )
                for purpose in purposes:
                    client_id = os.environ.get(f"AURORA_CONNECTED_SQL_{purpose.upper()}_CLIENT_ID")
                    if client_id is None:
                        raise RuntimeError(f"The approved SQL {purpose} identity is missing.")
                    grant_user(connection, f"aurora-connected-{purpose}", client_id, purpose)
        finally:
            if connection.in_transaction():
                connection.rollback()
            connection.execute(
                text(
                    "EXEC sys.sp_releaseapplock @Resource=N'aurora-connected-schema', "
                    "@LockOwner=N'Session'"
                )
            )
            connection.commit()


if __name__ == "__main__":
    main()

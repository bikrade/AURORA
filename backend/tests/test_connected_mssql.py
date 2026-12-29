"""Run against the disposable, network-isolated SQL Server in Connected CI."""

import os
import time
import unittest

from aurora.connected.initialize import initialize_schema
from sqlalchemy import URL, create_engine, inspect, text
from sqlalchemy.exc import InterfaceError, OperationalError


@unittest.skipUnless(os.environ.get("AURORA_CI_SQL_PASSWORD"), "requires disposable CI SQL Server")
class ConnectedSqlServerTest(unittest.TestCase):
    def test_first_install_and_rollback_on_sql_server(self) -> None:
        url = URL.create(
            "mssql+pyodbc",
            username="sa",
            password=os.environ["AURORA_CI_SQL_PASSWORD"],
            host="aurora-ci-sql",
            port=1433,
            database="master",
            query={
                "driver": "ODBC Driver 18 for SQL Server",
                "Encrypt": "yes",
                "TrustServerCertificate": "yes",
            },
        )
        master = create_engine(url, isolation_level="AUTOCOMMIT", connect_args={"timeout": 4})
        self.addCleanup(master.dispose)
        for attempt in range(30):
            try:
                connection = master.connect()
            except (InterfaceError, OperationalError) as error:
                # The disposable server can listen before its initial SA login is ready.
                if isinstance(error, InterfaceError) and "(18456)" not in str(error.orig):
                    raise
                if attempt == 29:
                    raise
                time.sleep(2)
            else:
                with connection:
                    connection.exec_driver_sql("CREATE DATABASE [aurora_migration_ci]")
                break

        engine = create_engine(
            url.set(database="aurora_migration_ci"), isolation_level="SERIALIZABLE"
        )
        self.addCleanup(engine.dispose)
        with engine.connect() as connection:
            with connection.begin() as transaction:
                initialize_schema(connection, first_seed=True)
                transaction.rollback()
            with connection.begin():
                self.assertEqual(inspect(connection).get_table_names(schema="dbo"), [])
                initialize_schema(connection, first_seed=True)

        with engine.connect() as connection:
            self.assertEqual(
                connection.execute(
                    text("SELECT COUNT(*) FROM dbo.purchase_orders WHERE proposal_id IS NULL")
                ).scalar_one(),
                2000,
            )
            self.assertEqual(
                connection.execute(
                    text("SELECT COUNT(*) FROM dbo.sales_transactions")
                ).scalar_one(),
                50000,
            )
            self.assertEqual(
                connection.execute(
                    text(
                        "SELECT is_unique, has_filter FROM sys.indexes "
                        "WHERE object_id = OBJECT_ID(N'dbo.purchase_orders') "
                        "AND name = N'ux_purchase_orders_proposal'"
                    )
                ).one(),
                (True, True),
            )
            self.assertEqual(
                connection.execute(text("SELECT id FROM dbo.connected_runtime_gate")).scalar_one(),
                1,
            )


if __name__ == "__main__":
    if not os.environ.get("AURORA_CI_SQL_PASSWORD"):
        raise SystemExit("AURORA_CI_SQL_PASSWORD is required for the SQL Server integration test.")
    unittest.main()

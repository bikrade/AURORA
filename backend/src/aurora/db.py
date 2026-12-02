import logging
import re
import struct
from collections.abc import Iterator
from typing import Protocol, runtime_checkable
from uuid import UUID

from azure.core.exceptions import (
    ClientAuthenticationError,
    ServiceRequestError,
    ServiceResponseError,
)
from azure.identity import ManagedIdentityCredential
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine import URL, Dialect, make_url
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import ConnectionPoolEntry

from aurora.config import Settings, settings

SQL_COPT_SS_ACCESS_TOKEN = 1256
AZURE_SQL_SCOPE = "https://database.windows.net/.default"
logger = logging.getLogger("aurora.db")


@runtime_checkable
class _PoolingDBAPI(Protocol):
    pooling: bool


def validate_azure_sql_url(url: str | URL) -> URL:
    parsed = make_url(url)
    if parsed.drivername != "mssql+pyodbc":
        raise ValueError("Azure requires a managed-identity mssql+pyodbc database URL.")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("Azure SQL database URLs must not contain credentials.")
    if (
        parsed.host is None
        or re.fullmatch(r"[a-z0-9][a-z0-9-]*\.database\.windows\.net", parsed.host) is None
        or not parsed.database
        or any(character in parsed.database for character in ";\x00\r\n{}")
    ):
        raise ValueError("Azure SQL requires an explicit Azure SQL hostname and database.")
    if parsed.port not in {None, 1433}:
        raise ValueError("Azure SQL requires TCP port 1433.")
    options: dict[str, str] = {}
    for key, value in parsed.query.items():
        normalized = key.lower()
        if (
            normalized not in {"driver", "encrypt", "trustservercertificate"}
            or normalized in options
            or not isinstance(value, str)
        ):
            raise ValueError("Unsupported or duplicate Azure SQL connection option.")
        options[normalized] = value
    driver = options.get("driver", "ODBC Driver 18 for SQL Server")
    encrypt = options.get("encrypt", "yes").lower()
    trust_certificate = options.get("trustservercertificate", "no").lower()
    if driver != "ODBC Driver 18 for SQL Server":
        raise ValueError("Azure SQL requires ODBC Driver 18 for SQL Server.")
    if encrypt not in {"yes", "true", "mandatory", "strict"}:
        raise ValueError("Azure SQL connections must use encryption.")
    if trust_certificate not in {"no", "false"}:
        raise ValueError("Azure SQL connections must validate the server certificate.")
    return parsed.set(
        query={
            "driver": driver,
            "Encrypt": "strict" if encrypt == "strict" else "yes",
            "TrustServerCertificate": "no",
        }
    )


def pack_sql_access_token(token: str) -> bytes:
    if not token:
        raise ValueError("An Azure SQL access token is required.")
    encoded = token.encode("utf-16-le")
    return struct.pack("<I", len(encoded)) + encoded


def azure_sql_token(client_id: UUID | None = None) -> bytes:
    try:
        with ManagedIdentityCredential(
            client_id=str(client_id) if client_id is not None else None
        ) as credential:
            token = credential.get_token(AZURE_SQL_SCOPE)
    except (ClientAuthenticationError, ServiceRequestError, ServiceResponseError) as error:
        logger.warning("Azure SQL managed identity unavailable (%s).", type(error).__name__)
        raise RuntimeError("Azure SQL managed identity authentication is unavailable.") from None
    return pack_sql_access_token(token.token)


def configure_azure_sql_authentication(
    engine: Engine, url: str | URL, client_id: UUID | None = None
) -> None:
    parsed = validate_azure_sql_url(url)
    connection_string = (
        "DRIVER={ODBC Driver 18 for SQL Server};"
        f"SERVER=tcp:{parsed.host},1433;DATABASE={parsed.database};"
        f"Encrypt={parsed.query['Encrypt']};TrustServerCertificate=no"
    )

    @event.listens_for(engine, "do_connect")
    def provide_access_token(
        dialect: Dialect,
        connection_record: ConnectionPoolEntry,
        cargs: list[str],
        cparams: dict[str, object],
    ) -> None:
        # Replace pyodbc's automatic Trusted_Connection option rather than combining auth modes.
        cargs[:] = [connection_string]
        cparams["attrs_before"] = {SQL_COPT_SS_ACCESS_TOKEN: azure_sql_token(client_id)}


def create_db_engine(url: str | URL, *, config: Settings | None = None) -> Engine:
    config = config if config is not None else settings()
    parsed = make_url(url)
    if config.environment == "azure":
        parsed = validate_azure_sql_url(parsed)
        engine = create_engine(
            parsed, pool_pre_ping=True, hide_parameters=True, isolation_level="SERIALIZABLE"
        )
        dbapi = engine.dialect.loaded_dbapi
        if not isinstance(dbapi, _PoolingDBAPI):
            engine.dispose()
            raise RuntimeError("Azure SQL requires a driver with configurable connection pooling.")
        # Engine construction is lazy; disable the driver's second pool before connecting.
        dbapi.pooling = False
        configure_azure_sql_authentication(engine, parsed, config.managed_identity_client_id)
        return engine
    engine = create_engine(
        parsed,
        connect_args={"check_same_thread": False, "timeout": 30}
        if parsed.get_backend_name() == "sqlite"
        else {},
    )
    if engine.dialect.name == "sqlite":

        @event.listens_for(engine, "connect")
        def configure_sqlite(connection: object, _: object) -> None:
            from sqlite3 import Connection

            if isinstance(connection, Connection):
                connection.execute("PRAGMA foreign_keys=ON")
                connection.execute("PRAGMA journal_mode=WAL")

    return engine


engine = create_db_engine(settings().database_url)
SessionFactory = sessionmaker(engine, expire_on_commit=False)


def session_dependency() -> Iterator[Session]:
    with SessionFactory() as session:
        yield session

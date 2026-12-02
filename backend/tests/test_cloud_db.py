import struct
from types import ModuleType
from uuid import UUID

import pytest
from aurora import db as database
from aurora.config import Settings
from azure.core.credentials import AccessToken
from azure.core.exceptions import ClientAuthenticationError
from pytest import LogCaptureFixture, MonkeyPatch
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import URL, make_url

SQL_URL = "mssql+pyodbc://aurora.database.windows.net/aurora"
CLIENT_ID = UUID("55555555-5555-4555-8555-555555555555")


def test_sql_token_uses_little_endian_byte_length_and_utf16() -> None:
    encoded = database.pack_sql_access_token("token.abc")
    expected = "token.abc".encode("utf-16-le")
    assert struct.unpack("<I", encoded[:4]) == (len(expected),)
    assert encoded[4:] == expected


def test_azure_sql_defaults_to_encryption_and_preserves_strict_encryption() -> None:
    default = database.validate_azure_sql_url(make_url(SQL_URL))
    assert default.query["Encrypt"] == "yes"
    assert default.query["TrustServerCertificate"] == "no"
    strict = database.validate_azure_sql_url(SQL_URL + "?Encrypt=Strict")
    assert strict.query["Encrypt"] == "strict"


@pytest.mark.parametrize(
    "url",
    [
        "sqlite:///:memory:",
        "mssql+pymssql://aurora.database.windows.net/aurora",
        "mssql+pyodbc://user:password@aurora.database.windows.net/aurora",
        "mssql+pyodbc://user@aurora.database.windows.net/aurora",
        "mssql+pyodbc://aurora.database.windows.net",
        "mssql+pyodbc://untrusted.example.com/aurora",
        SQL_URL + "?Encrypt=no",
        SQL_URL + "?TrustServerCertificate=yes",
        SQL_URL + "?UID=user",
        SQL_URL + "?PWD=password",
        SQL_URL + "?Authentication=ActiveDirectoryMsi",
        SQL_URL + "?Trusted_Connection=no",
        SQL_URL + "?odbc_connect=DRIVER%3Devil",
        SQL_URL + "?driver=ODBC+Driver+17+for+SQL+Server",
        SQL_URL + "?Encrypt=yes&encrypt=no",
        SQL_URL + "?Encrypt=yes&Encrypt=no",
        SQL_URL + "?Server=untrusted.example.com",
        SQL_URL + "?autocommit=true",
        SQL_URL + "%3BUID%3Duser",
    ],
)
def test_azure_sql_refuses_credentials_and_insecure_connection_options(url: str) -> None:
    with pytest.raises(ValueError):
        database.validate_azure_sql_url(url)


def test_factory_denies_sqlite_in_cloud_and_preserves_local_url_objects() -> None:
    cloud = Settings(
        environment="azure",
        entra_tenant_id=UUID("11111111-1111-4111-8111-111111111111"),
        entra_api_audience="22222222-2222-4222-8222-222222222222",
        allowed_hosts=("aurora.example.com",),
        allowed_origins=("https://aurora.example.com",),
    )
    with pytest.raises(ValueError, match="mssql\\+pyodbc"):
        database.create_db_engine("sqlite:///:memory:", config=cloud)
    engine = database.create_db_engine(make_url("sqlite:///:memory:"), config=Settings())
    with engine.connect() as connection:
        assert connection.scalar(text("PRAGMA foreign_keys")) == 1
        assert connection.scalar(text("SELECT 1")) == 1
    engine.dispose()


def test_cloud_factory_disables_driver_pooling_without_connecting(
    monkeypatch: MonkeyPatch,
) -> None:
    class ODBCModule(ModuleType):
        pooling = True

    driver = ODBCModule("pyodbc")
    calls: list[tuple[str | URL, dict[str, object]]] = []
    engine = create_engine("sqlite:///:memory:")
    monkeypatch.setattr(engine.dialect, "dbapi", driver)

    def factory(url: str | URL, **kwargs: object) -> Engine:
        calls.append((url, kwargs))
        return engine

    monkeypatch.setattr(database, "create_engine", factory)
    cloud = Settings(
        environment="azure",
        entra_tenant_id=UUID("11111111-1111-4111-8111-111111111111"),
        entra_api_audience="22222222-2222-4222-8222-222222222222",
        allowed_hosts=("aurora.example.com",),
        allowed_origins=("https://aurora.example.com",),
    )
    try:
        assert database.create_db_engine(SQL_URL, config=cloud) is engine
        assert driver.pooling is False
        assert len(calls) == 1
        assert calls[0] == (
            database.validate_azure_sql_url(SQL_URL),
            {
                "pool_pre_ping": True,
                "hide_parameters": True,
                "isolation_level": "SERIALIZABLE",
            },
        )
    finally:
        engine.dispose()


def test_every_physical_connection_gets_a_new_managed_identity_token(
    monkeypatch: MonkeyPatch,
) -> None:
    calls: list[tuple[str | None, str]] = []
    closed: list[str | None] = []

    class Credential:
        def __init__(self, *, client_id: str | None) -> None:
            self.client_id = client_id

        def __enter__(self) -> "Credential":
            return self

        def __exit__(self, *args: object) -> None:
            closed.append(self.client_id)

        def get_token(self, scope: str) -> AccessToken:
            calls.append((self.client_id, scope))
            return AccessToken(f"fresh-token-{len(calls)}", 4102444800)

    monkeypatch.setattr(database, "ManagedIdentityCredential", Credential)
    engine = create_engine("sqlite:///:memory:")
    database.configure_azure_sql_authentication(engine, SQL_URL, CLIENT_ID)
    try:
        cargs = ["DRIVER=ignored;Trusted_Connection=Yes"]
        cparams: dict[str, object] = {}
        tokens: list[object] = []
        for _ in range(2):
            for listener in engine.dialect.dispatch.do_connect:
                listener(engine.dialect, None, cargs, cparams)
            tokens.append(cparams["attrs_before"])
        assert cargs == [
            "DRIVER={ODBC Driver 18 for SQL Server};"
            "SERVER=tcp:aurora.database.windows.net,1433;DATABASE=aurora;"
            "Encrypt=yes;TrustServerCertificate=no"
        ]
        assert tokens == [
            {1256: database.pack_sql_access_token("fresh-token-1")},
            {1256: database.pack_sql_access_token("fresh-token-2")},
        ]
        assert calls == [(str(CLIENT_ID), "https://database.windows.net/.default")] * 2
        assert closed == [str(CLIENT_ID)] * 2
    finally:
        engine.dispose()


def test_managed_identity_failure_does_not_leak_provider_details(
    monkeypatch: MonkeyPatch, caplog: LogCaptureFixture
) -> None:
    class Credential:
        def __init__(self, *, client_id: str | None) -> None:
            pass

        def __enter__(self) -> "Credential":
            return self

        def __exit__(self, *args: object) -> None:
            pass

        def get_token(self, scope: str) -> AccessToken:
            raise ClientAuthenticationError("private-provider-details")

    monkeypatch.setattr(database, "ManagedIdentityCredential", Credential)
    with pytest.raises(RuntimeError, match="authentication is unavailable") as error:
        database.azure_sql_token()
    assert "private-provider-details" not in str(error.value)
    assert "private-provider-details" not in caplog.text

import shutil
from collections.abc import Iterator
from pathlib import Path

import pytest
from aurora.api import app
from aurora.db import create_db_engine, session_dependency
from aurora.models import Base
from aurora.seed import seed
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session


@pytest.fixture(scope="session")
def enterprise_template(tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("template") / "enterprise.db"
    engine = create_db_engine(f"sqlite:///{path}")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        seed(session)
    engine.dispose()
    return path


@pytest.fixture
def db_engine(enterprise_template: Path, tmp_path: Path) -> Iterator[Engine]:
    path = tmp_path / "test.db"
    shutil.copyfile(enterprise_template, path)
    engine = create_db_engine(f"sqlite:///{path}")
    yield engine
    engine.dispose()


@pytest.fixture
def db(db_engine: Engine) -> Iterator[Session]:
    with Session(db_engine, expire_on_commit=False) as session:
        yield session


@pytest.fixture
def client(db_engine: Engine) -> Iterator[TestClient]:
    def override() -> Iterator[Session]:
        with Session(db_engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[session_dependency] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()

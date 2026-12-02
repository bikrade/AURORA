from alembic import context
from aurora.config import settings
from aurora.connected import models as connected_models
from aurora.db import create_db_engine
from aurora.models import Base
from sqlalchemy import Connection

target_metadata = Base.metadata
assert connected_models.VerifiedRelease.metadata is target_metadata

if context.is_offline_mode():
    context.configure(
        url=settings().database_url, target_metadata=target_metadata, literal_binds=True
    )
    with context.begin_transaction():
        context.run_migrations()
elif isinstance(provided := context.config.attributes.get("connection"), Connection):
    context.configure(connection=provided, target_metadata=target_metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    with create_db_engine(settings().database_url).connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
        with context.begin_transaction():
            context.run_migrations()

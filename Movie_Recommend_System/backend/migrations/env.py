from alembic import context
from sqlalchemy import engine_from_config, pool

import app.models  # noqa: F401 — register metadata for Alembic
from app.database import _database_uri, db

config = context.config
if "connection" not in config.attributes:
  config.set_main_option("sqlalchemy.url", _database_uri().replace("%", "%%"))
target_metadata = db.metadata


def run_migrations_offline():
  context.configure(
    url=config.get_main_option("sqlalchemy.url"),
    target_metadata=target_metadata,
    literal_binds=True,
    dialect_opts={"paramstyle": "named"},
  )
  with context.begin_transaction():
    context.run_migrations()


def run_migrations_online():
  connection = config.attributes.get("connection")
  if connection is not None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
      context.run_migrations()
    return

  connectable = engine_from_config(
    config.get_section(config.config_ini_section, {}),
    prefix="sqlalchemy.",
    poolclass=pool.NullPool,
  )
  with connectable.connect() as connection:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
      context.run_migrations()


if context.is_offline_mode():
  run_migrations_offline()
else:
  run_migrations_online()

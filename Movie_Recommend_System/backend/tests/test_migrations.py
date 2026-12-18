from pathlib import Path

import sqlalchemy as sa
from alembic import command
from alembic.config import Config


def test_baseline_migration_keeps_legacy_api_keys_and_is_repeatable():
  backend_dir = Path(__file__).resolve().parents[1]
  engine = sa.create_engine("sqlite:///:memory:")
  with engine.begin() as connection:
    connection.execute(sa.text(
      "CREATE TABLE api_keys ("
      "id INTEGER PRIMARY KEY, key VARCHAR(64), owner VARCHAR(120), "
      "active BOOLEAN, created_at DATETIME)"
    ))
    connection.execute(sa.text(
      "INSERT INTO api_keys (id, key, owner, active) "
      "VALUES (1, 'legacy-token', 'migration-test', 1)"
    ))

    config = Config()
    config.set_main_option("script_location", str(backend_dir / "migrations"))
    config.attributes["connection"] = connection
    command.upgrade(config, "head")
    command.upgrade(config, "head")

    inspector = sa.inspect(connection)
    assert {column["name"] for column in inspector.get_columns("api_keys")} >= {
      "key_hash",
      "key_prefix",
    }
    row = connection.execute(
      sa.text("SELECT key, owner FROM api_keys WHERE id = 1")
    ).one()
    assert row == ("legacy-token", "migration-test")
    assert inspector.has_table("users")
    assert connection.execute(sa.text("SELECT version_num FROM alembic_version")).scalar_one() == "0001_baseline"
  engine.dispose()

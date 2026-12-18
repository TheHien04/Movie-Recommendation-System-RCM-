"""Baseline the existing Cinemate schema without dropping user data.

For databases created by the earlier ``create_all`` startup path, existing
tables are retained and only the missing API key columns are added. New
databases receive the same schema from this revision.
"""
import sqlalchemy as sa
from alembic import op

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def _create_if_missing(name, *columns, **kwargs):
  if not sa.inspect(op.get_bind()).has_table(name):
    op.create_table(name, *columns, **kwargs)


def upgrade():
  _create_if_missing(
    "users",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("email", sa.String(length=255), nullable=False),
    sa.Column("password_hash", sa.String(length=255), nullable=False),
    sa.Column("display_name", sa.String(length=120)),
    sa.Column("created_at", sa.DateTime()),
    sa.UniqueConstraint("email", name="uq_users_email"),
  )
  _create_if_missing(
    "user_ratings",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
    sa.Column("movie_title", sa.String(length=500), nullable=False),
    sa.Column("rating", sa.Integer(), nullable=False),
    sa.Column("created_at", sa.DateTime()),
    sa.Column("updated_at", sa.DateTime()),
    sa.UniqueConstraint("user_id", "movie_title", name="uq_user_movie_rating"),
  )
  _create_if_missing(
    "watchlist",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
    sa.Column("movie_title", sa.String(length=500), nullable=False),
    sa.Column("created_at", sa.DateTime()),
  )
  _create_if_missing(
    "chat_messages",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
    sa.Column("role", sa.String(length=20), nullable=False),
    sa.Column("content", sa.Text(), nullable=False),
    sa.Column("movies_json", sa.Text()),
    sa.Column("created_at", sa.DateTime()),
  )
  _create_if_missing(
    "feedback",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id")),
    sa.Column("query", sa.Text()),
    sa.Column("movie_title", sa.String(length=500), nullable=False),
    sa.Column("rating", sa.Integer(), nullable=False),
    sa.Column("model_variant", sa.String(length=50)),
    sa.Column("created_at", sa.DateTime()),
  )
  _create_if_missing(
    "user_events",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id")),
    sa.Column("event_type", sa.String(length=50), nullable=False),
    sa.Column("movie_title", sa.String(length=500)),
    sa.Column("metadata_json", sa.Text()),
    sa.Column("created_at", sa.DateTime()),
  )
  _create_if_missing(
    "api_keys",
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("key", sa.String(length=64), unique=True),
    sa.Column("key_hash", sa.String(length=64), unique=True),
    sa.Column("key_prefix", sa.String(length=12)),
    sa.Column("owner", sa.String(length=120)),
    sa.Column("active", sa.Boolean()),
    sa.Column("created_at", sa.DateTime()),
  )

  inspector = sa.inspect(op.get_bind())
  api_key_columns = {column["name"] for column in inspector.get_columns("api_keys")}
  if "key_hash" not in api_key_columns:
    op.add_column("api_keys", sa.Column("key_hash", sa.String(length=64)))
  if "key_prefix" not in api_key_columns:
    op.add_column("api_keys", sa.Column("key_prefix", sa.String(length=12)))


def downgrade():
  # This is a baseline for an existing live database; dropping its tables would
  # destroy account data. Roll forward with a new migration instead.
  pass

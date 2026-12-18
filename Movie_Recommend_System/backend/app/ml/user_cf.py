"""Request-time recommendation scores from saved account star ratings."""
from __future__ import annotations

import json
from collections import defaultdict

from app.ml import artifacts as artifact_store
from app.ml.user_cf_core import recommend_from_rating_data

DEFAULT_USER_CF_WEIGHT = 0.0
DEFAULT_POPULARITY_PRIOR = "rating_count"


def get_user_cf_config() -> dict:
  path = artifact_store.get_artifact_dir() / "user_cf_config.json"
  try:
    config = json.loads(path.read_text(encoding="utf-8"))
    weight = float(config.get("user_cf_weight", DEFAULT_USER_CF_WEIGHT))
    if not 0.0 <= weight <= 1.0:
      raise ValueError("user_cf_weight must be between 0 and 1")
    prior_name = config.get("popularity_prior", DEFAULT_POPULARITY_PRIOR)
    if prior_name not in {"rating_count", "positive_count"}:
      raise ValueError("popularity_prior must be rating_count or positive_count")
    return {**config, "user_cf_weight": weight, "popularity_prior": prior_name}
  except (OSError, ValueError, TypeError, json.JSONDecodeError):
    return {
      "user_cf_weight": DEFAULT_USER_CF_WEIGHT,
      "popularity_prior": DEFAULT_POPULARITY_PRIOR,
      "source": "safe_fallback",
    }


def recommend_from_user_ratings(
  user_id: int,
  top_n: int = 40,
  min_overlap: int = 3,
  user_cf_weight: float | None = None,
  popularity_prior: str | None = None,
) -> dict[str, float]:
  """Score unseen catalog titles using the validated CF/popularity setting."""
  if top_n <= 0:
    return {}

  # Import the ORM only when serving this feature so offline CF evaluation can
  # use the same scoring function without constructing a Flask application.
  from app.data.movie_repository import get_dataframe
  from app.models import UserRating

  ratings_by_user: dict[int, dict[str, float]] = defaultdict(dict)
  catalog_titles = set(get_dataframe()["Title"])
  rows = UserRating.query.with_entities(
    UserRating.user_id,
    UserRating.movie_title,
    UserRating.rating,
  ).all()
  for row_user_id, movie_title, rating in rows:
    if movie_title not in catalog_titles:
      continue
    ratings_by_user[row_user_id][movie_title] = float(rating)

  config = get_user_cf_config()
  if user_cf_weight is None:
    user_cf_weight = config["user_cf_weight"]
  if popularity_prior is None:
    popularity_prior = config["popularity_prior"]

  return recommend_from_rating_data(
    ratings_by_user,
    user_id,
    top_n=top_n,
    min_overlap=min_overlap,
    user_cf_weight=user_cf_weight,
    prior_name=popularity_prior,
  )

"""Recommendation orchestration: rule filters + hybrid ML + optional AI fallback."""
from __future__ import annotations

import difflib
import os
import re
from functools import lru_cache
from typing import List, Tuple

import pandas as pd
import requests
from dotenv import load_dotenv

from app.data.catalog_filter import filter_local_movies
from app.data.movie_repository import get_dataframe
from app.ml.hybrid import HybridRecommender
from app.services.nlp_service import extract_reference_titles, extract_requirements

load_dotenv()
TMDB_API_KEY = os.getenv("TMDB_API_KEY")


hybrid = HybridRecommender()


def get_df() -> pd.DataFrame:
  df = get_dataframe()
  return df


def get_retrieval_engine() -> str:
  """Expose serving metadata without leaking the recommender instance."""
  return hybrid.semantic.engine


def _local_movies_by_actor(actor_name: str) -> Tuple[str, ...]:
  df = get_df()
  query = actor_name.lower().strip()
  mask = df["Actors"].str.lower().str.contains(query, na=False, regex=False)
  if not mask.any():
    all_actors = set()
    for actor_list in df["Actors"].str.lower().str.split(","):
      if isinstance(actor_list, list):
        all_actors.update(actor.strip() for actor in actor_list if actor.strip())
    closest = difflib.get_close_matches(query, list(all_actors), n=1, cutoff=0.7)
    if closest:
      mask = df["Actors"].str.lower().str.contains(closest[0], na=False, regex=False)
  titles = df[mask].sort_values("imdbRating", ascending=False)["Title"].tolist()
  return tuple(titles[:10])


@lru_cache(maxsize=200)
def get_movies_by_actor(actor_name: str) -> Tuple[str, ...]:
  local = _local_movies_by_actor(actor_name)
  if not TMDB_API_KEY:
    return local
  try:
    url = f"https://api.themoviedb.org/3/search/person?api_key={TMDB_API_KEY}&query={actor_name}"
    response = requests.get(url, timeout=10).json()
    if not response.get("results"):
      return local
    actor_id = response["results"][0]["id"]
    movies_url = f"https://api.themoviedb.org/3/person/{actor_id}/movie_credits?api_key={TMDB_API_KEY}"
    movies_response = requests.get(movies_url, timeout=10).json()
    tmdb_titles = tuple(movie["title"] for movie in movies_response.get("cast", [])[:10])
    return tuple(dict.fromkeys(list(tmdb_titles) + list(local)))
  except Exception:
    return local


def _is_generic_discovery_query(user_input: str) -> bool:
  text = " ".join(user_input.casefold().split())
  cues = (
    "recommend", "suggest", "movie to watch", "movies to watch", "film to watch",
    "best movie", "best movies", "good movie", "good movies", "top movies",
    "gợi ý", "đề xuất", "phim hay", "phim đáng xem", "phim nên xem", "xem gì",
    "xem phim gì", "cho mình phim", "cho tôi phim", "cho tui phim",
  )
  return any(cue in text for cue in cues)


def _top_rated_catalog_movies(limit: int = 5, user_input: str = "") -> List[dict]:
  df = get_df()
  rated = df[pd.to_numeric(df["imdbRating"], errors="coerce").fillna(0) > 0]
  rated = rated.sort_values("imdbRating", ascending=False, kind="mergesort")
  rated = rated.drop_duplicates("Title", keep="first").head(limit)
  vietnamese = bool(re.search(r"[à-ỹđĐ]", user_input, flags=re.IGNORECASE)) or any(
    word in user_input.casefold() for word in ("phim", "gợi ý", "xem gì", "tui", "mình")
  )
  return [
    {
      "title": row["Title"],
      "score": round(float(row["imdbRating"]) / 10, 4),
      "breakdown": {"rating": round(float(row["imdbRating"]) / 10, 4)},
      "explanation": (
        "Một lựa chọn được đánh giá cao trong danh mục phim."
        if vietnamese
        else "A highest-rated pick from the local catalog."
      ),
    }
    for _, row in rated.iterrows()
  ]


def get_movie_recommendations(user_input: str, requirements: dict, user_id: int | None = None) -> List[dict]:
  actors = tuple(requirements.get("actors", []))
  genres = tuple(requirements.get("genres", []))
  directors = tuple(requirements.get("directors", []))
  reference_titles = list(extract_reference_titles(user_input))

  if (
    not user_id
    and not (actors or genres or directors or reference_titles)
    and _is_generic_discovery_query(user_input)
  ):
    return _top_rated_catalog_movies(user_input=user_input)

  rule_titles = list(filter_local_movies(actors, genres, directors))
  for actor in requirements.get("actors", []):
    rule_titles.extend(get_movies_by_actor(actor))

  avoid_titles: List[str] = list(reference_titles)
  user_seed_titles: List[str] = []
  user_cf_scores: dict[str, float] = {}
  if user_id:
    from app.ml.user_cf import recommend_from_user_ratings
    from app.services.user_signals import get_user_signals

    signals = get_user_signals(user_id)
    user_cf_scores = recommend_from_user_ratings(user_id)
    user_seed_titles = signals["seed_titles"]
    avoid_titles = signals["avoid_titles"]
    if signals["genre_weights"] and not genres:
      requirements = dict(requirements)
      requirements["genres"] = [g for g, _ in signals["genre_weights"].most_common(2)]

  df = get_df()
  rule_titles = [title for title in dict.fromkeys(rule_titles) if title in df["Title"].values]

  hybrid_results = hybrid.recommend(
    user_input=user_input,
    requirements=requirements,
    rule_titles=rule_titles,
    reference_titles=reference_titles,
    user_seed_titles=user_seed_titles,
    avoid_titles=avoid_titles,
    user_cf_scores=user_cf_scores,
    top_n=5,
  )

  if hybrid_results:
    return hybrid_results

  if actors or genres or directors or reference_titles:
    return []

  if _is_generic_discovery_query(user_input):
    return _top_rated_catalog_movies(user_input=user_input)
  return []

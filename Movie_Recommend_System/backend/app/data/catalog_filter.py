"""Exact catalog metadata filters shared by recommendation layers."""
import difflib
import re
from functools import lru_cache

import pandas as pd

from app.data.movie_repository import get_dataframe


def _normalize_genre(value: str) -> str:
  normalized = re.sub(r"[^a-z0-9]+", "", value.casefold())
  return {"sciencefiction": "scifi", "scifiction": "scifi"}.get(normalized, normalized)


@lru_cache(maxsize=500)
def filter_local_movies(actors: tuple[str, ...], genres: tuple[str, ...], directors: tuple[str, ...]) -> tuple[str, ...]:
  if not (actors or genres or directors):
    return tuple()
  df = get_dataframe()
  mask = pd.Series([True] * len(df))

  if directors:
    director_mask = pd.Series([False] * len(df))
    all_directors = set()
    for director_list in df["Director"].str.split(", "):
      if isinstance(director_list, list):
        all_directors.update(director_list)
    for director_query in directors:
      closest = difflib.get_close_matches(director_query.lower(), list(all_directors), n=1, cutoff=0.7)
      if closest:
        director_mask |= df["Director"].str.contains(closest[0], na=False, regex=False)
    mask &= director_mask

  if actors:
    actor_mask = pd.Series([False] * len(df))
    all_actors = set()
    for actor_list in df["Actors"].str.lower().str.split(","):
      if isinstance(actor_list, list):
        all_actors.update(actor.strip() for actor in actor_list if actor.strip())
    for actor in actors:
      closest = difflib.get_close_matches(actor.lower(), list(all_actors), n=1, cutoff=0.7)
      if closest:
        actor_mask |= df["Actors"].str.contains(closest[0], na=False, regex=False)
    mask &= actor_mask

  if genres:
    genre_mask = pd.Series([False] * len(df))
    genre_tokens = df["Genre"].str.lower().str.split(", ")
    all_genres = {
      _normalize_genre(genre.strip())
      for genre_list in genre_tokens
      if isinstance(genre_list, list)
      for genre in genre_list
      if genre.strip()
    }
    for genre in genres:
      normalized = _normalize_genre(genre)
      closest = difflib.get_close_matches(normalized, list(all_genres), n=1, cutoff=0.6)
      target = closest[0] if closest else normalized
      genre_mask |= genre_tokens.apply(
        lambda row: isinstance(row, list)
        and target in {_normalize_genre(item.strip()) for item in row if item.strip()}
      )
    mask &= genre_mask

  return tuple(df[mask]["Title"].tolist()) if mask.any() else tuple()

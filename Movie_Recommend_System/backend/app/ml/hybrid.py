"""Hybrid recommender: semantic retrieval + synthetic personas + rules + MMR."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Dict, List, Optional

from app.data.catalog_filter import filter_local_movies
from app.data.movie_repository import get_dataframe
from app.ml.embeddings import get_semantic_recommender
from app.ml.mmr import maximal_marginal_relevance
from app.ml.ncf import NeuralCFRecommender
from app.ml.svd_cf import SVDCollaborativeRecommender

DEFAULT_WEIGHTS = {
  # Neural CF is an experimental synthetic-persona model and stays out of the
  # serving fallback unless validation explicitly selects it.
  "semantic": 0.3333333333333333,
  "collaborative": 0.19047619047619047,
  "neural": 0.0,
  "user_cf": 0.11904761904761904,
  "user_signal": 0.14285714285714285,
  "rule": 0.16666666666666666,
  "rating": 0.047619047619047616,
}

_WEIGHTS_CACHE: Optional[Dict[str, float]] = None


def _is_vietnamese(text: str) -> bool:
  return bool(re.search(r"[à-ỹđĐ]", text, flags=re.IGNORECASE)) or any(
    word in text.casefold() for word in ("phim", "giống", "gợi ý", "tui", "mình", "muốn xem")
  )


def _recommendation_explanation(
  user_input: str,
  title: str,
  requirements: dict,
  rule_titles: List[str],
  reference_titles: List[str],
) -> str:
  """Explain the retrieval signal in plain language without inventing plot facts."""
  vietnamese = _is_vietnamese(user_input)
  if reference_titles:
    reference = reference_titles[0]
    if vietnamese:
      return f'Được gợi ý nhờ nội dung tương đồng với “{reference}”.'
    return f'Suggested for its content similarity to “{reference}”.'

  if title in rule_titles:
    matched = []
    if requirements.get("genres"):
      matched.append("thể loại" if vietnamese else "genre")
    if requirements.get("actors"):
      matched.append("diễn viên" if vietnamese else "cast")
    if requirements.get("directors"):
      matched.append("đạo diễn" if vietnamese else "director")
    if matched:
      labels = ", ".join(matched)
      return (
        f"Khớp với tiêu chí {labels} trong danh mục phim."
        if vietnamese
        else f"Matches your {labels} criteria in the movie catalog."
      )

  if vietnamese:
    return "Được chọn vì thông tin phim gần với mô tả bạn đưa ra."
  return "Selected because its movie details are close to your description."


def _weights_path() -> Path:
  from app.ml.artifacts import get_artifact_dir
  return get_artifact_dir() / "hybrid_weights.json"


def load_hybrid_weights() -> Dict[str, float]:
  global _WEIGHTS_CACHE
  if _WEIGHTS_CACHE is not None:
    return _WEIGHTS_CACHE

  path = _weights_path()
  if path.exists():
    try:
      raw = json.loads(path.read_text(encoding="utf-8"))
      loaded = {k: float(raw[k]) for k in DEFAULT_WEIGHTS if k in raw}
      _WEIGHTS_CACHE = {**DEFAULT_WEIGHTS, **loaded}
      if not all(value >= 0 for value in _WEIGHTS_CACHE.values()):
        raise ValueError("Hybrid weights must be non-negative")
      if sum(_WEIGHTS_CACHE.values()) <= 0:
        raise ValueError("At least one hybrid weight must be positive")
      if _WEIGHTS_CACHE.get("neural", 0) > 0 and not NeuralCFRecommender().available:
        # Keep persisted scores unchanged while making the inactive component
        # explicit in the effective serving configuration.
        _WEIGHTS_CACHE["neural"] = 0.0
      return _WEIGHTS_CACHE
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
      _WEIGHTS_CACHE = dict(DEFAULT_WEIGHTS)
      return _WEIGHTS_CACHE

  _WEIGHTS_CACHE = dict(DEFAULT_WEIGHTS)
  return _WEIGHTS_CACHE


def set_hybrid_weights(weights: Dict[str, float]) -> None:
  global _WEIGHTS_CACHE
  _WEIGHTS_CACHE = dict(weights)


def save_hybrid_weights(weights: Dict[str, float]) -> None:
  path = _weights_path()
  path.parent.mkdir(parents=True, exist_ok=True)
  path.write_text(json.dumps(weights, indent=2), encoding="utf-8")
  set_hybrid_weights(weights)


class HybridRecommender:
  def __init__(self):
    self.semantic = get_semantic_recommender()
    self.cf = SVDCollaborativeRecommender()
    self.ncf = NeuralCFRecommender()

  @property
  def engines(self) -> dict:
    from app.ml.user_cf import get_user_cf_config
    user_cf_config = get_user_cf_config()
    user_cf_weight = user_cf_config["user_cf_weight"]
    popularity_prior = user_cf_config["popularity_prior"]
    prior_label = "most-liked" if popularity_prior == "positive_count" else "most-rated"
    return {
      "content_engine": self.semantic.engine,
      "collaborative_engine": "genre-persona-svd (synthetic)",
      "neural_engine": "neumf-synthetic-persona" if self.ncf.available else "unavailable",
      "user_collaborative_engine": (
        f"{prior_label} prior (CF disabled by MovieLens validation)"
        if user_cf_weight == 0.0
        else f"Pearson user-CF + rating-popularity prior (CF weight={user_cf_weight:g})"
      ),
      "diversification": "mmr",
      "fusion": "weighted-hybrid-v3",
    }

  def recommend(
    self,
    user_input: str,
    requirements: Optional[dict] = None,
    rule_titles: Optional[List[str]] = None,
    reference_titles: Optional[List[str]] = None,
    user_seed_titles: Optional[List[str]] = None,
    avoid_titles: Optional[List[str]] = None,
    user_cf_scores: Optional[Dict[str, float]] = None,
    top_n: int = 5,
  ) -> List[dict]:
    requirements = requirements or {}
    rule_titles = rule_titles or []
    reference_titles = reference_titles or []
    user_seed_titles = user_seed_titles or []
    avoid = set(avoid_titles or [])
    user_cf_scores = user_cf_scores or {}
    weights = load_hybrid_weights()
    df = get_dataframe()

    semantic_scores = self.semantic.recommend_from_query(user_input, top_n=40)
    reference_scores: Dict[str, float] = {}
    reference_genres: Dict[str, set[str]] = {}
    genre_counts: Dict[str, int] = {}
    if reference_titles and not rule_titles:
      title_genres = {
        str(row["Title"]): {
          token.strip() for token in str(row["Genre"]).casefold().split(",") if token.strip()
        }
        for _, row in df[["Title", "Genre"]].iterrows()
      }
      for genres in title_genres.values():
        for genre in genres:
          genre_counts[genre] = genre_counts.get(genre, 0) + 1
      reference_genres = {title: title_genres.get(title, set()) for title in reference_titles}
    for reference_title in reference_titles:
      similar = self.semantic.recommend_similar_to_movie(reference_title, top_n=100)
      if not rule_titles:
        seed_genres = reference_genres.get(reference_title, set())
        if seed_genres:
          # Use the seed's least common catalog genre as a lightweight anchor.
          # This keeps a broad title-only query from drifting into unrelated
          # items that share only generic words such as "family" or "drama".
          anchor = min(seed_genres, key=lambda genre: (genre_counts.get(genre, 0), genre))
          anchored = {
            title: score for title, score in similar.items()
            if anchor in title_genres.get(title, set())
          }
          if len(anchored) >= min(top_n, 3):
            similar = anchored
      strongest = max(similar.values(), default=0.0)
      if strongest <= 0:
        continue
      for title, score in similar.items():
        if title not in reference_titles:
          reference_scores[title] = max(
            reference_scores.get(title, 0.0),
            score / strongest,
          )
    # For a "similar to this movie" request, item-to-item similarity is the
    # useful semantic signal. The raw query often contains only the seed title.
    for title, score in reference_scores.items():
      semantic_scores[title] = max(semantic_scores.get(title, 0.0), score)
    avoid.update(reference_titles)
    cf_scores = self.cf.recommend_from_genres(tuple(requirements.get("genres", [])), top_n=40)
    neural_scores = (
      self.ncf.recommend_from_query(user_input, top_n=40, requirements=requirements)
      if self.ncf.available
      else {}
    )

    constraint_requested = any(requirements.get(key) for key in ("actors", "genres", "directors"))
    constraint_titles: set[str] = set()
    if rule_titles:
      cf_from_rules = self.cf.recommend_from_seed_titles(tuple(rule_titles[:6]), top_n=40)
      for title, score in cf_from_rules.items():
        cf_scores[title] = max(cf_scores.get(title, 0), score)
      if self.ncf.available:
        ncf_rules = self.ncf.recommend_from_seed_titles(tuple(rule_titles[:6]), top_n=40)
        for title, score in ncf_rules.items():
          neural_scores[title] = max(neural_scores.get(title, 0), score)

    max_imdb = float(df["imdbRating"].max() or 1)

    if rule_titles:
      # Explicit genre, cast, and director constraints are filters. A global
      # popularity or synthetic-persona score must not introduce off-topic rows.
      candidate_pool = set(rule_titles)
      if reference_titles and reference_scores:
        matching_references = candidate_pool & set(reference_scores)
        if matching_references:
          candidate_pool = matching_references
    elif constraint_requested:
      # Do not silently replace an unmatched explicit request with global
      # popularity recommendations. Use metadata matches as the candidate pool.
      constraint_titles = set(filter_local_movies(
        tuple(requirements.get("actors", [])),
        tuple(requirements.get("genres", [])),
        tuple(requirements.get("directors", [])),
      ))
      candidate_pool = constraint_titles
    elif reference_titles:
      # A reference-title request should be ranked from title neighbors, not
      # padded with unrelated global CF/popularity candidates.
      candidate_pool = set(reference_scores) or (set(semantic_scores) - set(reference_titles))
    elif not (semantic_scores or neural_scores or user_cf_scores or user_seed_titles):
      # Global synthetic CF has no query relevance when the user gives no
      # genre, reference title, semantic match, or saved preference signal.
      candidate_pool = set()
    else:
      candidate_pool = (
        set(semantic_scores)
        | set(cf_scores)
        | set(neural_scores)
        | set(user_cf_scores)
        | set(user_seed_titles)
        | set(rule_titles)
      )
    candidates = sorted(candidate_pool, key=str.casefold)
    relevance: Dict[str, float] = {}
    breakdowns: Dict[str, dict] = {}

    for title in candidates:
      if title not in df["Title"].values or title in avoid:
        continue

      rule_score = 1.0 if title in rule_titles or title in constraint_titles else 0.0
      user_signal_score = 1.0 if title in user_seed_titles else 0.0
      imdb = float(df.loc[df["Title"] == title, "imdbRating"].iloc[0] or 0)
      rating_score = imdb / max_imdb if max_imdb else 0

      components = {
        "semantic": weights.get("semantic", 0) * semantic_scores.get(title, 0),
        "collaborative": weights.get("collaborative", 0) * cf_scores.get(title, 0),
        "neural": weights.get("neural", 0) * neural_scores.get(title, 0),
        "user_cf": weights.get("user_cf", 0) * user_cf_scores.get(title, 0),
        "user_signal": weights.get("user_signal", 0) * user_signal_score,
        "rule": weights.get("rule", 0) * rule_score,
        "rating": weights.get("rating", 0) * rating_score,
      }
      final_score = sum(components.values())

      relevance[title] = max(final_score, 0)
      breakdowns[title] = {name: round(value, 4) for name, value in components.items()}

    vectors = {title: self.semantic.vector_for_title(title) for title in relevance}
    vectors = {k: v for k, v in vectors.items() if v is not None}
    ordered_titles = maximal_marginal_relevance(
      sorted(relevance, key=lambda title: (-relevance[title], title.casefold())),
      relevance,
      vectors,
      top_n=top_n,
    )

    return [
      {
        "title": title,
        "score": round(relevance[title], 4),
        "breakdown": breakdowns[title],
        "explanation": _recommendation_explanation(
          user_input,
          title,
          requirements,
          [*rule_titles, *constraint_titles],
          reference_titles,
        ),
      }
      for title in ordered_titles
    ]

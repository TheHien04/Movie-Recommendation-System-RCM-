"""Dependency-light user-based CF scoring shared by serving and offline evaluation."""
from __future__ import annotations

from collections import defaultdict
from itertools import combinations
from math import isfinite, sqrt
from typing import Hashable, Mapping


def blend_with_popularity_prior(
  ratings_by_user: Mapping[Hashable, Mapping[Hashable, float]],
  user_id: Hashable,
  cf_scores: Mapping[Hashable, float],
  user_cf_weight: float,
  top_n: int = 40,
  prior_name: str = "rating_count",
) -> dict[Hashable, float]:
  """Blend CF scores with an item-rating popularity prior and rank unseen items."""
  if top_n <= 0 or not 0.0 <= user_cf_weight <= 1.0:
    return {}
  if prior_name not in {"rating_count", "positive_count"}:
    return {}
  current = ratings_by_user.get(user_id, {})
  item_counts: dict[Hashable, int] = defaultdict(int)
  positive_counts: dict[Hashable, int] = defaultdict(int)
  for ratings in ratings_by_user.values():
    for item, rating in ratings.items():
      value = float(rating)
      if isfinite(value) and 1.0 <= value <= 5.0:
        item_counts[item] += 1
        if value >= 4.0:
          positive_counts[item] += 1
  prior_scores = positive_counts if prior_name == "positive_count" else item_counts
  popularity_max = max(prior_scores.values(), default=0)
  if popularity_max <= 0:
    return {}

  unseen_items = set(item_counts) - set(current)
  if user_cf_weight >= 1.0:
    unseen_items &= set(cf_scores)
  scores = {
    item: (
      user_cf_weight * cf_scores.get(item, 0.0)
      + (1.0 - user_cf_weight) * prior_scores[item] / popularity_max
    )
    for item in unseen_items
  }
  ranked = sorted(scores.items(), key=lambda row: (-row[1], str(row[0]).casefold()))[:top_n]
  max_score = ranked[0][1] if ranked else 0.0
  if max_score <= 0:
    return {}
  return {item: float(score / max_score) for item, score in ranked}


def recommend_from_item_rating_data(
  ratings_by_user: Mapping[Hashable, Mapping[Hashable, float]],
  user_id: Hashable,
  top_n: int = 40,
  min_overlap: int = 3,
  shrinkage: float = 10.0,
  model: tuple[
    Mapping[Hashable, list[tuple[Hashable, float]]],
    Mapping[Hashable, float],
  ] | None = None,
) -> dict[Hashable, float]:
  """Recommend with adjusted-cosine item neighbors learned from real ratings.

  Pass a model returned by :func:`build_item_rating_model` when scoring many
  users against the same rating snapshot. This avoids rebuilding all item
  similarities for each user.
  """
  if top_n <= 0 or min_overlap < 2 or shrinkage < 0:
    return {}
  current = ratings_by_user.get(user_id, {})
  valid_current = {
    item: float(rating)
    for item, rating in current.items()
    if isfinite(float(rating)) and 1.0 <= float(rating) <= 5.0
  }
  if len(valid_current) < 2:
    return {}

  if model is None:
    model = build_item_rating_model(
      ratings_by_user,
      min_overlap=min_overlap,
      shrinkage=shrinkage,
    )
  similarities, user_means = model

  weighted_deviation: dict[Hashable, float] = defaultdict(float)
  similarity_mass: dict[Hashable, float] = defaultdict(float)
  for item, rating in valid_current.items():
    for candidate, similarity in similarities.get(item, []):
      if candidate in valid_current:
        continue
      weighted_deviation[candidate] += similarity * (rating - user_means[user_id])
      similarity_mass[candidate] += similarity

  user_mean = user_means.get(user_id, sum(valid_current.values()) / len(valid_current))
  predictions = {
    item: min(1.0, max(0.0, (user_mean + weighted_deviation[item] / similarity_mass[item] - 1.0) / 4.0))
    for item in weighted_deviation
    if similarity_mass[item] > 0
  }
  ranked = sorted(predictions.items(), key=lambda row: (-row[1], str(row[0]).casefold()))[:top_n]
  return {item: score for item, score in ranked if score > 0}


def build_item_rating_model(
  ratings_by_user: Mapping[Hashable, Mapping[Hashable, float]],
  min_overlap: int = 3,
  shrinkage: float = 10.0,
) -> tuple[dict[Hashable, list[tuple[Hashable, float]]], dict[Hashable, float]]:
  """Precompute adjusted-cosine item similarities and user rating means."""
  if min_overlap < 2 or shrinkage < 0:
    return {}, {}

  user_means: dict[Hashable, float] = {}
  valid_by_user: dict[Hashable, list[tuple[Hashable, float]]] = {}
  for rated_user, ratings in ratings_by_user.items():
    valid = []
    for item, raw_rating in ratings.items():
      try:
        rating = float(raw_rating)
      except (TypeError, ValueError):
        continue
      if isfinite(rating) and 1.0 <= rating <= 5.0:
        valid.append((item, rating))
    if not valid:
      continue
    mean = sum(rating for _, rating in valid) / len(valid)
    user_means[rated_user] = mean
    valid_by_user[rated_user] = valid

  pair_dot: dict[tuple[Hashable, Hashable], float] = defaultdict(float)
  pair_left_sq: dict[tuple[Hashable, Hashable], float] = defaultdict(float)
  pair_right_sq: dict[tuple[Hashable, Hashable], float] = defaultdict(float)
  pair_count: dict[tuple[Hashable, Hashable], int] = defaultdict(int)
  for rated_user, valid_items in valid_by_user.items():
    mean = user_means[rated_user]
    centered = [(item, rating - mean) for item, rating in valid_items]
    centered.sort(key=lambda row: str(row[0]))
    for (left, left_dev), (right, right_dev) in combinations(centered, 2):
      key = (left, right)
      pair_dot[key] += left_dev * right_dev
      pair_left_sq[key] += left_dev * left_dev
      pair_right_sq[key] += right_dev * right_dev
      pair_count[key] += 1

  similarities: dict[Hashable, list[tuple[Hashable, float]]] = defaultdict(list)
  for (left, right), overlap in pair_count.items():
    if overlap < min_overlap:
      continue
    denominator = sqrt(pair_left_sq[(left, right)] * pair_right_sq[(left, right)])
    if denominator <= 0:
      continue
    similarity = pair_dot[(left, right)] / denominator
    if similarity <= 0 or not isfinite(similarity):
      continue
    similarity *= overlap / (overlap + shrinkage)
    similarities[left].append((right, similarity))
    similarities[right].append((left, similarity))
  return dict(similarities), user_means


def recommend_from_rating_data(
  ratings_by_user: Mapping[Hashable, Mapping[Hashable, float]],
  user_id: Hashable,
  top_n: int = 40,
  min_overlap: int = 3,
  max_neighbors: int = 50,
  shrinkage: float = 10.0,
  user_cf_weight: float = 1.0,
  prior_name: str = "rating_count",
) -> dict[Hashable, float]:
  """Rank unseen items with a validation-tuned popularity prior and user CF.

  Similarities are estimated only from co-rated items. The overlap-based shrinkage
  reduces the influence of neighbors supported by few shared ratings. When
  ``user_cf_weight`` is below 1, normalized user-CF scores are blended with
  a normalized item-rating-count prior. The weight must be selected on validation
  data, never on the final test split. Returned scores are normalized to [0, 1].
  """
  if (
    top_n <= 0
    or min_overlap < 2
    or max_neighbors <= 0
    or shrinkage < 0
    or not 0.0 <= user_cf_weight <= 1.0
  ):
    return {}

  current = ratings_by_user.get(user_id, {})
  if len(current) < min_overlap:
    if user_cf_weight >= 1.0:
      return {}

  neighbors = []
  for neighbor_id, neighbor in ratings_by_user.items():
    if neighbor_id == user_id:
      continue
    overlap = sorted(set(current) & set(neighbor), key=str)
    if len(overlap) < min_overlap:
      continue

    current_mean = sum(float(current[item]) for item in overlap) / len(overlap)
    neighbor_mean_overlap = sum(float(neighbor[item]) for item in overlap) / len(overlap)
    current_centered = [float(current[item]) - current_mean for item in overlap]
    neighbor_centered = [float(neighbor[item]) - neighbor_mean_overlap for item in overlap]
    numerator = sum(a * b for a, b in zip(current_centered, neighbor_centered))
    current_norm = sqrt(sum(value * value for value in current_centered))
    neighbor_norm = sqrt(sum(value * value for value in neighbor_centered))
    denominator = current_norm * neighbor_norm
    if denominator == 0:
      continue

    similarity = numerator / denominator
    if similarity <= 0 or not isfinite(similarity):
      continue
    similarity *= len(overlap) / (len(overlap) + shrinkage)
    neighbor_mean = sum(float(value) for value in neighbor.values()) / len(neighbor)
    neighbors.append((similarity, str(neighbor_id), neighbor, neighbor_mean))

  neighbors.sort(key=lambda row: (-row[0], row[1]))
  neighbors = neighbors[:max_neighbors]
  weighted_deviation: dict[Hashable, float] = defaultdict(float)
  similarity_mass: dict[Hashable, float] = defaultdict(float)
  for similarity, _, neighbor, neighbor_mean in neighbors:
    for item, rating in neighbor.items():
      if item in current:
        continue
      value = float(rating)
      if not isfinite(value):
        continue
      weighted_deviation[item] += similarity * (value - neighbor_mean)
      similarity_mass[item] += similarity

  raw_predictions = {
    item: weighted_deviation[item] / similarity_mass[item]
    for item in weighted_deviation
    if similarity_mass[item] > 0 and weighted_deviation[item] > 0
  }
  cf_max = max(raw_predictions.values(), default=0.0)
  cf_scores = {
    item: score / cf_max
    for item, score in raw_predictions.items()
  } if cf_max > 0 else {}

  return blend_with_popularity_prior(
    ratings_by_user,
    user_id,
    cf_scores,
    user_cf_weight,
    top_n,
    prior_name=prior_name,
  )

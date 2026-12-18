#!/usr/bin/env python3
"""Evaluate rating-based CF and popularity scorers on a chronological holdout.

MovieLens files are intentionally not downloaded or redistributed by this
repository. See Movie_Recommend_System/data/README.md for setup and terms.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import platform
import random
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

DEFAULT_DATA_DIR = ROOT / "data" / "external" / "ml-100k"
DEFAULT_CATALOG = BACKEND / "data" / "movie.csv"
DEFAULT_OUTPUT = ROOT / "reports" / "movielens_100k_user_cf.json"
RATING_THRESHOLD = 4.0
K = 5
MIN_TRAIN_RATINGS = 5
MIN_TUNE_TRAIN_RATINGS = 3
CF_WEIGHT_GRID = (0.0, 0.25, 0.5, 0.75, 1.0)
POPULARITY_PRIORS = ("rating_count", "positive_count")


def _normalize_title(value: str) -> str:
  value = unicodedata.normalize("NFKD", value).casefold().replace("&", " and ")
  value = "".join(char for char in value if not unicodedata.combining(char))
  return " ".join(re.sub(r"[^\w]+", " ", value).split())


def _year(value: str) -> int | None:
  match = re.search(r"\b(18|19|20)\d{2}\b", str(value))
  return int(match.group(0)) if match else None


def _title_parts(value: str) -> tuple[str, int | None]:
  match = re.search(r"\s+\(((?:18|19|20)\d{2})\)$", value.strip())
  if match:
    return value[:match.start()].strip(), int(match.group(1))
  return value.strip(), None


def _catalog_index(path: Path, data_dir: Path) -> tuple[dict[int, str], int]:
  keyed: dict[tuple[str, int], list[str]] = defaultdict(list)
  title_only: dict[str, list[tuple[int | None, str]]] = defaultdict(list)
  with path.open(encoding="utf-8-sig", newline="") as handle:
    reader = csv.DictReader(handle)
    required = {"Title", "Year"}
    if not required.issubset(reader.fieldnames or []):
      raise ValueError("Catalog must contain Title and Year columns")
    for row in reader:
      title = (row.get("Title") or "").strip()
      normalized = _normalize_title(title)
      if not normalized:
        continue
      movie_year = _year(row.get("Year", ""))
      title_only[normalized].append((movie_year, title))
      if movie_year is not None:
        keyed[(normalized, movie_year)].append(title)

  unique_keys = {key: values[0] for key, values in keyed.items() if len(values) == 1}
  movie_map: dict[int, str] = {}
  with (data_dir / "u.item").open(encoding="latin-1", newline="") as handle:
    for line in handle:
      fields = line.rstrip("\n").split("|")
      if len(fields) < 2:
        continue
      movie_id = int(fields[0])
      raw_title, item_year = _title_parts(fields[1])
      normalized = _normalize_title(raw_title)
      local_title = None
      if item_year is not None:
        local_title = unique_keys.get((normalized, item_year))
      if local_title is None:
        choices = title_only.get(normalized, [])
        if len(choices) == 1 and (item_year is None or choices[0][0] is None):
          local_title = choices[0][1]
      if local_title is not None:
        movie_map[movie_id] = local_title

  # Do not let multiple MovieLens IDs silently become the same catalog item.
  ids_by_title: dict[str, list[int]] = defaultdict(list)
  for movie_id, title in movie_map.items():
    ids_by_title[title].append(movie_id)
  ambiguous_ids = {movie_id for ids in ids_by_title.values() if len(ids) > 1 for movie_id in ids}
  return {movie_id: title for movie_id, title in movie_map.items() if movie_id not in ambiguous_ids}, len(title_only)


def _movielens_catalog_index(data_dir: Path) -> dict[int, str]:
  """Use every MovieLens item for a dataset-native reference benchmark."""
  movie_map: dict[int, str] = {}
  with (data_dir / "u.item").open(encoding="latin-1", newline="") as handle:
    for line_number, line in enumerate(handle, start=1):
      fields = line.rstrip("\n").split("|")
      if len(fields) < 2 or not fields[1].strip():
        raise ValueError(f"Malformed MovieLens item row at line {line_number}")
      movie_id = int(fields[0])
      title = fields[1].strip()
      if movie_id in movie_map:
        raise ValueError(f"Duplicate MovieLens movie ID at line {line_number}")
      movie_map[movie_id] = title
  if not movie_map:
    raise ValueError("MovieLens item catalog is empty")
  return movie_map


def _read_ratings(path: Path, mapped_ids: set[int]) -> tuple[dict[int, list[tuple[int, int, float]]], int, int, int]:
  by_user: dict[int, list[tuple[int, int, float]]] = defaultdict(list)
  total_rows = 0
  first_timestamp: int | None = None
  last_timestamp: int | None = None
  with path.open(encoding="ascii") as handle:
    for line_number, line in enumerate(handle, start=1):
      fields = line.split()
      if len(fields) != 4:
        raise ValueError(f"Malformed rating row at line {line_number}")
      user_id, movie_id, rating, timestamp = int(fields[0]), int(fields[1]), float(fields[2]), int(fields[3])
      if not 1 <= rating <= 5 or timestamp < 0:
        raise ValueError(f"Out-of-range rating row at line {line_number}")
      total_rows += 1
      first_timestamp = timestamp if first_timestamp is None else min(first_timestamp, timestamp)
      last_timestamp = timestamp if last_timestamp is None else max(last_timestamp, timestamp)
      if movie_id in mapped_ids:
        by_user[user_id].append((timestamp, movie_id, rating))
  return by_user, total_rows, first_timestamp or 0, last_timestamp or 0


def _chronological_split(
  events: list[tuple[int, int, float]],
  min_train: int = MIN_TRAIN_RATINGS,
) -> tuple[list[tuple[int, int, float]], list[tuple[int, int, float]]] | None:
  events = sorted(events, key=lambda row: (row[0], row[1]))
  if len(events) <= min_train:
    return None
  target = max(min_train, min(len(events) - 1, math.floor(len(events) * 0.8)))
  boundaries = [idx for idx in range(1, len(events)) if events[idx - 1][0] < events[idx][0]]
  boundaries = [idx for idx in boundaries if min_train <= idx < len(events)]
  if not boundaries:
    return None
  split_at = min(boundaries, key=lambda idx: (abs(idx - target), idx))
  return events[:split_at], events[split_at:]


def _rank_candidates(
  candidate_ids: set[int],
  scores: dict[Any, float],
  id_to_title: dict[int, str],
  top_n: int,
) -> list[int]:
  return sorted(
    candidate_ids,
    key=lambda movie_id: (-float(scores.get(movie_id, 0.0)), id_to_title[movie_id].casefold(), movie_id),
  )[:top_n]


def _metric_row(ranked: list[int], relevant: set[int], id_to_title: dict[int, str]) -> dict[str, float]:
  from app.ml.metrics import evaluate_ranking

  rec_titles = [id_to_title[movie_id] for movie_id in ranked[:K]]
  rel_titles = [id_to_title[movie_id] for movie_id in relevant]
  return evaluate_ranking(rec_titles, rel_titles, k=K)


def _summarize_user_scores(
  rows_by_model: dict[str, dict[int, list[dict[str, float]]]],
  bootstrap_samples: int,
  seed: int,
) -> dict[str, Any]:
  model_names = sorted(rows_by_model)
  metric_names = [f"ndcg@{K}", f"recall@{K}", f"precision@{K}", f"map@{K}"]
  user_means: dict[str, dict[int, dict[str, float]]] = {}
  for model in model_names:
    user_means[model] = {
      user_id: {
        metric: sum(row[metric] for row in rows) / len(rows)
        for metric in metric_names
      }
      for user_id, rows in rows_by_model[model].items()
      if rows
    }

  def mean_ci(values: list[float], rng: random.Random) -> dict[str, float | int]:
    if not values:
      return {"mean": 0.0, "ci95_low": 0.0, "ci95_high": 0.0, "users": 0}
    means = []
    for _ in range(bootstrap_samples):
      draw = [values[rng.randrange(len(values))] for _ in values]
      means.append(sum(draw) / len(draw))
    means.sort()
    low = means[int(0.025 * (len(means) - 1))]
    high = means[int(0.975 * (len(means) - 1))]
    return {
      "mean": round(sum(values) / len(values), 4),
      "ci95_low": round(low, 4),
      "ci95_high": round(high, 4),
      "users": len(values),
    }

  result: dict[str, Any] = {"by_model": {}, "paired_user_bootstrap_delta": {}}
  rng = random.Random(seed)
  for model in model_names:
    result["by_model"][model] = {
      metric: mean_ci([row[metric] for row in user_means[model].values()], rng)
      for metric in metric_names
    }

  for model in ("user_cf_pure", "item_cf_pure", "selected_cf_blended"):
    if model not in user_means:
      continue
    for baseline in ("most_rated", "most_liked", "bayesian_mean"):
      if baseline not in user_means:
        continue
      shared_users = sorted(set(user_means[model]) & set(user_means[baseline]))
      result["paired_user_bootstrap_delta"][f"{model}_minus_{baseline}"] = {
        metric: mean_ci(
          [user_means[model][uid][metric] - user_means[baseline][uid][metric] for uid in shared_users],
          rng,
        )
        for metric in metric_names
      }
  return result


def _tune_cf_weight(
  inner_train: dict[int, dict[int, float]],
  inner_validation: dict[int, list[tuple[int, float]]],
  id_to_title: dict[int, str],
  recommenders: dict[str, Any],
) -> tuple[str, str, float, dict[str, float], int]:
  """Select the CF model and popularity prior/blend on nested validation."""
  from app.ml.user_cf_core import blend_with_popularity_prior

  metric_rows: dict[tuple[str, str, float], list[float]] = {
    (name, prior_name, weight): []
    for name in recommenders
    for prior_name in POPULARITY_PRIORS
    for weight in CF_WEIGHT_GRID
  }
  validation_users = 0
  for user_id in sorted(inner_validation):
    user_train = inner_train[user_id]
    candidate_ids = set(id_to_title) - set(user_train)
    if not candidate_ids:
      continue
    relevant = {
      movie_id for movie_id, rating in inner_validation[user_id]
      if rating >= RATING_THRESHOLD and movie_id in candidate_ids
    }
    scores_by_model = {
      name: scorer(inner_train, user_id, top_n=len(candidate_ids))
      for name, scorer in recommenders.items()
    }
    validation_users += 1
    for name, cf_scores in scores_by_model.items():
      for prior_name in POPULARITY_PRIORS:
        for weight in CF_WEIGHT_GRID:
          blended = blend_with_popularity_prior(
            inner_train,
            user_id,
            cf_scores,
            weight,
            top_n=len(candidate_ids),
            prior_name=prior_name,
          )
          ranked = _rank_candidates(candidate_ids, blended, id_to_title, K)
          metric_rows[(name, prior_name, weight)].append(
            _metric_row(ranked, relevant, id_to_title)[f"ndcg@{K}"]
          )

  means = {
    f"{name}|{prior_name}|{weight:.2f}": round(sum(rows) / len(rows), 4) if rows else 0.0
    for (name, prior_name, weight), rows in metric_rows.items()
  }
  best = max((sum(rows) / len(rows) for rows in metric_rows.values() if rows), default=0.0)
  # Within 0.005 NDCG of the best setting, prefer lower CF and simpler priors.
  eligible = [
    (name, prior_name, weight)
    for (name, prior_name, weight), rows in metric_rows.items()
    if rows and sum(rows) / len(rows) >= best - 0.005
  ]
  selected_model, selected_prior, selected_weight = min(
    eligible,
    key=lambda option: (
      option[2],
      list(recommenders).index(option[0]),
      POPULARITY_PRIORS.index(option[1]),
    ),
  ) if eligible else ("user_cf", "rating_count", 0.0)
  if selected_weight == 0.0:
    selected_model = "none"
  return selected_model, selected_prior, selected_weight, means, validation_users


def evaluate(
  data_dir: Path = DEFAULT_DATA_DIR,
  catalog_path: Path = DEFAULT_CATALOG,
  bootstrap_samples: int = 2000,
  seed: int = 42,
  catalog_scope: str = "local",
) -> dict[str, Any]:
  if catalog_scope not in {"local", "movielens"}:
    raise ValueError("catalog_scope must be 'local' or 'movielens'")
  required_files = [data_dir / "u.item", data_dir / "u.data"]
  missing = [str(path.name) for path in required_files if not path.is_file()]
  if missing:
    raise FileNotFoundError(
      "MovieLens 100K files are missing: " + ", ".join(missing)
      + ". Download and extract the official archive; see Movie_Recommend_System/data/README.md."
    )
  if catalog_scope == "local" and not catalog_path.is_file():
    raise FileNotFoundError(f"Catalog file not found: {catalog_path.name}")

  try:
    from app.ml.user_cf_core import (
      blend_with_popularity_prior,
      build_item_rating_model,
      recommend_from_item_rating_data,
      recommend_from_rating_data,
    )
  except ModuleNotFoundError as exc:
    raise RuntimeError("Install the project Python requirements before running this evaluation") from exc

  if catalog_scope == "local":
    id_to_title, local_title_count = _catalog_index(catalog_path, data_dir)
    catalog_movie_count = local_title_count
    catalog_description = "exact title/year matches to the local application catalog"
  else:
    id_to_title = _movielens_catalog_index(data_dir)
    local_title_count = len({_normalize_title(title) for title in id_to_title.values()})
    catalog_movie_count = len(id_to_title)
    catalog_description = "all items in the MovieLens 100K catalog"
  ratings_by_user, raw_rating_count, first_ts, last_ts = _read_ratings(
    data_dir / "u.data", set(id_to_title)
  )

  train: dict[int, dict[int, float]] = defaultdict(dict)
  train_events: dict[int, list[tuple[int, int, float]]] = {}
  test: dict[int, list[tuple[int, float]]] = defaultdict(list)
  train_count = test_count = skipped_users = 0
  for user_id, events in ratings_by_user.items():
    split = _chronological_split(events)
    if split is None:
      skipped_users += 1
      continue
    train_rows, test_rows = split
    train_events[user_id] = train_rows
    train[user_id] = {movie_id: rating for _, movie_id, rating in train_rows}
    test[user_id] = [(movie_id, rating) for _, movie_id, rating in test_rows]
    train_count += len(train_rows)
    test_count += len(test_rows)

  if len(id_to_title) < 50 or not train or not test:
    raise ValueError(
      "Insufficient catalog overlap for evaluation; need at least 50 uniquely matched movies "
      "and users with both train and test ratings."
    )

  inner_train: dict[int, dict[int, float]] = defaultdict(dict)
  inner_validation: dict[int, list[tuple[int, float]]] = {}
  inner_validation_count = 0
  for user_id, events in train_events.items():
    inner_split = _chronological_split(events, min_train=MIN_TUNE_TRAIN_RATINGS)
    if inner_split is None:
      continue
    train_rows, validation_rows = inner_split
    inner_train[user_id] = {movie_id: rating for _, movie_id, rating in train_rows}
    inner_validation[user_id] = [(movie_id, rating) for _, movie_id, rating in validation_rows]
    inner_validation_count += len(validation_rows)

  inner_item_model = build_item_rating_model(
    inner_train,
    min_overlap=3,
    shrinkage=10.0,
  )
  recommenders = {
    "user_cf": lambda data, uid, top_n: recommend_from_rating_data(
      data, uid, top_n=top_n, min_overlap=3, max_neighbors=50, shrinkage=10.0,
    ),
    "item_cf": lambda data, uid, top_n: recommend_from_item_rating_data(
      data,
      uid,
      top_n=top_n,
      min_overlap=3,
      shrinkage=10.0,
      model=inner_item_model,
    ),
  }
  selected_cf_model, selected_popularity_prior, selected_cf_weight, validation_ndcg, tuning_users = _tune_cf_weight(
    inner_train,
    inner_validation,
    id_to_title,
    recommenders,
  )

  outer_item_model = build_item_rating_model(train, min_overlap=3, shrinkage=10.0)

  item_sum: dict[int, float] = defaultdict(float)
  item_count: dict[int, int] = defaultdict(int)
  positive_count: dict[int, int] = defaultdict(int)
  all_train_ratings = []
  for user_ratings in train.values():
    for movie_id, rating in user_ratings.items():
      item_sum[movie_id] += rating
      item_count[movie_id] += 1
      if rating >= RATING_THRESHOLD:
        positive_count[movie_id] += 1
      all_train_ratings.append(rating)
  global_mean = sum(all_train_ratings) / max(len(all_train_ratings), 1)
  most_rated = {movie_id: float(count) for movie_id, count in item_count.items()}
  most_liked = {movie_id: float(count) for movie_id, count in positive_count.items()}
  bayesian_mean = {
    movie_id: (item_sum[movie_id] + 10.0 * global_mean) / (item_count[movie_id] + 10.0)
    for movie_id in id_to_title
  }

  model_rows: dict[str, dict[int, list[dict[str, float]]]] = {
    "most_rated": defaultdict(list),
    "most_liked": defaultdict(list),
    "bayesian_mean": defaultdict(list),
    "user_cf_pure": defaultdict(list),
    "item_cf_pure": defaultdict(list),
    "selected_cf_blended": defaultdict(list),
  }
  user_cf_covered = 0
  users_evaluated = 0
  users_with_relevant_test = 0
  relevant_test_ratings = 0
  for user_id in sorted(test):
    user_train = train[user_id]
    candidate_ids = set(id_to_title) - set(user_train)
    if not candidate_ids:
      continue
    relevant = {
      movie_id for movie_id, rating in test[user_id]
      if rating >= RATING_THRESHOLD and movie_id in candidate_ids
    }
    if relevant:
      users_with_relevant_test += 1
      relevant_test_ratings += len(relevant)
    users_evaluated += 1
    most_ranked = _rank_candidates(candidate_ids, most_rated, id_to_title, K)
    bayes_ranked = _rank_candidates(candidate_ids, bayesian_mean, id_to_title, K)
    cf_scores = recommend_from_rating_data(
      train,
      user_id,
      top_n=len(candidate_ids),
      min_overlap=3,
      max_neighbors=50,
      shrinkage=10.0,
    )
    item_cf_scores = recommend_from_item_rating_data(
      train,
      user_id,
      top_n=len(candidate_ids),
      min_overlap=3,
      shrinkage=10.0,
      model=outer_item_model,
    )
    cf_ranked = _rank_candidates(candidate_ids, cf_scores, id_to_title, K)
    item_cf_ranked = _rank_candidates(candidate_ids, item_cf_scores, id_to_title, K)
    selected_cf_scores = (
      cf_scores if selected_cf_model == "user_cf"
      else item_cf_scores if selected_cf_model == "item_cf"
      else {}
    )
    blended_scores = blend_with_popularity_prior(
      train,
      user_id,
      selected_cf_scores,
      selected_cf_weight,
      top_n=len(candidate_ids),
      prior_name=selected_popularity_prior,
    )
    blended_ranked = _rank_candidates(candidate_ids, blended_scores, id_to_title, K)
    if cf_scores:
      user_cf_covered += 1

    model_rows["most_rated"][user_id].append(_metric_row(most_ranked, relevant, id_to_title))
    liked_ranked = _rank_candidates(candidate_ids, most_liked, id_to_title, K)
    model_rows["most_liked"][user_id].append(_metric_row(liked_ranked, relevant, id_to_title))
    model_rows["bayesian_mean"][user_id].append(_metric_row(bayes_ranked, relevant, id_to_title))
    model_rows["user_cf_pure"][user_id].append(_metric_row(cf_ranked, relevant, id_to_title))
    model_rows["item_cf_pure"][user_id].append(_metric_row(item_cf_ranked, relevant, id_to_title))
    model_rows["selected_cf_blended"][user_id].append(_metric_row(blended_ranked, relevant, id_to_title))

  timestamp_min = datetime.fromtimestamp(first_ts, timezone.utc).isoformat() if first_ts else None
  timestamp_max = datetime.fromtimestamp(last_ts, timezone.utc).isoformat() if last_ts else None
  title_match_rate = len(id_to_title) / max(catalog_movie_count, 1)
  return {
    "protocol": {
      "split": "per-user chronological 80/20 boundary without splitting equal timestamps",
      "minimum_train_ratings": MIN_TRAIN_RATINGS,
      "relevance_threshold_stars": RATING_THRESHOLD,
      "k": K,
      "candidate_set": (
        "all uniquely title/year-matched local catalog movies not rated in training"
        if catalog_scope == "local"
        else "all MovieLens 100K movies not rated in training"
      ),
      "weight_selection": {
        "nested_split": "chronological inner 80/20 split within the outer training history",
        "validation_users": tuning_users,
        "validation_ratings": inner_validation_count,
        "candidate_cf_weights": list(CF_WEIGHT_GRID),
        "candidate_popularity_priors": list(POPULARITY_PRIORS),
        "metric": f"mean NDCG@{K}",
        "selection_rule": (
          "best mean NDCG; within 0.005, choose lower CF weight, then user-CF, "
          "then rating-count prior"
        ),
        "selected_cf_model": selected_cf_model,
        "selected_popularity_prior": selected_popularity_prior,
        "selected_cf_weight": selected_cf_weight,
        "validation_ndcg@5_by_model_and_weight": validation_ndcg,
      },
      "hyperparameter_tuning_on_test": False,
      "bootstrap_unit": "user; percentile paired bootstrap",
      "bootstrap_samples": bootstrap_samples,
      "seed": seed,
    },
    "data": {
      "dataset": "MovieLens 100K",
      "snapshot": "stable release collected 1997-09 through 1998-04",
      "source": "GroupLens Research, University of Minnesota",
      "catalog_scope": catalog_scope,
      "catalog_description": catalog_description,
      "raw_ratings": raw_rating_count,
      "mapped_ratings": sum(len(rows) for rows in ratings_by_user.values()),
      "unmapped_ratings": raw_rating_count - sum(len(rows) for rows in ratings_by_user.values()),
      "mapped_movies": len(id_to_title),
      "catalog_unique_title_keys": local_title_count,
      "catalog_movies": catalog_movie_count,
      "movie_match_rate": round(title_match_rate, 4),
      "users_with_mapped_ratings": len(ratings_by_user),
      "users_evaluated": users_evaluated,
      "users_with_relevant_test_items": users_with_relevant_test,
      "relevant_test_ratings": relevant_test_ratings,
      "users_skipped_for_short_profiles": skipped_users,
      "user_cf_coverage": round(user_cf_covered / max(users_evaluated, 1), 4),
      "train_ratings": train_count,
      "test_ratings": test_count,
      "inner_validation_ratings": inner_validation_count,
      "rating_period_utc": {"start": timestamp_min, "end": timestamp_max},
      "u_data_sha256": hashlib.sha256((data_dir / "u.data").read_bytes()).hexdigest(),
      "u_item_sha256": hashlib.sha256((data_dir / "u.item").read_bytes()).hexdigest(),
      "catalog_sha256": (
        hashlib.sha256(catalog_path.read_bytes()).hexdigest()
        if catalog_scope == "local"
        else None
      ),
    },
    "software": {"python": platform.python_version(), "scorer": "user_cf_core/recommend_from_rating_data + popularity prior"},
    "metrics": _summarize_user_scores(model_rows, bootstrap_samples, seed),
    "interpretation": (
      "This is a warm-start collaborative-filtering benchmark on a historical public dataset. "
      "The CF/popularity blend is selected on a nested temporal validation split and evaluated "
      "on the untouched outer chronological test split. The limited exact title/year catalog "
      "overlap does not validate semantic query relevance, cold-start behavior, or current users."
    ),
  }


def main() -> int:
  parser = argparse.ArgumentParser(description=__doc__)
  parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
  parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG)
  parser.add_argument(
    "--catalog-scope",
    choices=("local", "movielens"),
    default="local",
    help=(
      "Evaluate exact local-catalog matches (deployment evidence) or all MovieLens items "
      "(dataset-native reference benchmark)."
    ),
  )
  parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
  parser.add_argument("--bootstrap-samples", type=int, default=2000)
  parser.add_argument("--seed", type=int, default=42)
  args = parser.parse_args()
  if args.bootstrap_samples < 100:
    parser.error("--bootstrap-samples must be at least 100")
  try:
    result = evaluate(
      args.data_dir,
      args.catalog,
      args.bootstrap_samples,
      args.seed,
      args.catalog_scope,
    )
  except (FileNotFoundError, ValueError, RuntimeError) as exc:
    parser.error(str(exc))
  args.output.parent.mkdir(parents=True, exist_ok=True)
  args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
  print(json.dumps(result, indent=2, ensure_ascii=False))
  return 0


if __name__ == "__main__":
  raise SystemExit(main())

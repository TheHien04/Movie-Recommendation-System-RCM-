"""Sample hybrid fusion weights and select them on validation NDCG@K."""
from __future__ import annotations

import json
import random
from copy import deepcopy
from itertools import product
from pathlib import Path
from typing import Dict

import numpy as np

from app.ml.evaluation import recommend_for_case
from app.ml.hybrid import (
  DEFAULT_WEIGHTS,
  HybridRecommender,
  load_hybrid_weights,
  set_hybrid_weights,
)
from app.ml.metrics import evaluate_ranking

VALIDATION_CASES = Path(__file__).resolve().parents[2].parent / "data" / "validation_cases.json"


def _avg_ndcg(cases: list, k: int = 5) -> float:
  hybrid = HybridRecommender()
  ndcgs = []
  for case in cases:
    ranked = recommend_for_case(hybrid, case, top_n=k)
    titles = [r["title"] for r in ranked]
    ndcgs.append(evaluate_ranking(titles, case.get("expected_movies", []), k=k)[f"ndcg@{k}"])
  return float(np.mean(ndcgs)) if ndcgs else 0.0


def tune_hybrid_weights(k: int = 5, max_trials: int = 24, random_seed: int = 42) -> Dict[str, float]:
  if not VALIDATION_CASES.exists() or max_trials <= 0:
    return load_hybrid_weights()

  cases = json.loads(VALIDATION_CASES.read_text(encoding="utf-8"))
  if not cases:
    return load_hybrid_weights()

  # Do not allocate fusion weight to a component that cannot return scores in
  # this environment. This keeps training artifacts reproducible across hosts.
  neural_available = HybridRecommender().ncf.available
  active_default_weights = dict(DEFAULT_WEIGHTS)
  if not neural_available:
    active_default_weights["neural"] = 0.0
    total = sum(active_default_weights.values())
    active_default_weights = {key: value / total for key, value in active_default_weights.items()}

  set_hybrid_weights(active_default_weights)
  default_ndcg = _avg_ndcg(cases, k)
  best_weights = dict(active_default_weights)
  best_ndcg = default_ndcg

  grid = {
    "semantic": [0.30, 0.40, 0.50],
    "collaborative": [0.10, 0.20, 0.30],
    "neural": [0.05, 0.10, 0.15] if neural_available else [0.0],
    "rule": [0.10, 0.20, 0.30],
    "rating": [0.05, 0.10],
  }

  keys = list(grid.keys())
  combinations = list(product(*grid.values()))
  trials = random.Random(random_seed).sample(combinations, min(max_trials, len(combinations)))
  for values in trials:
    weights = dict(zip(keys, values))
    weights["user_cf"] = active_default_weights["user_cf"]
    weights["user_signal"] = active_default_weights["user_signal"]
    total = sum(weights.values())
    if total <= 0:
      continue
    normalized = {key: val / total for key, val in weights.items()}
    set_hybrid_weights(normalized)
    avg = _avg_ndcg(cases, k)
    if avg > best_ndcg:
      best_ndcg = avg
      best_weights = deepcopy(normalized)

  if best_ndcg < default_ndcg:
    set_hybrid_weights(dict(active_default_weights))
    best_weights = dict(active_default_weights)
    best_ndcg = default_ndcg

  set_hybrid_weights(best_weights)
  result = dict(best_weights)
  result["_tuned_ndcg"] = round(best_ndcg, 4)
  return result

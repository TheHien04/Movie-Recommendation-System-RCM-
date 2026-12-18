#!/usr/bin/env python3
"""Offline ML training: TF-IDF/Transformers, SVD, Neural CF (PyTorch), hyperparameter tuning."""
from __future__ import annotations

import hashlib
import json
import os
import platform
import sys
from datetime import datetime, timezone
from importlib import metadata
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.data.movie_repository import DATA_PATH, get_dataframe  # noqa: E402
from app.data.validation import validate_movie_dataframe  # noqa: E402
from app.ml.embeddings import SENTENCE_TRANSFORMER_MODEL  # noqa: E402
from app.ml.evaluation import recommend_for_case  # noqa: E402
from app.ml.hybrid import HybridRecommender, save_hybrid_weights  # noqa: E402
from app.ml.hyperopt import tune_hybrid_weights  # noqa: E402
from app.ml.metrics import evaluate_ranking  # noqa: E402
from app.ml.ncf import train_ncf  # noqa: E402
from app.ml.user_cf import get_user_cf_config  # noqa: E402

ARTIFACT_VERSION = os.getenv("ML_ARTIFACT_VERSION", "v1")
ARTIFACT_DIR = BACKEND / "artifacts" / ARTIFACT_VERSION
TEST_CASES = BACKEND.parent / "data" / "test_cases.json"


def _hash_file(path: Path) -> str:
  return hashlib.sha256(path.read_bytes()).hexdigest()


def _package_versions() -> dict[str, str | None]:
  packages = {
    "numpy": "numpy",
    "pandas": "pandas",
    "scipy": "scipy",
    "scikit_learn": "scikit-learn",
    "joblib": "joblib",
    "sentence_transformers": "sentence-transformers",
    "torch": "torch",
  }
  versions = {}
  for key, package in packages.items():
    try:
      versions[key] = metadata.version(package)
    except metadata.PackageNotFoundError:
      versions[key] = None
  return versions


def _build_svd_item_factors(df: pd.DataFrame, n_components: int = 48) -> np.ndarray:
  genre_users: dict[str, dict[int, float]] = {}
  for idx, row in df.iterrows():
    rating = float(row.get("imdbRating") or 0)
    if rating <= 0:
      continue
    for genre in str(row["Genre"]).split(","):
      genre = genre.strip().lower()
      if genre:
        genre_users.setdefault(genre, {})[idx] = max(genre_users.get(genre, {}).get(idx, 0), rating)

  user_ids = sorted(genre_users.keys())
  matrix = np.zeros((len(user_ids), len(df)))
  for user_idx, genre in enumerate(user_ids):
    for movie_idx, rating in genre_users[genre].items():
      matrix[user_idx, movie_idx] = rating

  n_comp = min(n_components, max(2, min(matrix.shape) - 1))
  svd = TruncatedSVD(n_components=n_comp, random_state=42)
  return normalize(svd.fit_transform(matrix.T))


def _load_cases(path: Path) -> list[dict]:
  if not path.is_file():
    raise FileNotFoundError(f"Required evaluation set not found: {path.name}")
  cases = json.loads(path.read_text(encoding="utf-8"))
  if not isinstance(cases, list) or not cases:
    raise ValueError(f"Evaluation set must be a non-empty JSON list: {path.name}")
  for case in cases:
    if not isinstance(case, dict) or not isinstance(case.get("input"), str) or not case["input"].strip():
      raise ValueError(f"Each case in {path.name} needs a string input")
    if not isinstance(case.get("expected_movies"), list) or not case["expected_movies"]:
      raise ValueError(f"Each case in {path.name} needs non-empty expected_movies")
  return cases


def _validate_case_sets(validation_cases: list[dict], test_cases: list[dict], titles: list[str]) -> None:
  validation_queries = {case["input"].strip().casefold() for case in validation_cases}
  test_queries = {case["input"].strip().casefold() for case in test_cases}
  if len(validation_queries) != len(validation_cases) or len(test_queries) != len(test_cases):
    raise ValueError("An evaluation set contains duplicate normalized queries")
  if validation_queries & test_queries:
    raise ValueError("Validation and test sets contain duplicate normalized queries")

  catalog_titles = {title.strip().casefold() for title in titles}
  invalid = [
    movie
    for case in validation_cases + test_cases
    for movie in case["expected_movies"]
    if not isinstance(movie, str) or movie.strip().casefold() not in catalog_titles
  ]
  if invalid:
    raise ValueError("Evaluation labels contain titles outside the validated catalog")


def _offline_eval(cases: list[dict] | None = None) -> dict:
  cases = cases if cases is not None else _load_cases(TEST_CASES)
  hybrid = HybridRecommender()
  k = 5
  metrics = []
  for case in cases:
    ranked = recommend_for_case(hybrid, case, top_n=k)
    titles = [r["title"] for r in ranked]
    metrics.append(evaluate_ranking(titles, case.get("expected_movies", []), k=k))

  if not metrics:
    return {}
  return {
    f"avg_precision@{k}": round(float(np.mean([m[f"precision@{k}"] for m in metrics])), 4),
    f"avg_recall@{k}": round(float(np.mean([m[f"recall@{k}"] for m in metrics])), 4),
    f"avg_ndcg@{k}": round(float(np.mean([m[f"ndcg@{k}"] for m in metrics])), 4),
    f"avg_map@{k}": round(float(np.mean([m[f"map@{k}"] for m in metrics])), 4),
    "eval_cases": len(metrics),
  }


def train() -> dict:
  data_path = Path(DATA_PATH)
  if not data_path.exists():
    raise FileNotFoundError(DATA_PATH)

  validation_path = BACKEND.parent / "data" / "validation_cases.json"
  validation_cases = _load_cases(validation_path)
  test_cases = _load_cases(TEST_CASES)

  raw = pd.read_csv(
    DATA_PATH,
    dtype={"imdbRating": float, "rottenRating": float, "tmdbRating": float},
  )
  report = validate_movie_dataframe(raw)
  if not report.valid:
    raise ValueError(f"Data validation failed: {report.errors}")

  df = get_dataframe()
  titles = df["Title"].tolist()
  _validate_case_sets(validation_cases, test_cases, titles)
  corpus = df["content_text"].tolist()

  ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

  vectorizer = TfidfVectorizer(stop_words="english", max_features=10000)
  tfidf_matrix = vectorizer.fit_transform(corpus)
  joblib.dump(vectorizer, ARTIFACT_DIR / "tfidf_vectorizer.joblib")
  sparse.save_npz(ARTIFACT_DIR / "tfidf_matrix.npz", tfidf_matrix)

  engine = "tfidf"
  transformer_mode = os.getenv("TRAIN_SENTENCE_TRANSFORMERS", "auto").strip().casefold()
  if transformer_mode not in {"auto", "0", "false", "no", "1", "true", "yes"}:
    raise ValueError("TRAIN_SENTENCE_TRANSFORMERS must be auto, true, or false")
  use_transformers = transformer_mode in {"auto", "1", "true", "yes"}
  stale_embeddings = ARTIFACT_DIR / "embedding_matrix.npy"
  if use_transformers:
    try:
      from sentence_transformers import SentenceTransformer

      model = SentenceTransformer(SENTENCE_TRANSFORMER_MODEL)
      embedding_matrix = model.encode(corpus, show_progress_bar=False, normalize_embeddings=True)
      np.save(stale_embeddings, embedding_matrix)
      engine = "sentence-transformers"
      print(f"Trained multilingual Transformer embeddings: {SENTENCE_TRANSFORMER_MODEL}")
    except Exception as exc:
      print(f"Sentence-Transformers unavailable, TF-IDF fallback: {exc}")
      if stale_embeddings.exists():
        stale_embeddings.unlink()
  elif stale_embeddings.exists():
    stale_embeddings.unlink()
    print("Sentence-Transformers disabled by configuration; using TF-IDF")

  item_factors = _build_svd_item_factors(df)
  np.save(ARTIFACT_DIR / "svd_item_factors.npy", item_factors)
  (ARTIFACT_DIR / "titles.json").write_text(json.dumps(titles), encoding="utf-8")

  train_synthetic_ncf = os.getenv("TRAIN_SYNTHETIC_NCF", "false").strip().casefold()
  if train_synthetic_ncf not in {"0", "false", "no", "1", "true", "yes"}:
    raise ValueError("TRAIN_SYNTHETIC_NCF must be true or false")
  if train_synthetic_ncf in {"1", "true", "yes"}:
    ncf_report = train_ncf(epochs=12)
  else:
    ncf_report = {"trained": False, "reason": "disabled by default; synthetic persona labels"}
    print("NeuMF disabled; set TRAIN_SYNTHETIC_NCF=true to run the synthetic-persona experiment")
  if not ncf_report.get("trained"):
    for stale_name in ("ncf_model.pt", "ncf_meta.json"):
      stale_path = ARTIFACT_DIR / stale_name
      if stale_path.exists():
        stale_path.unlink()
  print(f"Neural CF: {ncf_report}")
  user_cf_config = get_user_cf_config()

  tuned_weights = tune_hybrid_weights()
  save_hybrid_weights({k: v for k, v in tuned_weights.items() if not k.startswith("_")})
  print(f"Tuned hybrid weights: {tuned_weights}")

  eval_metrics = _offline_eval(test_cases)
  popularity_prior = user_cf_config.get("popularity_prior", "rating_count")
  prior_label = "most-liked" if popularity_prior == "positive_count" else "most-rated"
  manifest = {
    "version": ARTIFACT_VERSION,
    "model_family": "hybrid-v3",
    "created_at": datetime.now(timezone.utc).isoformat(),
    "data_hash": report.data_hash,
    "csv_hash": _hash_file(data_path),
    "row_count": report.row_count,
    "engine": engine,
    "embedding_model": SENTENCE_TRANSFORMER_MODEL if engine == "sentence-transformers" else None,
    "svd_components": int(item_factors.shape[1]),
    "neural_cf": ncf_report,
    "user_rating_recommender": user_cf_config,
    "hybrid_weights": {k: v for k, v in tuned_weights.items() if not k.startswith("_")},
    "validation_ndcg@5": tuned_weights.get("_tuned_ndcg"),
    "validation_cases": len(validation_cases),
    "validation_cases_hash": _hash_file(validation_path) if validation_path.exists() else None,
    "test_cases_hash": _hash_file(TEST_CASES) if TEST_CASES.exists() else None,
    "validation_warnings": report.warnings,
    "offline_eval": eval_metrics,
    "offline_eval_status": "fresh",
    "retrain_required": False,
    "weights_source": "validation_cases.json (seeded sample of candidate grid, seed=42)",
    "training_config": {
      "ncf_mode": "synthetic-persona opt-in" if train_synthetic_ncf in {"1", "true", "yes"} else "disabled",
      "ncf_epochs": 12 if train_synthetic_ncf in {"1", "true", "yes"} else None,
      "ncf_random_seed": 42,
      "weight_search_trials": 24,
      "weight_search_seed": 42,
      "evaluation_k": 5,
      "sentence_transformers_mode": transformer_mode,
      "sentence_transformer_model": SENTENCE_TRANSFORMER_MODEL,
    },
    "environment": {
      "python": platform.python_version(),
      "platform": platform.platform(),
      "packages": _package_versions(),
    },
    "ml_stack": [
      (
        "Transformer semantic retrieval (Sentence-BERT)"
        if engine == "sentence-transformers"
        else "Semantic retrieval (TF-IDF)"
      ),
      "TruncatedSVD over synthetic genre personas",
      "Rule-based NLP constraints",
      "MMR diversification",
      "Seeded weight search on a separate validation set",
      (
        f"{prior_label} account-rating prior "
        "(user-CF weight=0; selected by MovieLens validation)"
        if user_cf_config.get("user_cf_weight") == 0.0
        else (
          "User-rating CF + "
          f"{prior_label} prior "
          f"(CF weight={user_cf_config.get('user_cf_weight')})"
        )
      ),
    ],
  }
  if ncf_report.get("trained"):
    manifest["ml_stack"].append("NeuMF over synthetic genre/director personas (PyTorch)")
  else:
    manifest["ml_stack"].append(
      f"NeuMF not trained: {ncf_report.get('reason', 'unavailable')}"
    )
  manifest["artifact_hashes"] = {
    path.name: _hash_file(path)
    for path in sorted(ARTIFACT_DIR.iterdir())
    if path.is_file() and path.name != "manifest.json"
  }
  (ARTIFACT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
  print(json.dumps(manifest, indent=2))
  return manifest


if __name__ == "__main__":
  train()

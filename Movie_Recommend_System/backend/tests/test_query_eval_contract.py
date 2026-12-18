import json
from pathlib import Path

import pytest

from app.ml.evaluation import recommend_for_case
from app.ml.hybrid import HybridRecommender
from app.ml.metrics import evaluate_ranking

TEST_CASES = Path(__file__).resolve().parents[2] / "data" / "test_cases.json"
K = 5
METRIC_KEYS = (f"precision@{K}", f"recall@{K}", f"ndcg@{K}", f"map@{K}")


@pytest.fixture(scope="module")
def cases():
  return json.loads(TEST_CASES.read_text(encoding="utf-8"))


def test_query_benchmark_metrics_are_well_formed(cases):
  assert len(cases) == 20
  assert all(case.get("expected_movies") for case in cases)
  hybrid = HybridRecommender()
  for case in cases:
    ranked = recommend_for_case(hybrid, case, top_n=K)
    titles = [row["title"] for row in ranked]
    metrics = evaluate_ranking(titles, case.get("expected_movies", []), k=K)
    assert set(METRIC_KEYS).issubset(metrics)
    assert all(0.0 <= metrics[key] <= 1.0 for key in METRIC_KEYS)


def test_ml_evaluate_endpoint(client, cases):
  response = client.get("/api/ml/evaluate")
  assert response.status_code == 200
  payload = response.get_json()
  assert payload["cases"] == len(cases)
  assert len(payload["results"]) == len(cases)
  assert all(0.0 <= payload[f"avg_{key}"] <= 1.0 for key in METRIC_KEYS)

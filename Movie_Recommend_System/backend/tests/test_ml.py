import os
import sys

import pytest  # noqa: F401

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)

from app.ml.embeddings import SemanticRecommender
from app.ml.hybrid import HybridRecommender, _recommendation_explanation
from app.ml.metrics import ndcg_at_k, precision_at_k
from app.ml.svd_cf import SVDCollaborativeRecommender
from app.ml.user_cf_core import (
  blend_with_popularity_prior,
  recommend_from_item_rating_data,
  recommend_from_rating_data,
)
from app.services.nlp_service import _rule_based_extract, is_vietnamese_text


def test_rule_based_genre_extraction():
  result = _rule_based_extract("recommend horror movies")
  assert "horror" in result["genres"]


def test_semantic_returns_results():
  semantic = SemanticRecommender()
  results = semantic.recommend_from_query("science fiction space adventure", top_n=5)
  assert len(results) > 0


def test_svd_collaborative_returns_results():
  cf = SVDCollaborativeRecommender()
  results = cf.recommend_from_genres(("drama",), top_n=5)
  assert len(results) > 0


def test_hybrid_ranking():
  hybrid = HybridRecommender()
  ranked = hybrid.recommend("horror movies", requirements={"genres": ["horror"]}, top_n=5)
  assert len(ranked) <= 5
  assert "title" in ranked[0]
  assert "score" in ranked[0]


def test_english_recommendation_explanation_is_not_misclassified_as_vietnamese():
  query = "mind-bending sci-fi movies like Inception"
  assert not is_vietnamese_text(query)
  assert _recommendation_explanation(query, "The Prestige", {}, [], ["Inception"]) == (
    'Suggested for its content similarity to “Inception”.'
  )
  assert is_vietnamese_text("Tìm phim khoa học viễn tưởng giống Inception")


def test_ranking_metrics():
  assert precision_at_k(["A", "B", "C"], ["A", "C"], k=3) == pytest.approx(2 / 3)
  assert ndcg_at_k(["A", "B", "C"], ["A", "C"], k=3) > 0


def test_user_cf_uses_positive_neighbors_and_excludes_seen_movies():
  ratings = {
    "target": {"A": 5, "B": 3, "C": 1},
    "positive_neighbor": {"A": 5, "B": 3, "C": 1, "D": 5, "E": 1},
    "negative_neighbor": {"A": 1, "B": 3, "C": 5, "F": 5},
  }

  scores = recommend_from_rating_data(ratings, "target", top_n=10)

  assert scores == {"D": pytest.approx(1.0)}


def test_user_cf_requires_three_variable_co_ratings():
  too_little_overlap = {
    "target": {"A": 5, "B": 3, "C": 1},
    "neighbor": {"A": 5, "B": 3, "D": 5},
  }
  constant_profile = {
    "target": {"A": 4, "B": 4, "C": 4},
    "neighbor": {"A": 1, "B": 2, "C": 5, "D": 5},
  }

  assert recommend_from_rating_data(too_little_overlap, "target") == {}
  assert recommend_from_rating_data(constant_profile, "target") == {}


def test_popularity_prior_provides_a_safe_sparse_profile_fallback():
  ratings = {
    "target": {"seen": 5},
    "neighbor_a": {"seen": 5, "popular": 4},
    "neighbor_b": {"seen": 4, "popular": 5, "other": 4},
  }

  scores = recommend_from_rating_data(
    ratings,
    "target",
    user_cf_weight=0.0,
  )

  assert scores["popular"] == pytest.approx(1.0)
  assert "seen" not in scores


def test_positive_rating_prior_ranks_liked_movies_over_total_rating_volume():
  ratings = {
    "target": {"seen": 5},
    "u1": {"A": 5, "B": 4},
    "u2": {"A": 1, "B": 4},
    "u3": {"A": 1, "C": 4},
  }

  most_rated = recommend_from_rating_data(ratings, "target", user_cf_weight=0.0)
  most_liked = recommend_from_rating_data(
    ratings,
    "target",
    user_cf_weight=0.0,
    prior_name="positive_count",
  )

  assert next(iter(most_rated)) == "A"
  assert next(iter(most_liked)) == "B"


def test_item_based_cf_finds_movies_with_similar_rating_patterns():
  ratings = {
    "target": {"A": 5, "B": 1},
    "u1": {"A": 5, "B": 1, "C": 5},
    "u2": {"A": 4, "B": 1, "C": 4},
    "u3": {"A": 5, "B": 2, "C": 5},
  }

  scores = recommend_from_item_rating_data(
    ratings,
    "target",
    min_overlap=2,
    shrinkage=0,
  )

  assert scores["C"] > 0
  assert set(scores).isdisjoint({"A", "B"})


def test_popularity_blend_preserves_cf_signal_for_personalized_items():
  ratings = {
    "target": {"seen": 5},
    "neighbor_a": {"seen": 5, "popular": 4, "personal": 5},
    "neighbor_b": {"seen": 4, "popular": 5},
  }

  scores = blend_with_popularity_prior(
    ratings,
    "target",
    {"personal": 1.0},
    user_cf_weight=0.75,
  )

  assert scores["personal"] == 1.0
  assert "seen" not in scores

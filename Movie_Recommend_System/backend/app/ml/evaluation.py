"""Deterministic offline query path shared by tuning and final evaluation."""
from __future__ import annotations

from typing import Any

from app.ml.hybrid import HybridRecommender
from app.services.nlp_service import _rule_based_extract, extract_reference_titles


def recommend_for_case(hybrid: HybridRecommender, case: dict[str, Any], top_n: int = 5) -> list[dict]:
  query = str(case["input"])
  requirements = case.get("requirements") or _rule_based_extract(query)
  if "rule_titles" in case:
    rule_titles = list(case["rule_titles"])
  else:
    from app.services.recommend_service import filter_local_movies

    rule_titles = list(filter_local_movies(
      tuple(requirements.get("actors", [])),
      tuple(requirements.get("genres", [])),
      tuple(requirements.get("directors", [])),
    ))
  return hybrid.recommend(
    query,
    requirements=requirements,
    rule_titles=rule_titles,
    reference_titles=list(extract_reference_titles(query)),
    top_n=top_n,
  )

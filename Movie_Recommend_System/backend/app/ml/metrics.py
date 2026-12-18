"""Ranking metrics used in modern recommender evaluation."""
import math
import re
import unicodedata
from typing import Iterable, Sequence


def _normalize_title(title: str) -> str:
  value = unicodedata.normalize("NFKC", str(title)).casefold().replace("&", " and ")
  value = re.sub(r"[^\w]+", " ", value, flags=re.UNICODE)
  return " ".join(value.split())


def _normalized_set(items: Iterable[str]) -> set[str]:
  return {normalized for item in items if (normalized := _normalize_title(item))}


def _normalized_ranked(items: Sequence[str], k: int | None = None) -> list[str]:
  limit = len(items) if k is None else max(k, 0)
  if limit == 0:
    return []
  ranked = []
  seen = set()
  for item in items:
    normalized = _normalize_title(item)
    if not normalized or normalized in seen:
      continue
    seen.add(normalized)
    ranked.append(normalized)
    if len(ranked) >= limit:
      break
  return ranked


def precision_at_k(recommended: Sequence[str], relevant: Iterable[str], k: int = 5) -> float:
  if k <= 0:
    return 0.0
  rec = _normalized_ranked(recommended, k)
  rel = _normalized_set(relevant)
  return sum(item in rel for item in rec) / k


def recall_at_k(recommended: Sequence[str], relevant: Iterable[str], k: int = 5) -> float:
  rec = _normalized_ranked(recommended, k)
  rel = _normalized_set(relevant)
  if not rel:
    return 0.0
  return sum(item in rel for item in rec) / len(rel)


def dcg_at_k(recommended: Sequence[str], relevant: Iterable[str], k: int = 5) -> float:
  rel = _normalized_set(relevant)
  dcg = 0.0
  for idx, item in enumerate(_normalized_ranked(recommended, k)):
    if item in rel:
      dcg += 1.0 / math.log2(idx + 2)
  return dcg


def ndcg_at_k(recommended: Sequence[str], relevant: Iterable[str], k: int = 5) -> float:
  rel = _normalized_set(relevant)
  dcg = dcg_at_k(recommended, rel, k)
  ideal_hits = min(len(rel), max(k, 0))
  if ideal_hits == 0:
    return 0.0
  idcg = sum(1.0 / math.log2(i + 2) for i in range(ideal_hits))
  return dcg / idcg if idcg else 0.0


def average_precision(recommended: Sequence[str], relevant: Iterable[str], k: int | None = None) -> float:
  rel = _normalized_set(relevant)
  if not rel:
    return 0.0
  hits = 0
  score = 0.0
  ranked = _normalized_ranked(recommended, k)
  for idx, item in enumerate(ranked):
    if item in rel:
      hits += 1
      score += hits / (idx + 1)
  denominator = len(rel) if k is None else min(len(rel), max(k, 0))
  return score / denominator if denominator else 0.0


def evaluate_ranking(recommended: Sequence[str], relevant: Sequence[str], k: int = 5) -> dict:
  ap_at_k = round(average_precision(recommended, relevant, k=k), 4)
  return {
    f"precision@{k}": round(precision_at_k(recommended, relevant, k), 4),
    f"recall@{k}": round(recall_at_k(recommended, relevant, k), 4),
    f"ndcg@{k}": round(ndcg_at_k(recommended, relevant, k), 4),
    f"map@{k}": ap_at_k,
    "map": ap_at_k,
  }

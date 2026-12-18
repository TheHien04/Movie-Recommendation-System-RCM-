"""Dataset schema validation — Great Expectations–style checks without extra deps."""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field

import pandas as pd

REQUIRED_COLUMNS = [
  "Poster_Link", "Title", "Certificate", "Overview", "Runtime (min)",
  "Genre", "Actors", "Director", "Year", "imdbRating",
]


@dataclass
class ValidationReport:
  valid: bool
  row_count: int
  data_hash: str
  errors: list[str] = field(default_factory=list)
  warnings: list[str] = field(default_factory=list)


def _hash_dataframe(df: pd.DataFrame) -> str:
  payload = df[["Title", "Genre", "imdbRating"]].to_csv(index=False).encode()
  return hashlib.sha256(payload).hexdigest()


def validate_movie_dataframe(df: pd.DataFrame) -> ValidationReport:
  errors: list[str] = []
  warnings: list[str] = []

  missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
  if missing:
    errors.append(f"Missing columns: {missing}")

  if df.empty:
    errors.append("Dataset is empty")

  if "Title" in df.columns:
    dupes = int(df["Title"].duplicated().sum())
    if dupes:
      warnings.append(f"{dupes} duplicate titles detected")

  rating_ranges = {
    "imdbRating": 10,
    "rottenRating": 100,
    "tmdbRating": 10,
  }
  for field_name, maximum in rating_ranges.items():
    if field_name not in df.columns:
      continue
    values = pd.to_numeric(df[field_name], errors="coerce")
    malformed = int((df[field_name].notna() & values.isna()).sum())
    if malformed:
      warnings.append(f"{malformed} non-numeric values in {field_name}")
    invalid = int((values.notna() & ((values < 0) | (values > maximum))).sum())
    if invalid:
      warnings.append(f"{invalid} rows with {field_name} outside [0, {maximum}]")
    if field_name in ("imdbRating", "rottenRating"):
      zero_count = int((values == 0).sum())
      if zero_count:
        warnings.append(f"{zero_count} rows use {field_name}=0; confirm this is an unavailable-value code")

  return ValidationReport(
    valid=len(errors) == 0,
    row_count=len(df),
    data_hash=_hash_dataframe(df) if not df.empty and "Title" in df.columns else "",
    errors=errors,
    warnings=warnings,
  )

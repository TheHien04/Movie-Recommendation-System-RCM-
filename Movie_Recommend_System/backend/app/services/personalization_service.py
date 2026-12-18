"""Personalized recommendations from user events, watchlist, and ratings."""
from app.data.movie_repository import get_dataframe
from app.ml.hybrid import HybridRecommender
from app.services.user_signals import get_user_signals


def get_personalized_feed(user_id=None, limit: int = 8) -> list:
  df = get_dataframe()
  hybrid = HybridRecommender()

  if not user_id:
    return _popular_diverse_feed(df, limit)

  signals = get_user_signals(user_id)
  genre_weights = signals["genre_weights"]

  if not genre_weights and not signals["seed_titles"]:
    return _popular_diverse_feed(df, limit)

  if genre_weights:
    top_genres = [g for g, _ in genre_weights.most_common(2)]
    query = f"best {' and '.join(top_genres)} movies"
    requirements = {"genres": top_genres}
  else:
    query = "movies similar to my favorites"
    requirements = {}

  ranked = hybrid.recommend(
    query,
    requirements=requirements,
    rule_titles=signals["seed_titles"][:8],
    avoid_titles=signals["avoid_titles"],
    top_n=limit + len(signals["avoid_titles"]),
  )

  cards = []
  avoid = set(signals["avoid_titles"])
  for item in ranked:
    title = item["title"]
    if title in avoid:
      continue
    row = df[df["Title"] == title]
    if row.empty:
      continue
    card = _row_to_card(row.iloc[0])
    card["personalized"] = True
    card["explanation"] = item.get("explanation", "Based on your ratings, watchlist, and browsing.")
    cards.append(card)
    if len(cards) >= limit:
      break

  if not cards:
    return _popular_diverse_feed(df, limit)

  return cards


def _popular_diverse_feed(df, limit: int) -> list:
  """Use strong catalog ratings while avoiding a starter shelf dominated by one genre."""
  if limit <= 0:
    return []

  ranked = df.sort_values("imdbRating", ascending=False)
  selected = []
  selected_titles = set()
  seen_primary_genres = set()

  # First choose the highest-rated film from each primary genre.
  for _, row in ranked.iterrows():
    title = row["Title"]
    genres = [
      genre.strip().lower()
      for genre in str(row.get("Genre") or "").split(",")
      if genre.strip() and genre.strip().lower() != "nan"
    ]
    primary_genre = genres[0] if genres else ""
    if title in selected_titles or not primary_genre or primary_genre in seen_primary_genres:
      continue
    selected.append(row)
    selected_titles.add(title)
    seen_primary_genres.add(primary_genre)
    if len(selected) >= limit:
      break

  # If the catalog has fewer genres than requested, fill remaining slots by rating.
  if len(selected) < limit:
    for _, row in ranked.iterrows():
      title = row["Title"]
      if title in selected_titles:
        continue
      selected.append(row)
      selected_titles.add(title)
      if len(selected) >= limit:
        break

  return [_row_to_card(row) for row in selected]


def _row_to_card(row) -> dict:
  year = row.get("Year")
  return {
    "title": row["Title"],
    "poster": row.get("Poster_Link"),
    "genre": row.get("Genre"),
    "imdb_rating": float(row.get("imdbRating") or 0),
    "description": row.get("Overview"),
    "year": int(year) if year is not None and str(year) != "nan" else None,
  }

from app.services.movie_service import (
  _positive_imdb_rating_or_none,
  _positive_rotten_rating_or_none,
)
from app.services.nlp_service import (
  _rule_based_extract,
  extract_reference_titles,
  extract_requirements,
)
from app.services.recommend_service import filter_local_movies, get_movie_recommendations
from app.services.top5movie_service import find_exact_match


def test_vietnamese_genre_queries_apply_catalog_constraints():
  horror_query = "phim ma hay"
  requirements = extract_requirements(horror_query)
  assert "horror" in requirements["genres"]

  allowed = set(filter_local_movies((), ("horror",), ()))
  recommendations = get_movie_recommendations(horror_query, requirements)
  assert recommendations
  assert {row["title"] for row in recommendations} <= allowed


def test_similarity_query_uses_reference_title_and_excludes_it():
  query = "phim khoa học viễn tưởng giống Interstellar"
  requirements = extract_requirements(query)
  assert "science fiction" in requirements["genres"]
  assert extract_reference_titles(query) == ("Interstellar",)

  allowed = set(filter_local_movies((), ("science fiction",), ()))
  recommendations = get_movie_recommendations(query, requirements)
  titles = {row["title"] for row in recommendations}
  assert titles
  assert "Interstellar" not in titles
  assert titles <= allowed


def test_similarity_recommendations_do_not_return_the_seed_movie():
  query = "movies like Interstellar"
  titles = {
    row["title"]
    for row in get_movie_recommendations(query, extract_requirements(query))
  }
  assert titles
  assert "Interstellar" not in titles


def test_unrecognized_query_does_not_fall_back_to_popular_movies():
  assert get_movie_recommendations("asdf qwerty zzz", {}) == []


def test_broad_discovery_request_uses_movies_with_valid_imdb_scores():
  recommendations = get_movie_recommendations("recommend something good", {})
  assert len(recommendations) == 5
  assert all(row["score"] > 0 for row in recommendations)
  assert all(row["breakdown"].get("rating", 0) > 0 for row in recommendations)


def test_natural_language_exact_title_does_not_trigger_generic_fallback():
  assert find_exact_match("Can you recommend Interstellar?") == "Interstellar"
  assert find_exact_match("movies like Interstellar") is None


def test_missing_or_invalid_imdb_score_is_not_presented_as_a_real_rating():
  assert _positive_imdb_rating_or_none(0) is None
  assert _positive_imdb_rating_or_none(float("nan")) is None
  assert _positive_imdb_rating_or_none(11) is None
  assert _positive_imdb_rating_or_none(8.2) == 8.2
  assert _positive_rotten_rating_or_none(0) is None
  assert _positive_rotten_rating_or_none(100) == 100
  assert _positive_rotten_rating_or_none(101) is None


def test_genre_and_similarity_keywords_respect_word_boundaries():
  assert "war" not in _rule_based_extract("recommend a movie about a warrior")["genres"]
  assert "war" in _rule_based_extract("phim chiến tranh")["genres"]
  assert extract_reference_titles("This is likely about Interstellar") == ()

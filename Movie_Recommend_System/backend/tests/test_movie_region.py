def test_movie_detail_passes_selected_region_to_service(client, monkeypatch):
  import app.routes.movie as movie_routes

  calls = []

  def fake_details(title, region):
    calls.append((title, region))
    return {"title": title, "watch_region": region}

  monkeypatch.setattr(movie_routes, "get_movie_details", fake_details)

  response = client.get("/movie/Arrival?region=GB")

  assert response.status_code == 200
  assert response.get_json()["watch_region"] == "GB"
  assert calls == [("Arrival", "GB")]


def test_movie_detail_uses_vietnam_as_safe_default_for_invalid_region(client, monkeypatch):
  import app.routes.movie as movie_routes

  calls = []
  monkeypatch.setattr(
    movie_routes,
    "get_movie_details",
    lambda title, region: calls.append((title, region)) or {"title": title, "watch_region": region},
  )

  response = client.get("/movie/Arrival?region=<script>")

  assert response.status_code == 200
  assert calls == [("Arrival", "VN")]


def test_provider_lookup_reads_the_selected_country(monkeypatch):
  import app.services.movie_service as movie_service

  class Response:
    def json(self):
      return {
        "results": {
          "VN": {"flatrate": [{"provider_name": "Vietnam Stream", "logo_path": "/vn.png"}]},
          "US": {"rent": [{"provider_name": "US Rental", "logo_path": "/us.png"}]},
        },
      }

  monkeypatch.setattr(movie_service, "TMDB_API_KEY", "test-key")
  monkeypatch.setattr(movie_service.requests, "get", lambda *args, **kwargs: Response())
  movie_service.get_watch_providers_tmdb.cache_clear()

  vn = movie_service.get_watch_providers_tmdb(101, "VN")
  us = movie_service.get_watch_providers_tmdb(101, "US")

  assert vn[0]["name"] == "Vietnam Stream"
  assert vn[0]["type"] == "stream"
  assert us[0]["name"] == "US Rental"
  assert us[0]["type"] == "rent"
  movie_service.get_watch_providers_tmdb.cache_clear()

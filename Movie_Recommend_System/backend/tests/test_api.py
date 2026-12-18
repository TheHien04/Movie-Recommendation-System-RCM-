def test_health_endpoint(client):
  response = client.get("/api/health")
  assert response.status_code == 200
  payload = response.get_json()
  assert payload["status"] in ("ok", "degraded")
  assert "checks" in payload


def test_random_movies(client):
  response = client.get("/random_movies")
  assert response.status_code == 200
  payload = response.get_json()
  assert "movies" in payload
  assert len(payload["movies"]) <= 3


def test_recommend_endpoint(client):
  response = client.post("/recommend", json={"query": "phim kinh dị"})
  assert response.status_code == 200
  payload = response.get_json()
  assert "recommended_movies" in payload
  assert payload["model"] in ("hybrid-v3", "hybrid-rag-v2")
  assert payload["variant"] in ("A", "B")


def test_cookie_session_rejects_untrusted_write_origin(client):
  registered = client.post(
    "/api/auth/register",
    json={"email": "csrf-test@cinemate.test", "password": "cinemate-test-2026"},
    headers={"Origin": "http://localhost:5173"},
  )
  assert registered.status_code == 201

  rating = client.post(
    "/api/users/ratings",
    json={"movie_title": "The Shawshank Redemption", "rating": 5},
    headers={"Origin": "https://untrusted.example"},
  )
  assert rating.status_code == 403

  event = client.post(
    "/api/events",
    json={"event_type": "click", "movie_title": "The Shawshank Redemption"},
    headers={"Origin": "https://untrusted.example"},
  )
  assert event.status_code == 403

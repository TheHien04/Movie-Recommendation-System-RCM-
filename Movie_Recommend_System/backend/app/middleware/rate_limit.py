"""Shared production rate limiting with a small local development fallback."""
from __future__ import annotations

import hashlib
import hmac
import logging
import threading
import time
from collections import defaultdict, deque
from functools import wraps

from flask import jsonify, request

from app.config.settings import settings

logger = logging.getLogger(__name__)
_buckets: dict[str, deque[float]] = defaultdict(deque)
_bucket_lock = threading.Lock()
_redis_client = None
_redis_lock = threading.Lock()
_last_memory_sweep = 0.0


def client_ip() -> str:
  # ProxyFix is enabled for the single trusted Render proxy hop in production.
  # Do not read X-Forwarded-For here: clients can supply that header themselves.
  return request.remote_addr or "unknown"


def _redis():
  global _redis_client
  if _redis_client is None:
    with _redis_lock:
      if _redis_client is None:
        from redis import Redis

        _redis_client = Redis.from_url(
          settings.REDIS_URL,
          socket_connect_timeout=1.5,
          socket_timeout=1.5,
          health_check_interval=30,
          decode_responses=True,
        )
  return _redis_client


def _identity_key(ip: str) -> str:
  digest = hmac.new(settings.SECRET_KEY.encode(), ip.encode(), hashlib.sha256).hexdigest()[:24]
  endpoint = request.endpoint or request.path
  return f"cinemate:rate:{endpoint}:{digest}"


def _memory_count(key: str, now: float, window: int) -> int:
  global _last_memory_sweep
  with _bucket_lock:
    bucket = _buckets[key]
    while bucket and now - bucket[0] >= window:
      bucket.popleft()
    bucket.append(now)
    if now - _last_memory_sweep > 60:
      cutoff = now - window
      expired = [name for name, items in _buckets.items() if not items or items[-1] < cutoff]
      for name in expired:
        _buckets.pop(name, None)
      _last_memory_sweep = now
    return len(bucket)


def rate_limit(max_requests: int | None = None, window_sec: int | None = None):
  limit = max_requests or settings.RATE_LIMIT_REQUESTS
  window = window_sec or settings.RATE_LIMIT_WINDOW_SEC

  def decorator(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
      if request.environ.get("werkzeug.server.testing"):
        return f(*args, **kwargs)

      now = time.time()
      window_start = int(now // window) * window
      retry_after = max(1, int(window_start + window - now))
      key = _identity_key(client_ip())

      if settings.REDIS_URL:
        try:
          redis_key = f"{key}:{window_start}"
          count = int(_redis().eval(
            "local count = redis.call('INCR', KEYS[1]); "
            "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; "
            "return count",
            1,
            redis_key,
            retry_after + 1,
          ))
        except Exception:
          if settings.ENV == "production":
            logger.warning("Shared rate-limit store unavailable; rejecting request")
            return jsonify({"error": "Request protection is temporarily unavailable"}), 503
          count = _memory_count(key, now, window)
      elif settings.ENV == "production":
        return jsonify({"error": "Request protection is not configured"}), 503
      else:
        count = _memory_count(key, now, window)

      if count > limit:
        response = jsonify({"error": "Rate limit exceeded", "retry_after_sec": retry_after})
        response.status_code = 429
        response.headers["Retry-After"] = str(retry_after)
        return response
      return f(*args, **kwargs)
    return wrapper
  return decorator

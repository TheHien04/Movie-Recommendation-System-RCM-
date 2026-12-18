"""Measure warm latency for the local movie search endpoint.

This is a repeatable smoke benchmark, not a production capacity test.
"""
from __future__ import annotations

import argparse
import json
import math
import statistics
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
from urllib.request import urlopen


def _request(url: str, timeout: float) -> tuple[int, dict]:
  with urlopen(url, timeout=timeout) as response:
    return response.status, json.loads(response.read())


def _timed_request(url: str, timeout: float) -> tuple[float, int, int]:
  started = time.perf_counter()
  status, payload = _request(url, timeout)
  elapsed_ms = (time.perf_counter() - started) * 1000
  return elapsed_ms, status, len(payload.get("results", []))


def _percentile(values: list[float], percentile: float) -> float:
  ordered = sorted(values)
  index = max(0, math.ceil(percentile * len(ordered)) - 1)
  return ordered[index]


def main() -> None:
  parser = argparse.ArgumentParser(description=__doc__)
  parser.add_argument("--base-url", default="http://127.0.0.1:5001")
  parser.add_argument("--query", default="Inception")
  parser.add_argument("--limit", type=int, default=12)
  parser.add_argument("--samples", type=int, default=30)
  parser.add_argument("--warmups", type=int, default=4)
  parser.add_argument("--concurrency", type=int, default=1)
  parser.add_argument("--timeout", type=float, default=15)
  args = parser.parse_args()

  if not 1 <= args.limit <= 30:
    parser.error("--limit must be between 1 and 30")
  if args.samples < 1 or args.warmups < 0:
    parser.error("--samples must be positive and --warmups cannot be negative")
  if not 1 <= args.concurrency <= 64:
    parser.error("--concurrency must be between 1 and 64")
  if args.timeout <= 0:
    parser.error("--timeout must be positive")

  query = urlencode({"q": args.query, "limit": args.limit})
  url = f"{args.base_url.rstrip('/')}/api/search?{query}"
  for _ in range(args.warmups):
    _request(url, args.timeout)

  started = time.perf_counter()
  with ThreadPoolExecutor(max_workers=args.concurrency) as executor:
    futures = [executor.submit(_timed_request, url, args.timeout) for _ in range(args.samples)]
    measurements = [future.result() for future in futures]
  wall_time_s = time.perf_counter() - started
  latencies_ms = [measurement[0] for measurement in measurements]
  status = measurements[-1][1]
  result_count = measurements[-1][2]
  report = {
    "endpoint": "/api/search",
    "query": args.query,
    "status": status,
    "returned_results": result_count,
    "samples": args.samples,
    "warmups": args.warmups,
    "concurrency": args.concurrency,
    "total_wall_ms": round(wall_time_s * 1000, 2),
    "p50_ms": round(statistics.median(latencies_ms), 2),
    "p95_ms": round(_percentile(latencies_ms, 0.95), 2),
    "mean_ms": round(statistics.mean(latencies_ms), 2),
    "min_ms": round(min(latencies_ms), 2),
    "max_ms": round(max(latencies_ms), 2),
    "throughput_rps": round(args.samples / wall_time_s, 2),
  }
  print(json.dumps(report, indent=2))


if __name__ == "__main__":
  main()

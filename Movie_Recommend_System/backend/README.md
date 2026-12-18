# Cinemate Backend

## Run

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ../../requirements-dev.txt
cp .env.example .env
python app.py
```

## Tests

```bash
pytest -q
```

## ML modules

- `app/ml/content_based.py` — TF-IDF + cosine similarity
- `app/ml/collaborative.py` — item-item CF
- `app/ml/hybrid.py` — weighted hybrid scorer

Optional model-training dependencies (PyTorch and Sentence-Transformers) are isolated in `../../requirements-ml.txt`. To enable Sentry reporting, install `../../requirements-observability.txt` and configure `SENTRY_DSN`.

## Search latency benchmark

Start the backend in one terminal, then run this in another:

```bash
python scripts/benchmark_search.py --samples 30 --warmups 4
```

It reports local p50/p95 latency for `/api/search`. Add `--concurrency 8` to send eight requests at a time. This smoke benchmark helps compare code changes; it does not estimate production capacity.

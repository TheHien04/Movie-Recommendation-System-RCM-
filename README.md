# Cinemate

Movie recommendation platform combining semantic content retrieval, synthetic genre-persona models, hybrid ranking, retrieval-augmented generation (RAG), and user-signal personalization.

[![CI](https://github.com/TheHien04/Movie-Recommendation-System-RCM-/actions/workflows/ci.yml/badge.svg)](https://github.com/TheHien04/Movie-Recommendation-System-RCM-/actions/workflows/ci.yml)

**Live demo:** [cinemate-live.onrender.com](https://cinemate-live.onrender.com)  
**Static mirror:** [thehien04.github.io/Movie-Recommendation-System-RCM-](https://thehien04.github.io/Movie-Recommendation-System-RCM-/)  
**Source:** [github.com/TheHien04/Movie-Recommendation-System-RCM-](https://github.com/TheHien04/Movie-Recommendation-System-RCM-)

---

## Table of contents

1. [Overview](#overview)
2. [Problem statement](#problem-statement)
3. [System architecture](#system-architecture)
4. [Machine learning pipeline](#machine-learning-pipeline)
5. [Evaluation](#evaluation)
6. [Product walkthrough](#product-walkthrough)
7. [Technology stack](#technology-stack)
8. [Local development](#local-development)
9. [Deployment](#deployment)
10. [Documentation](#documentation)
11. [Security](#security)

---

## Overview

Cinemate is a course capstone prototype: users express preferences in natural language (chat, search, mood filters), and the system retrieves, ranks, and diversifies recommendations from a catalog of approximately 500 titles. For authenticated users, watchlist entries, star ratings, and browse events feed back into the ranking pipeline.

**Core capabilities**

| Capability | Description |
|------------|-------------|
| Hybrid v3 | Multilingual Sentence-BERT when trained and available, TF-IDF serving fallback, genre-persona TruncatedSVD, query constraints, MMR diversification |
| AI query understanding | Optional OpenAI Responses API with strict JSON Schema; deterministic Vietnamese and English rules when unavailable |
| RAG | Catalog-grounded retrieval with optional OpenAI Responses API answer generation; requests use `store=false` |
| A/B testing | Variant assignment for Hybrid vs RAG |
| Personalization | Watchlist, ratings, and browse events influence recommendation seeds and genre weights; the current validated rating prior falls back to account-wide popularity |
| Group discovery | Movie Night blends separate semantic rankings for 2–5 viewers and shows a fairness-aware shared score plus each member’s relative fit |
| Regional availability | Streaming offers follow the viewer’s selected country (Vietnam by default) using TMDB watch-provider data |
| MLOps | Versioned artifacts, separate validation and test query sets, model card, metric-contract checks in CI |
| Platform | HttpOnly same-origin sessions, Redis-backed rate limiting, Alembic migrations, PostgreSQL, Docker, unified Render deploy |

---

## Problem statement

Given a movie catalog \(\mathcal{M}\) and a user query \(q\) (natural language text), return a ranked subset \(TopK \subset \mathcal{M}\) that maximizes relevance and diversity, optionally constrained by genre, cast, or director metadata.

**Project objectives**

| # | Objective | Status |
|---|-----------|--------|
| 1 | Content-based filtering (TF-IDF / transformer embeddings) | Complete |
| 2 | TruncatedSVD over synthetic genre personas | Prototype |
| 3 | NeuMF over synthetic genre/director personas (optional PyTorch) | Prototype |
| 4 | Hybrid fusion with validation-set weight search | Complete |
| 5 | RAG-based conversational recommendations | Complete |
| 6 | Offline metrics for query/catalog matching; separate rating-based CF benchmark | Prototype |
| 7 | Full-stack web application and cloud deployment | Complete |
| 8 | Behavioral personalization (ratings, watchlist, events) | Complete |

---

## System architecture

```mermaid
flowchart TB
  subgraph Client["Frontend — React 19 / Vite"]
    UI[Home · Chat · Search · Movie Night · Watchlist · Profile]
  end

  subgraph API["Backend — Flask / Gunicorn"]
    Routes[REST API · OpenAPI]
    Auth[JWT · Rate limits · Password policy]
    SPA[Static SPA — unified deploy]
  end

  subgraph ML["ML layer"]
    SEM[Sentence-BERT / TF-IDF]
    SVD[TruncatedSVD genre personas]
    NCF[NeuMF synthetic personas]
    HYB[Hybrid fusion · MMR]
    RAG[RAG · OpenAI Responses API optional]
  end

  subgraph Data["Data & ops"]
    CSV[(movie.csv)]
    PG[(PostgreSQL)]
    ART[artifacts/v1/]
  end

  UI --> Routes
  Routes --> HYB
  Routes --> RAG
  HYB --> SEM & SVD & NCF
  RAG --> SEM
  Routes --> PG
  HYB --> CSV
  ART --> HYB
```

**Recommendation flow:** parse query and extract constraints → score candidates via semantic retrieval, synthetic genre-persona channels, request-time user-rating neighbors when available, user seeds, and metadata rules → weighted fusion → MMR re-ranking → response with score metadata. The offline SVD and NeuMF channels use synthetic personas; request-time user-rating CF uses real ratings only when enough users have overlapping rated titles.

---

## Machine learning pipeline

```
movie.csv
  → schema validation & text feature engineering
  → content embeddings (checked-in TF-IDF; optional multilingual Sentence-BERT)
  → SVD item factors (synthetic genre-persona matrix)
  → optional NeuMF training (synthetic genre/director personas, BCE loss)
  → seeded sample of fusion weights tuned on validation_cases.json
  → evaluate once on separate test_cases.json
  → export artifacts/v1/ + manifest.json
```

Train locally:

```bash
cd Movie_Recommend_System/backend
python scripts/train_models.py
```

NeuMF is a synthetic-persona experiment and stays disabled by default. To opt in explicitly, install the optional training dependencies with `pip install -r ../../requirements-ml.txt`, then run `TRAIN_SYNTHETIC_NCF=true python scripts/train_models.py`.

OpenAI is optional. Set `OPENAI_API_KEY` and `OPENAI_MODEL` in the backend `.env` to enable structured query extraction and RAG answer generation; without a key, local rules and a catalog-grounded response keep recommendation flows available. The default model is `gpt-6-luna`. To train multilingual Sentence-BERT artifacts, install `../../requirements-ml.txt` from the backend directory and run `TRAIN_SENTENCE_TRANSFORMERS=true python scripts/train_models.py`; the checked-in artifacts currently use TF-IDF.

Model documentation: [MODEL_CARD.md](MODEL_CARD.md)

Project report: [updated PDF](output/pdf/Cinemate_ML_Project_Report.pdf) · [Markdown source](Report/Report.md)

Regenerate the PDF with `python -m pip install -r Report/requirements.txt && python Report/build_report_pdf.py`.

---

## Evaluation

Evaluation uses 18 validation queries for weight selection and 20 separate test queries in `Movie_Recommend_System/data/test_cases.json`. Validation combines exact catalog metadata queries with six manually curated semantic queries. Genre, actor, and director test queries use exact catalog metadata matches; psychological and classic test queries use manually curated labels. Offline evaluation runs the same deterministic rule extraction and catalog filtering used for constrained requests. It measures query/catalog constraint matching, not user preference. Title comparison is Unicode and case normalized. A separate MovieLens user-rating benchmark is documented in `Movie_Recommend_System/data/README.md`.

The previously published `~0.11` NDCG@5 result is stale. The checked-in TF-IDF query run reports validation NDCG@5 0.7174 on 18 queries and test Precision@5 0.8700, Recall@5 0.3011, NDCG@5 0.9000, and MAP@5 0.9000 on 20 queries. These are curated query/catalog matching diagnostics, not user-preference metrics. On the deployment-scope MovieLens evaluation, only 68 catalog movies matched; pure user-CF NDCG@5 was 0.0823 versus 0.2772 for most-rated, so the serving artifact keeps CF weight 0.0. A separate dataset-native benchmark over all 1,682 MovieLens items selected a 0.25 user-CF blend with positive-rating-count prior and reached NDCG@5 0.1082 versus 0.1020 for most-liked. That reference result does not validate the app catalog. Sentence-Transformers was disabled; NeuMF is disabled by default because its training labels are synthetic. See [RESULTS.md](RESULTS.md) for both protocols and their limitations.

Rebuild artifacts and evaluate:

```bash
cd Movie_Recommend_System/backend
python scripts/train_models.py
curl http://127.0.0.1:5001/api/ml/evaluate
```

Full report: [RESULTS.md](RESULTS.md)

Metrics are relative to this small catalog and curated query set. They are useful for comparing changes and spotting regressions; they do not estimate performance on a broad population of users.

---

## Product walkthrough

Screenshots follow the primary user journey: discover → query → refine → save → analyze.

### Home — discovery and personalized rails

Landing page with trending titles, personalized recommendations (authenticated), and entry points into AI chat.

| | |
|:---:|:---:|
| ![Home — hero and navigation](Image/home1.jpg) | ![Home — recommendation rails](Image/home2.jpg) |

![Home — stats and discovery](Image/home3.jpg)

### AI chat — Hybrid ML and RAG

Natural-language queries use Hybrid v3 by default, with one-tap starter prompts, grounded match explanations, posters, and optional thumbs feedback. The RAG endpoint adds an optional AI-written answer. Chat history syncs to the user account when signed in.

![AI recommendation chat](Image/ai-chat.jpg)

### Search — semantic retrieval and filters

Catalog search with advanced filters (genre, year, minimum rating); retrieval uses checked-in TF-IDF artifacts with optional multilingual Sentence-BERT support.

![Semantic search](Image/search.jpg)

### Browse — genres and moods

Genre browsing and mood-based recommendation shortcuts mapped to hybrid queries.

| | |
|:---:|:---:|
| ![Browse by genre](Image/genres.jpg) | ![Mood-based recommendations](Image/moods.jpg) |

### Group discovery — Movie Night

Two to five viewers can enter their film tastes and a shared mood. Cinemate runs a semantic catalog search for each person, then ranks candidates using 70% average member rank and 30% weakest member rank. The page also shows each person’s relative rank fit so the group can see who a pick may miss. These fit scores are ranking signals, not calibrated probabilities of enjoyment.

### Streaming availability — country-aware

Choose a country from the global settings to see movie providers for that market. The default is Vietnam; movie details request provider data for the selected ISO country code through TMDB.

### Watchlist and profile

Local-first watchlist with cloud sync, JWT authentication, and usage statistics. Star ratings feed the personalization pipeline.

| | |
|:---:|:---:|
| ![Watchlist](Image/watchlist.jpg) | ![User profile](Image/profile.jpg) |

### ML analysis — model comparison and ranking

| Feature | Purpose |
|---------|---------|
| ML Battle | Side-by-side Hybrid v3 vs RAG on the same query |
| Compare | Cosine similarity matrix across 2–3 titles |
| Leaderboard | Top-rated titles with genre filter |

| | |
|:---:|:---:|
| ![ML Battle](Image/ml-battle.jpg) | ![Movie compare](Image/compare.jpg) |

![Leaderboard](Image/leaderboard.jpg)

---

## Technology stack

| Layer | Technologies |
|-------|----------------|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Backend | Flask, SQLAlchemy, JWT, Gunicorn, OpenAPI 3.0 |
| ML / AI | scikit-learn, optional Sentence-Transformers and PyTorch, OpenAI API |
| Data | PostgreSQL (production), SQLite (development) |
| DevOps | GitHub Actions, Docker, Render Blueprint, GitHub Pages |
| Testing | pytest, Vitest, Playwright E2E |

---

## Local development

**Requirements:** Python 3.11+, Node.js 22+. Optional: `TMDB_API_KEY`, `OPENAI_API_KEY`; `OPENAI_MODEL` defaults to `gpt-6-luna`. Local backend development uses `requirements-dev.txt`; optional neural and transformer training dependencies are isolated in `requirements-ml.txt`.

```bash
# Backend
cd Movie_Recommend_System/backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r ../../requirements-dev.txt
cp .env.example .env    # set secrets locally — never commit .env
python scripts/train_models.py
python app.py           # http://127.0.0.1:5001

# Frontend
cd Movie_Recommend_System/web
npm ci && npm run dev        # http://127.0.0.1:5173
```

**Tests**

```bash
cd Movie_Recommend_System/backend && pytest -q --cov=app --cov-fail-under=45
cd Movie_Recommend_System/web && npm run lint && npm run test && npm run build
docker compose up --build
```

---

## Deployment

| Environment | URL | Notes |
|-------------|-----|-------|
| Render (recommended) | [cinemate-live.onrender.com](https://cinemate-live.onrender.com) | Unified API + SPA; Postgres via `render.yaml` |
| GitHub Pages | [thehien04.github.io/.../](https://thehien04.github.io/Movie-Recommendation-System-RCM-/) | Static frontend; API on Render |

Deploy checklist: [DEPLOY.md](DEPLOY.md)

```bash
# After connecting the repo on Render: Manual Sync render.yaml
# Set TMDB_API_KEY (required) and OPENAI_API_KEY (optional) in the dashboard

curl https://cinemate-live.onrender.com/api/health/ready
```

---

## Documentation

| Document | Contents |
|----------|----------|
| [MODEL_CARD.md](MODEL_CARD.md) | Model architecture, training, limitations |
| [RESULTS.md](RESULTS.md) | Evaluation protocol, current status, personalization |
| [Report/Report.pdf](Report/Report.pdf) | Historical April 2025 report; see [current report notes](Report/Report.md) for the maintained methodology |
| [DEPLOY.md](DEPLOY.md) | Production deployment |
| [SECURITY.md](SECURITY.md) | Security policy and controls |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Development workflow |

**Key API endpoints**

| Endpoint | Description |
|----------|-------------|
| `POST /recommend` | Hybrid or RAG recommendations |
| `GET /api/search?q=` | Semantic search |
| `GET /api/personalized` | Personalized feed (JWT) |
| `GET /api/ml/evaluate` | Offline benchmark |
| `GET /api/ml/explain/<title>` | Score breakdown |
| `POST /api/v1/recommend` | B2B API (`X-API-Key`) |
| `GET /api/health/ready` | Readiness probe |

**Repository layout**

```
.
├── Movie_Recommend_System/
│   ├── backend/         # Flask API, ML modules, migrations, artifacts
│   ├── web/             # Active React + TypeScript frontend
│   ├── data/            # Evaluation datasets and cases
│   └── notebooks/       # ML experiments
├── archive/
│   └── legacy-frontend/ # Retired static UI, retained for reference
├── Image/               # Product screenshots
├── Report/              # Project report and source
├── output/pdf/           # Generated report deliverables
└── docs/                 # Operations and maintenance guides
```

---

## Security

This repository is configured to exclude secrets and local databases from version control (`.env`, `cinemate.db`, keys). Production secrets (`SECRET_KEY`, `ADMIN_API_KEY`, `TMDB_API_KEY`, `OPENAI_API_KEY`, `DATABASE_URL`) must be set only in your hosting provider's environment.

Do not commit:

- `.env` or any file containing API keys or passwords
- SQLite database files (`cinemate.db`)
- Private keys (`.pem`, `.key`)

See [SECURITY.md](SECURITY.md) for the full security policy.

---

## Author

**TheHien04** — Machine Learning course capstone project

## License

MIT. See [LICENSE](LICENSE).

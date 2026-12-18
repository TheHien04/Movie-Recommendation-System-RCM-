<div align="center">

# Cinemate

### Movie discovery that fits the night — and the people watching

A bilingual movie discovery app and Machine Learning course project. Cinemate combines catalog search, hybrid recommendations, group picks, and lightweight taste personalization in one product.

[Live app](https://cinemate-live.onrender.com) · [GitHub Pages mirror](https://thehien04.github.io/Movie-Recommendation-System-RCM-/) · [Project report](Report/Cinemate_ML_Project_Report.pdf)

[![CI](https://github.com/TheHien04/Movie-Recommendation-System-RCM-/actions/workflows/ci.yml/badge.svg)](https://github.com/TheHien04/Movie-Recommendation-System-RCM-/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![English-language Cinemate home screen with colorful movie-night mascots](docs/screenshots/01-home.jpg)

</div>

---

## Contents

**Product:** [Overview](#product) · [Screenshots](#screenshots) · [Technology stack](#technology-stack) · [Recommendation design](#recommendation-design) · [Evaluation](#evaluation)

**Development:** [Repository layout](#repository-layout) · [Run locally](#run-locally) · [Quality checks](#quality-checks)

**Release:** [Deploy](#deploy) · [Security](#security) · [Project documents](#project-documents) · [License](#license)

## Product

Cinemate helps a viewer move from “what should we watch?” to a short, explainable list of films from a catalog of about 500 titles. The interface supports Vietnamese and English. OpenAI and TMDB credentials are optional; core discovery falls back to local models and catalog data.

### What you can do

- Search by title, genre, cast, director, or story; refine by year and rating.
- Ask for a film in natural language and see recommendations with a short reason.
- Blend the tastes of 2–5 people into one group shortlist with member-level fit signals.
- Save a watchlist, rate films, and use those signals to personalize later picks.
- Compare Hybrid v3 with the RAG path, explore moods and genres, and compare titles.
- Browse posters and streaming providers by selected country when TMDB is configured.

## Technology stack

| Area | Technologies |
|:--|:--|
| Web client | React 19, TypeScript 6, Vite 8, Tailwind CSS 4 |
| API | Python 3.11, Flask 3, Flask-SQLAlchemy, Alembic |
| Recommendation | scikit-learn TF-IDF, hybrid ranking, MMR diversification; optional Sentence-Transformers and catalog-grounded RAG |
| Persistence and hosting | SQLite for local development, PostgreSQL and Redis-compatible rate limiting on Render |

## Screenshots

These English-language captures show the product UI and key user flows. They were made against the local app with a disposable SQLite database and a synthetic `.test` account; they contain no production account data or API credentials. The product itself remains available in both English and Vietnamese.

| Discover | Search |
|:--:|:--:|
| ![English home page with Cinemate mascots and discovery shortcuts](docs/screenshots/01-home.jpg) | ![English catalog search results with save controls](docs/screenshots/02-search.jpg) |

| AI recommendations | Group movie night |
|:--:|:--:|
| ![Natural-language film recommendations in the English chat interface](docs/screenshots/03-ai-chat.jpg) | ![English Movie Night group taste form and shared picks](docs/screenshots/04-movie-night.jpg) |

| Model comparison | Personalization |
|:--:|:--:|
| ![Hybrid v3 and RAG results side by side with English labels](docs/screenshots/05-model-comparison.jpg) | ![Signed-in English profile with watchlist and rating progress](docs/screenshots/07-profile.jpg) |

| Saved films | Mobile layout |
|:--:|:--:|
| ![English watchlist with a saved film](docs/screenshots/06-watchlist.jpg) | ![English Cinemate home layout at a mobile viewport](docs/screenshots/08-mobile-home.jpg) |

## Recommendation design

```mermaid
flowchart LR
  Query[Search or natural-language request] --> Intent[Rule-based intent and catalog constraints]
  Intent --> Semantic[TF-IDF retrieval]
  Intent --> Signals[Genre, title, and user signals]
  Semantic --> Hybrid[Hybrid scoring and MMR diversification]
  Signals --> Hybrid
  Hybrid --> Results[Ranked films with score explanations]
  Account[Watchlist, ratings, and activity] --> Signals
  Query --> RAG[Optional catalog-grounded RAG]
  Semantic -. optional encoder .-> Encoder[Multilingual Sentence-BERT]
```

**Serving behavior:** checked-in TF-IDF artifacts are the offline fallback. A multilingual Sentence-Transformers encoder can be enabled with matching trained artifacts. TruncatedSVD is a synthetic genre-persona baseline; the optional NeuMF experiment also uses synthetic personas and is disabled by default. Neither should be described as collaborative filtering trained on the app’s user population. The app’s user-signal personalization uses saved ratings, watchlist titles, and browse events.

**Group ranking:** Movie Night blends the member rankings using 70% average fit and 30% weakest-member fit. The displayed percentages are relative ranking signals, not calibrated probabilities that someone will enjoy a film.

## Evaluation

The current query/catalog evaluation uses 18 validation queries for weight selection and a separate 20-query test set. On that curated test set, the checked-in TF-IDF run reports:

| Metric | Test result |
|:--|--:|
| Precision@5 | 0.8700 |
| Recall@5 | 0.3011 |
| NDCG@5 | 0.9000 |
| MAP@5 | 0.9000 |

These figures measure whether curated catalog and metadata queries return expected titles. They are **not** estimates of audience satisfaction, preference accuracy, or production performance. A separate MovieLens experiment is documented in [RESULTS.md](RESULTS.md); it does not validate the app’s smaller catalog. See [MODEL_CARD.md](MODEL_CARD.md) for model limitations and [the report](Report/Report.md) for the maintained methodology.

## Repository layout

```text
.
├── Movie_Recommend_System/
│   ├── backend/
│   │   ├── app/{config,data,middleware,ml,routes,security,services}/
│   │   ├── artifacts/v1/       # Versioned serving artifacts
│   │   ├── migrations/         # Alembic schema history
│   │   ├── scripts/            # Training, evaluation, and operations
│   │   └── tests/              # API, ML, platform, and security tests
│   ├── web/
│   │   ├── src/{components,lib,pages,styles}/
│   │   ├── e2e/                 # Playwright browser flows
│   │   └── scripts/             # Local screenshot capture
│   ├── data/                    # Evaluation cases and benchmark summaries
│   └── notebooks/               # Exploratory ML work
├── docs/
│   ├── screenshots/             # Current product screenshots
│   └── operations.md
├── Report/                      # Current report, PDF, source, and historical report
├── archive/legacy-frontend/     # Retired static frontend, retained for reference
├── deploy/                      # Render build scripts
├── Dockerfile
├── render.yaml
└── requirements*.txt
```

The active frontend and API are kept in separate `web/` and `backend/` modules. Route handlers, ML, data access, auth/security, and shared UI/API concerns are split by responsibility. The old static frontend is isolated under `archive/` and is not part of deployment.

## Run locally

**Requirements:** Python 3.11+, Node.js 22.12+, npm, and Git. Vite 8 also supports Node.js 20.19+.

```bash
# From the repository root
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
```

Run each section in a separate terminal, starting from the repository root.

**Terminal 1 — backend**

```bash
source .venv/bin/activate
cd Movie_Recommend_System/backend
cp .env.example .env  # local settings; never commit .env
python app.py         # http://127.0.0.1:5001
```

**Terminal 2 — frontend**

```bash
cd Movie_Recommend_System/web
npm ci
VITE_API_PROXY_TARGET=http://127.0.0.1:5001 npm run dev -- --host 127.0.0.1
```

The backend defaults to SQLite for development. Set `DATABASE_URL` if you want another local database. `TMDB_API_KEY` enables external movie metadata and provider lookups; `OPENAI_API_KEY` enables the optional structured query/RAG responses. Keep both only in the backend environment. The app remains usable without either key.

### Recreate the screenshots

Use a disposable local database and leave both services running while Playwright captures the pages. These commands need no TMDB or OpenAI key.

**Terminal 1 — API on port `5051`**

```bash
cd Movie_Recommend_System/backend
source ../../.venv/bin/activate
FLASK_ENV=testing \
SECRET_KEY=cinemate-local-showcase-secret-key-32-bytes \
DATABASE_URL=sqlite:////tmp/cinemate-showcase.sqlite \
CORS_ORIGINS=http://127.0.0.1:5188,http://localhost:5188 \
FRONTEND_URL=http://127.0.0.1:5188 \
PORT=5051 \
python app.py
```

**Terminal 2 — Vite on port `5188`**

```bash
cd Movie_Recommend_System/web
VITE_API_PROXY_TARGET=http://127.0.0.1:5051 npm run dev -- --host 127.0.0.1 --port 5188 --strictPort
```

**Terminal 3 — capture**

```bash
cd Movie_Recommend_System/web
npm run capture:screenshots
```

The capture script only accepts `localhost` or `127.0.0.1`; it creates a random local `.test` account and writes English-language screenshots to `docs/screenshots/`. After capture, press `Ctrl+C` in Terminals 1 and 2, then remove the disposable database if you no longer need it:

```bash
rm -f /tmp/cinemate-showcase.sqlite
```

## Quality checks

Run these commands from the repository root after installing the development dependencies and running `npm ci`.

```bash
source .venv/bin/activate
set -e

(
  cd Movie_Recommend_System/backend
  ruff check app tests scripts --config ../../pyproject.toml
  pytest -q --cov=app --cov-fail-under=45
)

(
  cd Movie_Recommend_System/web
  npm run lint
  npm run test
  npm run build
  npm run test:e2e:install
  npm run test:e2e
)
```

Playwright starts isolated local API and frontend servers for end-to-end flows. The test suite includes the Movie Night route and group-pick flow so Vite proxy changes cannot silently capture that frontend route.

## Deploy

- **Render:** `render.yaml` defines the unified React + Flask service, PostgreSQL, and a Redis-compatible rate-limit store. The production command calls the Flask app factory through Gunicorn.
- **GitHub Pages:** static frontend mirror; API requests use the Render service.
- Check [DEPLOY.md](DEPLOY.md), [docs/operations.md](docs/operations.md), and the current database plan/backups before relying on hosted data.

Readiness probe: `GET /api/health/ready`.

## Security

- Never commit `.env`, database files, API keys, or private keys. `.gitignore` covers environment variants and local database formats.
- Browser code must call the backend proxy; TMDB and OpenAI keys belong only in server-side environment variables.
- Authentication uses HttpOnly same-origin cookies, origin checks for cookie-authenticated writes, hashed API keys, and rate limits. See [SECURITY.md](SECURITY.md) for details.
- **Credential rotation required:** an older Git commit contains a TMDB credential in the retired frontend. It has been removed from the current source, but the Git history still contains the old value. Revoke it in the TMDB account and issue a replacement before enabling TMDB in production; deleting it from the latest version does not invalidate it.

## Project documents

| Document | Purpose |
|:--|:--|
| [MODEL_CARD.md](MODEL_CARD.md) | Model design, intended use, evaluation, and limitations |
| [RESULTS.md](RESULTS.md) | Reproducible evaluation protocols and results |
| [Report/Cinemate_ML_Project_Report.pdf](Report/Cinemate_ML_Project_Report.pdf) | Maintained project report |
| [Report/Report.md](Report/Report.md) | Report source and methodology notes |
| [Report/Legacy_Project_Report_April_2025.pdf](Report/Legacy_Project_Report_April_2025.pdf) | Historical report; not the current model evaluation |
| [DEPLOY.md](DEPLOY.md) | Hosting and release steps |
| [SECURITY.md](SECURITY.md) | Security controls and production checklist |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Development workflow |
| [Movie_Recommend_System/data/README.md](Movie_Recommend_System/data/README.md) | Dataset notes, provenance, and benchmark scope |

## License

MIT. See [LICENSE](LICENSE).

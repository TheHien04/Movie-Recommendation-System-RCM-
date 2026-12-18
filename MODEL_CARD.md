# Cinemate Model Card — Hybrid Movie Recommender

## Intended use

Rank titles from a fixed catalog of about 500 movies for natural-language discovery queries. The system is a course prototype and product demo. It is not validated for high-stakes decisions or large-scale personalization.

## Data

- One static movie row per catalog entry with title, genres, cast, director, IMDb rating, and overview.
- Content text combines those metadata fields for semantic retrieval.
- There is no app-generated offline user-item interaction history. MovieLens is an external evaluation source and its raw files are not stored in the repository.
- SVD training examples are generated from synthetic genre personas and global IMDb ratings. They must not be interpreted as evidence of collaborative behavior among real users.
- NeuMF uses synthetic genre/director labels and is disabled by default. Set `TRAIN_SYNTHETIC_NCF=true` only to reproduce that exploratory experiment; installing PyTorch alone does not change the serving artifact.
- User watchlists, ratings, and browse events can affect request-time seeds and genre weights, but they do not train the offline models.
- The serving code supports real saved-rating neighborhoods with positive Pearson similarity, overlap shrinkage, and a 50-neighbor cap. The current validation-selected config uses the most-rated account-rating prior (user-CF blend weight 0) because pure user-CF underperformed on the exact-title/year MovieLens overlap. Re-enable CF only after a fresh validation supports it.

## Components

| Component | Method | Role and limitation |
|---|---|---|
| Semantic retrieval | Optional `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`; TF-IDF fallback | The multilingual encoder can represent Vietnamese and English queries; the checked-in serving artifact currently uses TF-IDF, and no task-specific fine-tuning has been done |
| Similar-title retrieval | TF-IDF item-to-item cosine with a catalog genre anchor | Handles explicit “movies like X” requests; quality is limited by metadata coverage and the English catalog |
| Genre-persona factors | TruncatedSVD over genre × movie IMDb scores | Synthetic metadata baseline; not real collaborative filtering |
| Neural persona model | NeuMF-style PyTorch model over synthetic personas | Experimental and disabled by default; returns no score when a query has no explicit persona match |
| User-rating CF | Positive Pearson user neighborhoods with overlap shrinkage and a 50-neighbor cap; optional item-CF benchmark | Current serving config falls back to a most-rated account-rating prior after MovieLens validation found no CF uplift on the 68-title overlap |
| Rules | Genre, cast, director extraction and catalog matching | English and Vietnamese genre aliases are supported; cast and director extraction remains rule-based and limited |
| Fusion | Fixed fallback weights; sampled grid search on validation queries | Validation set is separate from the test benchmark |
| Diversity | MMR over semantic title vectors | Trades some relevance for list diversity |
| No-match handling | Empty result for unrecognized queries; IMDb-rated catalog fallback for broad discovery prompts | Does not fill constrained or unknown requests with unrelated popular titles |
| Query understanding | Optional OpenAI Responses API with strict JSON Schema; deterministic rules when no API key or a request fails | Extracts only actors, genres, and directors; model is configurable with `OPENAI_MODEL` (default `gpt-6-luna`) |
| RAG response | Retrieval plus optional OpenAI Responses API | Natural-language answer generation is optional and network-dependent; `store=false` is sent for these requests |

## Training and evaluation

Run `python scripts/train_models.py` from `Movie_Recommend_System/backend`. The pipeline validates the catalog, exports TF-IDF and optional transformer artifacts, builds the SVD metadata baseline, keeps NeuMF disabled unless explicitly opted in, tunes fusion weights using the 18-query `validation_cases.json`, and reports query/catalog metrics on the separate `test_cases.json` benchmark. The checked-in query run reports validation NDCG@5 0.7174 and test Precision@5 0.8700, Recall@5 0.3011, NDCG@5 0.9000, and MAP@5 0.9000. It used TF-IDF; NeuMF was disabled by default. These curated query metrics do not measure user preference. The locally run MovieLens experiment selected a 0.0 user-CF weight; the serving artifact therefore uses its most-rated prior. The raw dataset is not included in the repository.

Ranking metrics are Precision@5, Recall@5, NDCG@5, and MAP@5 with normalized Unicode title matching. Offline evaluation uses the same deterministic rule extraction and local catalog filters as constrained recommendations. The test cases are small and do not contain production user judgments. Any score must be reported with this limitation.

Run `python scripts/evaluate_movielens.py --data-dir ../data/external/ml-100k` from the backend to evaluate the 68 exact local-catalog matches. Add `--catalog-scope movielens` for a dataset-native reference over all 1,682 MovieLens movies. Nested validation selected a 0.25 user-CF blend with a positive-rating-count prior; the outer test NDCG@5 was 0.1082 (95% CI 0.0953–0.1209), versus 0.1020 (0.0903–0.1138) for most-liked. This modest reference uplift does not change the serving configuration, which remains at a rating-count prior with user-CF weight 0 for the local catalog.

## Fairness, provenance, and known limits

- IMDb rating is a catalog-wide quality signal and is not a user preference label.
- On the MovieLens 100K exact title/year overlap, pure user-CF NDCG@5 was 0.0823 (95% bootstrap interval 0.0704–0.0950), compared with 0.2772 (0.2537–0.3008) for most-rated. The app disables the user-neighborhood contribution under the current config.
- The serving account-rating prior uses total rating counts. The reference benchmark separately tests positive-rating counts; neither is a popularity-bias correction, and no exposure or position bias evaluation has been run.
- The source CSV is preserved. Movie detail responses treat IMDb values outside `(0, 10]` and Rotten Tomatoes values outside `(0, 100]` as unavailable. Treating zero as missing is a display-only assumption based on the high zero frequency; verify it against source records before changing the CSV.
- The current 500-row catalog has 499 distinct title strings and no fully identical rows. One title is repeated with different row content; without a verified external movie ID, the loader keeps both rather than silently choosing or merging one.
- The catalog has language, geography, recency, and genre coverage biases.
- The archived April 2025 report describes TMDB metadata plus IMDb/Rotten Tomatoes rating supplements joined by fuzzy title matching. The current CSV lacks row-level source IDs, match confidence, snapshots, and permission records, so this historical account does not establish present catalog provenance or redistribution rights.
- The serving runtime can use TF-IDF when Sentence-Transformers artifacts are unavailable. NeuMF stays disabled unless the synthetic-persona experiment is explicitly requested.

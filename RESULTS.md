# Cinemate — Evaluation Protocol and Results

## Evaluation design

The evaluation has two query sets with separate roles:

- `Movie_Recommend_System/data/validation_cases.json` contains 18 queries used only to select hybrid weights: 12 metadata queries and six manually curated semantic queries.
- `Movie_Recommend_System/data/test_cases.json` contains 20 curated queries used for query/catalog constraint metrics and CI metric-contract checks.

All expected titles are present in the 500-title catalog. Ranking metrics compare normalized Unicode title strings, so capitalization and punctuation differences do not count as misses. Precision@5 always uses five as its denominator. NDCG@5 and MAP@5 use binary relevance.

The validation set contains 12 catalog metadata queries and six manually curated semantic queries. The test set uses catalog metadata matches for structured genre, cast, and director requests; its psychological and classic labels are manually curated. Offline scoring runs the deterministic rule extraction and local catalog filtering path. Neither set represents observed user judgments or production interaction logs.

## Current results

The former `~0.11` NDCG@5 result is stale: it used the same cases for tuning and evaluation, included titles outside the catalog, and used the prior metric implementation. The current artifact manifest was regenerated on 2026-12-16 UTC with TF-IDF enabled, Sentence-Transformers disabled, and PyTorch unavailable. The SVD metadata baseline was rebuilt; the optional NeuMF artifact was not trained.

| Split and purpose | Queries | Precision@5 | Recall@5 | NDCG@5 | MAP@5 |
|---|---:|---:|---:|---:|---:|
| Validation, weight selection | 18 | — | — | 0.7174 | — |
| Test, query/catalog diagnostics | 20 | 0.8700 | 0.3011 | 0.9000 | 0.9000 |

These numbers are reproduced in `Movie_Recommend_System/backend/artifacts/v1/manifest.json`. They measure how well a curated catalog-filtering path returns manually or metadata-derived expected titles. The 20-query test set is small, and its result is not a user-preference score, a satisfaction estimate, or evidence of production performance.

To reproduce the current artifact configuration:

```bash
cd Movie_Recommend_System/backend
TRAIN_SENTENCE_TRANSFORMERS=false python scripts/train_models.py
```

To reproduce the optional synthetic-persona NeuMF experiment, install PyTorch and run `TRAIN_SYNTHETIC_NCF=true TRAIN_SENTENCE_TRANSFORMERS=false python scripts/train_models.py`. Its training labels are generated from metadata and global ratings, so that component does not represent real user behavior and remains disabled by default.

The live endpoint recalculates query/catalog metrics from the currently loaded model:

```bash
curl http://127.0.0.1:5001/api/ml/evaluate
```

To reproduce the held-out rating experiment, follow `Movie_Recommend_System/data/README.md`, then run `python scripts/evaluate_movielens.py --data-dir ../data/external/ml-100k` from `Movie_Recommend_System/backend`. This uses nested temporal validation to choose between rating-count and positive-rating-count priors plus user-CF/item-CF blends, then reports the untouched outer test split with paired user-bootstrap intervals. Add `--catalog-scope movielens` for a separate dataset-native reference benchmark over all 1,682 MovieLens movies.

## Real rating benchmark

The deployment-scope MovieLens run used exact title/year matches to the local catalog. Only **68 movies** matched (13.63% of 499 unique catalog title keys), covering 12,608 of the 100,000 ratings. The outer chronological test evaluated 533 users; nested validation selected the rating-count prior with CF weight 0.0. The checked-in serving config therefore disables the user-neighborhood contribution for this limited catalog slice.

| Model | NDCG@5 (95% user-bootstrap CI) | Recall@5 | Precision@5 | MAP@5 |
|---|---:|---:|---:|---:|
| Most-rated | 0.2772 (0.2537–0.3008) | 0.2779 | 0.2098 | 0.1938 |
| Most-liked (rating >= 4) | 0.2651 (0.2423–0.2874) | 0.2674 | 0.2008 | 0.1833 |
| Bayesian mean | 0.1214 (0.1053–0.1379) | 0.1247 | 0.1006 | 0.0734 |
| User-CF | 0.0823 (0.0704–0.0950) | 0.0932 | 0.0780 | 0.0442 |
| Item-CF | 0.1141 (0.0997–0.1293) | 0.1149 | 0.0957 | 0.0677 |
| Validation-selected serving blend | 0.2772 (0.2528–0.3002) | 0.2779 | 0.2098 | 0.1938 |

The selected blend equals the most-rated baseline because validation chose user-CF weight 0.0 and the rating-count prior. Pure user-CF was 0.1949 NDCG@5 below most-rated on a paired user-bootstrap comparison (95% CI −0.2195 to −0.1714). The overlap is narrow, so this result is evidence about the app catalog slice, not a statement about a larger rating table.

## Full-catalog reference benchmark

The same temporal protocol was also evaluated using all **1,682 MovieLens movies**, all **100,000 ratings**, and **943 users**. This is a dataset-native reference for the scoring methods; it does not validate the app's 500-title catalog. Validation selected a 0.25 user-CF blend with a positive-rating-count prior (ratings >= 4). On the untouched outer test, this blend reached NDCG@5 **0.1082** (95% CI 0.0953–0.1209), versus **0.1020** (0.0903–0.1138) for most-liked and **0.0908** (0.0800–0.1021) for most-rated. The paired gain over most-liked was 0.0062 (95% CI 0.0026–0.0097) across 943 users. Pure user-CF and item-CF remained weak at 0.0039 and 0.0009 NDCG@5. The current serving artifact remains tuned to the smaller local-catalog overlap, where CF did not help. Aggregate JSON outputs with protocol, checksums, and intervals are checked in under `Movie_Recommend_System/data/benchmarks/`; raw ratings and per-user records are not included.

## Metrics

The query benchmark reports Precision@5, Recall@5, NDCG@5, and MAP@5. These are diagnostics for this curated query/catalog constraint task; they are not evidence of user preference or a broad quality gate. The MovieLens benchmark separately evaluates user-CF, item-CF, rating-count and positive-rating-count priors on held-out ratings; its raw source files are excluded from the repository.

## Personalization

Authenticated users contribute watchlist, rating, and browse-event seeds and genre weights at request time. The code supports a positive-Pearson user-rating neighborhood with overlap shrinkage and a 50-neighbor cap, but MovieLens validation selected a zero CF blend on this catalog slice. The current serving artifact therefore uses a most-rated account-rating prior; CF can be re-enabled only after validation on a better-overlap dataset. These live ratings do not train the offline SVD or NeuMF persona models.

## Limitations

- The catalog has about 500 titles and the MovieLens benchmark is historical; neither supports conclusions about current, large-scale audiences.
- SVD and NeuMF use synthetic genre/director personas built from metadata and global IMDb ratings; they are exploratory models, not real collaborative filtering.
- Relevance labels are metadata-derived or manually curated and do not replace user studies or logged interaction evaluation.
- The model does not implement a separately measured popularity-debiasing signal.
- RAG answer quality depends on OpenAI availability; semantic retrieval falls back to TF-IDF when the transformer encoder is unavailable.

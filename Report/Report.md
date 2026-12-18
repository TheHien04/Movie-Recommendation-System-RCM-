# Cinemate: Movie Recommendation System

## Current project report

This report describes the implementation in the current repository. `Report.pdf` in this folder is the original April 2025 report and is kept as an archive; its metrics and architecture are not results for the current hybrid recommender. The current PDF is generated at `output/pdf/Cinemate_ML_Project_Report.pdf` from this Markdown source.

## Problem and scope

Cinemate ranks movies from a fixed catalog of approximately 500 titles in response to natural-language requests. Queries can express a theme or mood and can include catalog attributes such as genre, cast, or director. The system is a course prototype and product demo, not a large-scale recommender trained on a population of user histories.

## Data

The catalog contains movie metadata including title, genre, cast, director, overview, year, and IMDb rating. The repository does not contain an app-generated offline user-item interaction matrix. IMDb rating is a catalog-level quality signal and must not be treated as an individual user's preference.

The archived April 2025 report describes TMDB API metadata supplemented by IMDb and Rotten Tomatoes ratings gathered from ranked pages and joined by fuzzy title matching. It also describes disabling robots.txt checks and rotating user agents; those historical notes are not current acquisition guidance. The current CSV lacks stable source IDs, row-level match confidence, source snapshots, retrieval dates, and permission records. The archived report says TMDB educational permission was requested, but no record is present in the repository. This does not verify provenance or reuse rights for the current 500-row file; confirm them before redistribution.

A bounded audit scanned the full 500-row catalog snapshot. It found 84 blank certificate values, three blank cast values, one repeated title key, 287 zero IMDb values, and 345 zero Rotten Tomatoes values. The zero ratings are treated as possible unavailable-value codes pending source confirmation. These counts do not establish the catalog's provenance or correctness; a field dictionary and audit summary are maintained in `Movie_Recommend_System/data/README.md`.

## System and ranking model

The React client sends requests to a Flask API. The recommender combines:

1. Semantic content retrieval over title, genre, cast, director, and overview. Sentence-BERT embeddings are used when the runtime encoder is available; TF-IDF artifacts provide an offline fallback.
2. TruncatedSVD over a genre-persona by movie matrix weighted by global IMDb rating. This is a synthetic metadata baseline, not collaborative filtering from real users.
3. An optional NeuMF-style network trained with BCE loss on synthetic genre/director personas. Queries without an explicit persona match receive no neural scores.
4. A request-time rating-count prior from saved account ratings, plus rule scores and seeds from a signed-in user's watchlist, ratings, and browse events. The user-rating Pearson neighborhood is implemented, but it is disabled in the current serving config because MovieLens validation selected CF weight 0.0 on the limited exact catalog overlap.
5. A fixed weighted fusion followed by MMR diversification using semantic movie vectors.

RAG retrieves candidates through the semantic component and can optionally generate a short answer with GPT-4o-mini. The generator is not required for ordinary hybrid recommendations.

## Training and evaluation protocol

Run from `Movie_Recommend_System/backend`:

```bash
python scripts/train_models.py
```

Training validates the catalog, exports TF-IDF and optional transformer artifacts, rebuilds the SVD metadata baseline, keeps NeuMF disabled unless explicitly enabled with `TRAIN_SYNTHETIC_NCF=true`, samples fusion weights using the 18 queries in `validation_cases.json`, and calculates ranking metrics on the separate 20-query `test_cases.json` benchmark. NeuMF uses synthetic labels and is kept out of the default serving path.

The benchmark reports Precision@5, Recall@5, NDCG@5, and MAP@5 with Unicode-normalized title matching. The validation set has 12 catalog metadata queries and six manually curated semantic queries. Structured test queries use exact metadata filters; psychological and classic test labels are manually curated. Neither set contains user judgments, and 20 test queries are too few to estimate performance for a broad audience. The offline benchmark does not measure the live user-rating neighborhood because it does not include database accounts.

The query benchmark measures query/catalog constraint matching and is not evidence of user preference. A separate MovieLens 100K warm-start evaluation used a per-user chronological holdout, nested temporal validation, a 4-star relevance threshold, rating-count and positive-rating-count priors, user/item CF, and user-level bootstrap intervals. On the exact local-catalog overlap (68 movies; 12,608 ratings), validation selected the rating-count prior with CF weight 0.0; test NDCG@5 was 0.2772 (95% CI 0.2537–0.3008), versus 0.0823 (0.0704–0.0950) for pure user-CF and 0.1141 (0.0997–0.1293) for item-CF. On a separate dataset-native evaluation of all 1,682 MovieLens movies and 100,000 ratings from 943 users, validation selected a 0.25 user-CF blend with a positive-rating-count prior. Test NDCG@5 was 0.1082 (0.0953–0.1209), a paired gain of 0.0062 (0.0026–0.0097) over most-liked across 943 users. Aggregate outputs are stored in `Movie_Recommend_System/data/benchmarks/`; raw MovieLens data is excluded. This reference does not validate the app's much smaller catalog, so the serving config remains tuned to the exact local overlap. The experiment is historical and does not establish current-audience performance. Source terms and reproduction details are in `Movie_Recommend_System/data/README.md`.

## Results status

The previously recorded NDCG@5 of approximately 0.11 is stale. It was measured before invalid catalog labels were removed, before title normalization and the precision denominator were corrected, and while the same query set was used for tuning and evaluation. The current TF-IDF run yielded validation NDCG@5 0.7174 (18 queries); on the separate 20-query test set it yielded Precision@5 0.8700, Recall@5 0.3011, NDCG@5 0.9000, and MAP@5 0.9000. These are query/catalog constraint diagnostics from a small curated set, not user-preference or production-quality estimates. The real-rating experiment also showed that pure user-CF underperformed most-rated on the 68-title exact-match overlap; the current artifact disables its weight. Run details and artifact hashes are recorded in `Movie_Recommend_System/backend/artifacts/v1/manifest.json`.

## Limitations and next steps

- Replace synthetic persona SVD/NeuMF with models trained from real user-item interactions, and evaluate them on a larger, current dataset with a temporal holdout.
- Compare a popularity baseline, TF-IDF, semantic retrieval, SVD, NeuMF, and the hybrid through ablation on the same held-out split.
- Add more catalog-valid, human-reviewed test queries and user relevance feedback.
- Record dataset provenance, license, and extraction date.
- Keep production requirements and model artifacts aligned; verify app startup and a recommendation request in the production dependency set.

## Team and product

The web application includes search, chat, genre and mood discovery, watchlists, ratings, personalization, and model comparison pages. Those product features demonstrate integration; they do not by themselves establish recommendation quality.

## References

- Harper, F. M., & Konstan, J. A. (2015). The MovieLens Datasets: History and Context. *ACM Transactions on Interactive Intelligent Systems, 5*(4), Article 19. https://doi.org/10.1145/2827872
- Kassis, T., Agarwal, V., He, Y., Patel, D., & Brueckner, A. M. (2026). *Scientific Agent Skills: A Library of Procedural Knowledge for Research Agents*. arXiv:2609.00065. https://doi.org/10.48550/arXiv.2609.00065. Cited as data-audit workflow guidance, not as evidence for recommender performance.

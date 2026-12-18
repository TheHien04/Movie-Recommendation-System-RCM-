# Dataset provenance and evaluation data

## Application catalog (`backend/data/movie.csv`)

The catalog has 500 movie rows and 12 columns. One row represents one catalog entry; it is not a user interaction. The archived April 2025 report describes TMDB API metadata supplemented with IMDb and Rotten Tomatoes ratings gathered from ranked web pages and merged by fuzzy title matching. It also states that educational permission was requested from TMDB, but no permission record is checked in. This is historical documentation, not verified row-level lineage for the current CSV: the file has no stable source IDs, row-level match confidence, source snapshots, retrieval dates, or field-level reuse records. The archived report also describes disabling robots.txt checks and rotating user agents; that is not an approved current collection workflow and must not be used as guidance for new data acquisition. Confirm source and reuse rights before redistributing the catalog or presenting it as production data.

The live app's TMDB API integration is attributed in the footer Credits section with the TMDB logo and required non-endorsement notice. Current TMDB developer API terms distinguish non-commercial use from projects whose primary purpose is revenue; verify the applicable license before any commercial use. See the [TMDB API FAQ](https://developer.themoviedb.org/docs/faq).

### Data dictionary

| Field | Meaning | Notes |
|---|---|---|
| `Poster_Link` | Poster image reference | Source and reuse terms are not recorded here. |
| `Title` | Display title | One repeated title key was found; title alone is not always a unique movie identifier. |
| `Certificate` | Content certificate/classification | 84 rows are blank in the current snapshot. The source and jurisdiction are unknown. |
| `Overview` | Short plot description | Provenance and reuse terms are unknown. |
| `Runtime (min)` | Runtime in minutes | Numeric field; units are in the column name. |
| `Genre` | Genre labels | Multiple labels are comma-separated. |
| `Actors` | Cast names | Three rows are blank in the current snapshot. |
| `Director` | Director names | Multiple names may be comma-separated. |
| `Year` | Release year | Integer-like year. |
| `imdbRating` | IMDb rating field | Values use a 0–10-looking scale. 287 zero values likely mean unavailable; confirm with the source before treating zero as a rating. |
| `rottenRating` | Rotten Tomatoes rating field | Values use a 0–100-looking scale. 345 zero values likely mean unavailable; confirm with the source. |
| `tmdbRating` | TMDB rating field | Values use a 0–10-looking scale. Source extraction and date are not recorded. |

The bounded CSV audit scanned all 500 rows on 2026-12-17. It found no blank values outside `Certificate` and `Actors`, and one repeated title key. Zero-coded ratings are not blank cells; analytics must treat them as possible missing-value codes rather than verified zero scores. The audit is descriptive and does not establish provenance, correctness, or license.

## Real user-rating benchmark: MovieLens 100K

The MovieLens 100K benchmark was run locally: 100,000 ratings from 943 users on 1,682 movies, collected from September 1997 through April 1998. The deployment-scope run uses exact title/year matching and retained 68 movies (13.63% of the local catalog's 499 unique title keys) and 12,608 ratings. Its outer per-user chronological 80/20 split evaluated 533 users. An inner chronological split of outer training histories selected between rating-count and positive-rating-count priors and user/item-CF blends. Ratings of at least 4 stars were relevant. This is warm-start and historical; the narrow overlap limits conclusions about the app catalog.

For the deployment-scope run, validation selected the rating-count prior with user-CF weight 0.0. On the untouched test split, pure user-CF achieved NDCG@5 0.0823 (95% user-bootstrap interval 0.0704–0.0950), below most-rated at 0.2772 (0.2537–0.3008); item-CF achieved 0.1141 (0.0997–0.1293). The checked-in `artifacts/v1/user_cf_config.json` keeps user-neighborhood CF disabled for this narrow overlap.

A separate dataset-native run (`--catalog-scope movielens`) evaluates all 1,682 MovieLens movie IDs rather than mapping into the app catalog. Nested validation selected a 0.25 user-CF blend with the count of ratings >=4 as the popularity prior. On the untouched test, this blend scored NDCG@5 0.1082 (95% interval 0.0953–0.1209), above the most-liked baseline at 0.1020 (0.0903–0.1138). The paired user-bootstrap improvement was 0.0062 (0.0026–0.0097) over 943 users. This reference does not justify changing the app's serving config because the app catalog contains only 68 exact matches. Both results are historical and do not claim current-audience quality.

The checked-in aggregate outputs are `benchmarks/movielens_100k_local_catalog.json` and `benchmarks/movielens_100k_full_catalog.json`. They contain protocol details, dataset checksums, aggregate metrics, and user-bootstrap intervals; they do not contain user IDs, per-user rows, or raw ratings.

Download and read the usage terms from the [official GroupLens MovieLens 100K page](https://grouplens.org/datasets/movielens/100k/) and its [README/license](https://files.grouplens.org/datasets/movielens/ml-100k-README.txt). Extract the archive locally so `u.data` and `u.item` are in `Movie_Recommend_System/data/external/ml-100k/`. The terms require acknowledging the dataset, prohibit implying GroupLens endorsement, prohibit redistribution without permission, and restrict commercial use without permission. The archive is intentionally excluded from Git.

Run the evaluation from the backend directory:

```bash
python scripts/evaluate_movielens.py --data-dir ../data/external/ml-100k
```

Use `--catalog-scope movielens --output ../reports/movielens_100k_full_catalog.json` to run the dataset-native reference protocol over all MovieLens items.

The script writes an aggregate JSON report under `Movie_Recommend_System/reports/`; it does not emit user IDs or per-user records. It does not tune on the held-out ratings. The query benchmark in `test_cases.json` remains a separate test of catalog/constraint matching and must not be presented as evidence of user preference.

The CI training job sets `TRAIN_SENTENCE_TRANSFORMERS=false` so a Hugging Face download or remote model change cannot make the build depend on network availability. A local training run defaults to `auto`; set the same variable to `false` for a deterministic TF-IDF-only artifact build, or `true` to request the MiniLM encoder explicitly.

### Dataset citation

Harper, F. M., & Konstan, J. A. (2015). The MovieLens Datasets: History and Context. *ACM Transactions on Interactive Intelligent Systems, 5*(4), Article 19. [https://doi.org/10.1145/2827872](https://doi.org/10.1145/2827872)

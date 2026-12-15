# Reproducing the 2026 Early Access study

Run from the repository root after a frozen-lockfile install. No live database is needed for a replay or website build.

```sh
pnpm exec tsx scripts/build-research.ts --replay
git diff --exit-code -- public/research/2026
pnpm test
pnpm build
```

The page uses only `report.json`. The downloadable `sample.json` contains the frozen input rows and UTC capture time. The UTF-8 CSV contains one row per Steam AppID, with pipe-separated genres, nullable USD cents, review totals and UTC dates. Use AppID to join other public game metadata. Exported fields come from games, news_items and builds only.

## Capturing a new edition

For a pre-publication refresh with DATABASE_URL configured, use `pnpm exec tsx scripts/build-research.ts`. Alternatively run the query on the database host and pipe the single JSON result into the builder. This keeps database credentials and ports on the server.

```sh
set -o pipefail
psql -XqAt -v ON_ERROR_STOP=1 -f scripts/research.sql | pnpm exec tsx scripts/build-research.ts --stdin
```

Both commands replace the three local files. Review the diff and rerun the replay checks before publication. Preserve published years when adding a new edition. Create a separate directory and report route, update the index and sitemap, and adjust the year guard in the export script.

## Reading the data

- The current gap rate excludes titles that have exited EA or have no dated signal since entry. The numerator counts gaps strictly over 180 UTC calendar days. Free games use zero cents. Missing or non-USD prices are unknown. Genre groups overlap.
- Year 1–3 columns classify each reached anniversary using only dated signals from entry through that day. An exit on or before the anniversary takes precedence. An empty classification means the milestone was unreached or the dates were unusable. Unknown means no signal was available. A February 29 anniversary falls on February 28 in a non-leap year.
- Curves restrict each entry year to games old enough for all three anniversaries, including those already released. They show the fraction without a recorded exit at entry and years 1–3. The tracker preferentially adds current EA titles and can miss older records. Do not extrapolate these figures to all Steam games.
- Exit durations require a positive interval and a recorded exit by capture. Percentiles linearly interpolate at zero-based position (n − 1) × p. The 2026 sample excludes one same-day entry and exit from duration and anniversary calculations.

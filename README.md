# ShipLog 2026 — Year in Review Almanac

> **Midnight Editorial Risograph & Foil-Stamped 2026 Year in Review Almanac**, powered natively by **Netlify Database** (managed PostgreSQL + automatic SQL migrations via `@netlify/database`).
> Built for **Netlify Unwrapped 2026 — Week 2 (`Year in review`)**.

![ShipLog 2026 Desktop Almanac](qa-screenshots/01_desktop_almanac_1440x900.png)

## Why Netlify Database Is Core to ShipLog 2026

ShipLog 2026 turns ephemeral year-end recaps into **permanent, shareable, SQL-backed capsules** stored directly in **Netlify Database** (zero external DB credentials, zero ORM bloat, zero client framework overhead):

1. **Automatic Idempotent Migrations (`netlify/database/migrations/0001_init.sql`):**
   - Defines `shiplogs` (JSONB milestones & quarterly arcs + atomic reaction counters), `reactions` (append-only community foil-stamp ledger with FK `ON DELETE CASCADE` and `CHECK` constraints), covering composite indexes, and idempotent inaugural seed capsules (`ON CONFLICT (slug) DO NOTHING`).
   - Automatically applied by Netlify Database on every production deploy and isolated preview database branch.
2. **100% Parameterized Queries via Official `@netlify/database` (`shared/db.mjs`):**
   - Uses `import { getDatabase } from '@netlify/database'` and Waddler tagged template literals (`db.sql\`...\``) for every `SELECT`, `INSERT ... RETURNING`, `UPDATE ... RETURNING`, and aggregate `COUNT(*)` / `SUM(...)` query — zero SQL string concatenation.
3. **Permanent Shareable URLs (`/?slug=<slug>`) & Community Almanac:**
   - Every published capsule receives a unique permanent slug persisted in Postgres, live server-side filtering by **2026 Craft Archetype** (`WHERE archetype = $1`), and live SQL sorting (`ORDER BY total_reactions DESC` / `ORDER BY created_at DESC`).
4. **Atomic SQL-Persisted Foil Stamp Reactions (`POST /api/shiplogs/:slug/react`):**
   - Four tactile community stamps (`🚀 Shipped It`, `🔥 Pure Grit`, `✨ Clean Craft`, `🏆 Legend`) execute atomic Postgres `UPDATE ... RETURNING` + append-only `INSERT INTO reactions` with hashed IP fingerprints and per-IP `429` rate limiting.
5. **Live `NETLIFY DATABASE · SQL INSPECTOR` Drawer (`GET /api/db-status`):**
   - Inspect live database mode (`NETLIFY DATABASE · LIVE POSTGRES` vs `LOCAL SQL ADAPTER · DEV/QA`), driver, migration `0001_init.sql` schema, live table row counts (`shiplogs`, `reactions`), query latency `ms`, and a read-only parameterized SQL query log directly inside the app.

## Core Product Highlights

- **1-Click GitHub Public Auto-Hydration OR Custom Studio:** Enter any public GitHub username to fetch live repos, star totals, primary languages, and 2026 push activity via the public GitHub REST API (zero token needed), auto-classify your 2026 Craft Archetype, or compose custom Q1–Q4 milestones with a live foil card preview.
- **Interactive 4-Chapter "2026 Unwrapped Story":** Chapter I (Archetype Foil Seal), Chapter II (Q1→Q4 Constellation Arc SVG & Milestone Timeline), Chapter III (Hard-Won 2026 Lesson), and Chapter IV (Foil Press & Yearbook Export).
- **Pure HTML5 Canvas 2D `1200×630` Yearbook Poster PNG + 1-Click Markdown Recap:** Export a museum-grade foil-stamped `1200×630` PNG directly in the browser with zero server rendering cost.

### Verified UI & Export Gallery

| Interactive 4-Chapter Story & Live Foil Reactions | Live `Netlify Database · SQL Inspector` Drawer |
|---|---|
| ![4-Chapter Story View](qa-screenshots/02_desktop_story_reactions_1440x900.png) | ![SQL Inspector Drawer](qa-screenshots/05_desktop_sql_inspector_1440x900.png) |

**Exported `1200×630` Foil-Stamped Yearbook Poster PNG (HTML5 Canvas 2D):**

![Exported 1200x630 Yearbook Poster](qa-screenshots/06_exported_yearbook_poster_1200x630.png)

## Architecture

```text
netlify-shiplog-2026/
├── netlify.toml                              # Build, Functions v2 (esbuild), strict CSP & security headers
├── netlify/
│   ├── database/migrations/0001_init.sql     # Auto-applied idempotent Postgres schema + indexes + seeds
│   └── functions/
│       ├── shiplogs.mjs                      # GET/POST /api/shiplogs, GET /:slug, POST /:slug/react
│       └── db-status.mjs                     # GET /api/db-status (live PG telemetry & query log)
├── shared/
│   ├── db.mjs                                # Official @netlify/database getDatabase() + db.sql repository
│   ├── store.mjs                             # Seamless local SQL-parity adapter when NETLIFY_DB_URL is unset
│   ├── domain.mjs                            # Validation, XSS sanitization, slugify, GitHub parser, archetypes
│   ├── rate_limit.mjs                        # Per-IP sliding-window rate limiter (HTTP 429 + Retry-After)
│   └── http.mjs                              # Shared Response helpers & security headers
├── src/                                      # Pure vanilla ES modules (zero frontend framework dependencies)
│   ├── index.html, styles.css, app.js, poster.js, favicon.svg
├── scripts/
│   ├── build.mjs                             # Static build -> dist/
│   ├── dev_server.mjs                        # Zero-dep local HTTP server invoking real Netlify Functions v2
│   └── visual_qa.mjs                         # Headless Chrome CDP QA (1440x900 & 390x844, 0 errors, 0px overflow)
└── tests/run_tests.mjs                       # 20 automated assertions (100% PASS)
```

## Quick Start (Local Development & Verification)

```bash
npm install
npm test          # Runs 20/20 unit, SQL migration, mocked @netlify/database, rate-limit, and HTTP tests
npm run dev       # Starts local dev server at http://127.0.0.1:4173 (local SQL-parity adapter when NETLIFY_DB_URL is unset)
npm run qa        # Runs live Headless Chrome QA across Desktop (1440x900) & Mobile (390x844)
```

## Deploying to Netlify with Netlify Database

```bash
netlify init
netlify deploy --prod
```

Because `@netlify/database` is installed in `package.json`, Netlify automatically provisions the managed Postgres instance, injects `NETLIFY_DB_URL` / `NETLIFY_DB_DRIVER`, and applies `netlify/database/migrations/0001_init.sql` during deployment (no extra `netlify database init` scaffolding needed).

## License

MIT — see [LICENSE](LICENSE).

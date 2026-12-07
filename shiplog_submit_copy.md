# ShipLog 2026 — Netlify Unwrapped 2026 Week 2 Submission Kit

> **Target Track:** Netlify Unwrapped 2026 — Week 2 · Theme: **`Year in review`**  
> **Featured Primitive:** **`Netlify Database`** (`@netlify/database` managed PostgreSQL + automatic `0001_init.sql` migrations)  
> **Window:** Opens **Tue Dec 8, 2026 08:00 UTC** (`12:00 AM PT`) -> Closes **Tue Dec 15, 2026 07:59 UTC** (`Mon Dec 14 11:59 PM PT`)  
> **CRITICAL COMPLIANCE LOCK:** Deploy to Netlify ONLY after Week 2 opens (`>= 2026-12-08 08:00 UTC`), and DO NOT push new production deploys after deadline until winners are announced on **Fri Dec 18, 2026**!

---

## 1. Exact Day-0 Production Deploy Commands (Run on Tue Dec 8 >= 08:00 UTC)

```powershell
Set-Location 'C:\Users\DELL\.gemini\antigravity\scratch\survival-30d\hackathons\netlify-shiplog-2026'
npm install
npm run build
npm test
netlify sites:create --name shiplog-2026-almanac
netlify link --name shiplog-2026-almanac
# Do NOT run `netlify database init --yes` (it scaffolds an extra starter migration!).
# `@netlify/database` in package.json + `netlify/database/migrations/0001_init.sql` auto-provisions Postgres & applies migrations on deploy.
netlify deploy --prod
# Fallback per Netlify Database docs: if a --prod-first deploy returns `401 Access Denied` on `createSiteDatabase`,
# run a preview deploy (`netlify deploy`) first, then `netlify deploy --prod`.
netlify database status --branch production --json
```

### Post-Deploy Live Verification Checklist (Before Submitting URL on `netlify.com/unwrapped`)
1. Open live production URL (`https://shiplog-2026-almanac.netlify.app` or assigned Netlify URL).
2. Confirm top-right Masthead badge reads **`NETLIFY DATABASE · LIVE POSTGRES`** (green dot) with live query latency `ms`.
3. Click **`Inspect Live Postgres Telemetry`** -> verify `mode: "postgres"`, `migration: netlify/database/migrations/0001_init.sql`, `shiplogs >= 4`, `reactions >= 8`, and live PostgreSQL version string.
4. Click a Foil Stamp (`🚀 Shipped It`) -> reload page -> confirm reaction count persisted permanently in Postgres.
5. Mint 1 custom ShipLog -> open its permanent `/?slug=...` URL in a fresh tab -> verify `200 OK` from Postgres + verify `1200×630` Yearbook Poster PNG renders crisply in Chapter IV.
6. Confirm **0 console errors** and **0 failed requests**.

---

## 2. Ready-to-Paste Netlify Unwrapped Form Copy

### App Name
`ShipLog 2026`

### Theme
`Year in review`

### Featured Primitive
`Netlify Database`

### 1-Line Pitch (Under 140 chars — Judge-Ready)
`Foil-stamped 2026 Year in Review almanac powered by Netlify Database: auto-hydrate GitHub, archive permanent Postgres capsules, and export 1200×630 posters.`

### Concise Submission Description
**ShipLog 2026** turns year-end developer recaps into permanent, shareable, SQL-backed capsules powered natively by **Netlify Database** (`@netlify/database` + automatic `netlify/database/migrations/0001_init.sql` migrations).

- **1-Click GitHub Auto-Hydration or Custom Studio:** Enter any public GitHub username (zero token required) to hydrate 2026 repos, stars, stack, and Q1–Q4 milestones into a Craft Archetype — or craft a custom capsule with live foil preview.
- **Permanent Postgres Capsules & Live SQL Almanac:** Publishing executes parameterized `db.sql` inserts (`@netlify/database`), minting permanent `/?slug=<slug>` links, SQL-filtered/sorted gallery rankings, and live `COUNT(*)` / `SUM(...)` aggregates.
- **Atomic SQL Foil Stamps & 1200×630 Yearbook Press:** Visitors applaud capsules with 4 foil stamps persisted atomically via Postgres `UPDATE ... RETURNING` + reaction ledger inserts, navigate an interactive 4-chapter story, copy Markdown recaps, or export a museum-grade `1200×630` Canvas 2D yearbook poster PNG.
- **Built-In Live `Netlify Database · SQL Inspector`:** Open the telemetry drawer anytime to inspect live Postgres table counts (`shiplogs`, `reactions`), query latency, `0001_init.sql` schema, and the read-only parameterized SQL query log.

### GitHub Repository URL
`https://github.com/ngominhtam1998/shiplog-2026-netlify`

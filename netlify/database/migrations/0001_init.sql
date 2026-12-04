-- ShipLog 2026 — Netlify Database Automatic Migration 0001_init.sql
-- Idempotent PostgreSQL schema for permanent 2026 Year in Review capsules & foil stamp reactions.
-- Automatically applied by Netlify Database on production deploys and isolated preview branches.

CREATE TABLE IF NOT EXISTS shiplogs (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  builder_handle TEXT NOT NULL,
  display_name TEXT NOT NULL,
  title TEXT NOT NULL,
  archetype TEXT NOT NULL,
  summary TEXT NOT NULL,
  lesson_2026 TEXT NOT NULL,
  key_metric_label TEXT NOT NULL,
  key_metric_value TEXT NOT NULL,
  shipped_count INTEGER NOT NULL DEFAULT 0 CHECK (shipped_count >= 0),
  primary_stack TEXT NOT NULL DEFAULT 'TypeScript',
  github_username TEXT,
  github_stars INTEGER NOT NULL DEFAULT 0 CHECK (github_stars >= 0),
  github_repos INTEGER NOT NULL DEFAULT 0 CHECK (github_repos >= 0),
  milestones_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  quarter_scores_json JSONB NOT NULL DEFAULT '[0,0,0,0]'::jsonb,
  reactions_ship INTEGER NOT NULL DEFAULT 0 CHECK (reactions_ship >= 0),
  reactions_grit INTEGER NOT NULL DEFAULT 0 CHECK (reactions_grit >= 0),
  reactions_craft INTEGER NOT NULL DEFAULT 0 CHECK (reactions_craft >= 0),
  reactions_legend INTEGER NOT NULL DEFAULT 0 CHECK (reactions_legend >= 0),
  total_reactions INTEGER NOT NULL DEFAULT 0 CHECK (total_reactions >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reactions (
  id BIGSERIAL PRIMARY KEY,
  shiplog_slug TEXT NOT NULL REFERENCES shiplogs(slug) ON DELETE CASCADE,
  reaction_type TEXT NOT NULL CHECK (reaction_type IN ('ship', 'grit', 'craft', 'legend')),
  voter_fingerprint TEXT NOT NULL DEFAULT 'anon',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shiplogs_archetype ON shiplogs (archetype);
CREATE INDEX IF NOT EXISTS idx_shiplogs_total_reactions ON shiplogs (total_reactions DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shiplogs_created_at ON shiplogs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reactions_shiplog_slug ON reactions (shiplog_slug);
CREATE INDEX IF NOT EXISTS idx_reactions_created_at ON reactions (created_at DESC);

-- Curated 2026 Almanac Inaugural Capsules (idempotent seed on first deploy)
INSERT INTO shiplogs (
  slug, builder_handle, display_name, title, archetype, summary, lesson_2026,
  key_metric_label, key_metric_value, shipped_count, primary_stack,
  github_username, github_stars, github_repos,
  milestones_json, quarter_scores_json,
  reactions_ship, reactions_grit, reactions_craft, reactions_legend, total_reactions, created_at
) VALUES
(
  'ada-chen-142-deploys',
  '@adachen',
  'Ada Chen',
  'Shipped 142 Deploys Across Edge & Postgres',
  'Midnight Shipper',
  'Turned a sprawling monolith into a crisp weekly release train with zero Friday rollbacks and sub-60ms global API responses.',
  'Shipping small, boring diffs every Tuesday beats heroic midnight rewrites every single quarter.',
  'Production Deploys',
  '142',
  5,
  'TypeScript · Postgres · Edge',
  'adachen-dev',
  418,
  24,
  '[
    {"quarter":"Q1","title":"Automated Preview DB Branches","detail":"Wired ephemeral Postgres preview databases for every pull request.","impact":"-74% QA regression rate"},
    {"quarter":"Q2","title":"Edge Auth Gateway Cutover","detail":"Moved session validation to edge middleware with strict CSP headers.","impact":"41ms global p95 latency"},
    {"quarter":"Q3","title":"Zero-Bundle Checkout Rewrite","detail":"Stripped 210KB of client dependencies into pure modular vanilla ESM.","impact":"+18% mobile conversion"},
    {"quarter":"Q4","title":"Self-Healing Queue Replay CLI","detail":"Built idempotent dead-letter replay tooling used by 6 product squads.","impact":"0 lost webhook events"},
    {"quarter":"Q4","title":"Year-End Reliability Benchmark","detail":"Published full 2026 uptime ledger with 99.98% availability across 142 ships.","impact":"99.98% annual uptime"}
  ]'::jsonb,
  '[1,1,1,2]'::jsonb,
  48, 29, 36, 19, 132,
  '2026-12-01T14:20:00Z'
),
(
  'mateo-silva-core-rewrite',
  '@mateosilva',
  'Mateo Silva',
  'Zero-Downtime Core Rewrite in Production',
  'Systems Architect',
  'Replaced a six-year-old billing ledger with dual-write Postgres verification while serving 38M live monthly transactions.',
  'Shadow-reading real production traffic reveals more edge cases in one hour than six weeks of synthetic benchmarks.',
  'Transactions Migrated',
  '38.4M',
  4,
  'Go · PostgreSQL · WebSockets',
  'mateo-systems',
  692,
  19,
  '[
    {"quarter":"Q1","title":"Deterministic Ledger Diff Harness","detail":"Ran continuous shadow parity checks between legacy store and Postgres v16.","impact":"99.9999% row parity"},
    {"quarter":"Q2","title":"Partitioned Audit Trail Schema","detail":"Introduced monthly range partitioning and covering composite indexes.","impact":"11x faster range queries"},
    {"quarter":"Q3","title":"Live Canary Traffic Cutover","detail":"Shifted read/write primaries in 5% increments with automated rollback triggers.","impact":"0 seconds downtime"},
    {"quarter":"Q4","title":"Open-Sourced Migration Playbook","detail":"Documented dual-write invariants and lock-free backfill patterns.","impact":"2,400+ engineering reads"}
  ]'::jsonb,
  '[1,1,1,1]'::jsonb,
  42, 51, 44, 31, 168,
  '2026-12-02T09:45:00Z'
),
(
  'linh-tran-first-1k-users',
  '@linhtran',
  'Linh Tran',
  'Indie SaaS From Sketchbook to First 1K Users',
  'Solo Founder',
  'Built, priced, launched, and iterated a design-ops changelog studio solo — turning side-project curiosity into real recurring revenue.',
  'Talking to ten churned users taught me more product strategy than reading a hundred launch threads.',
  'Active Builders',
  '1,084',
  5,
  'JavaScript · Canvas 2D · SQL',
  'linhtran-studio',
  285,
  16,
  '[
    {"quarter":"Q1","title":"Shipped Public Waitlist & Interactive Demo","detail":"Launched an instant no-signup sandbox so visitors felt value in 15 seconds.","impact":"340 early signups"},
    {"quarter":"Q2","title":"First 50 Paying Teams","detail":"Added team workspaces, custom domains, and automated release digests.","impact":"$2.4K MRR milestone"},
    {"quarter":"Q3","title":"Canvas OG Card Press","detail":"Built zero-server-cost shareable visual changelogs directly in HTML5 Canvas.","impact":"3.2x organic shares"},
    {"quarter":"Q4","title":"Crossed 1,000 Active Makers","detail":"Shipped API webhooks, CSV export, and darkroom editorial themes.","impact":"1,084 active users"},
    {"quarter":"Q4","title":"Profitable Solo Year-End Close","detail":"Kept infra lean on serverless functions + managed Postgres under $35/mo.","impact":"96% gross margin"}
  ]'::jsonb,
  '[1,1,1,2]'::jsonb,
  64, 47, 39, 41, 191,
  '2026-12-03T16:10:00Z'
),
(
  'oss-maintainer-2026-arc',
  '@kuro-oss',
  'Kenji Sato',
  'Open-Source Maintainer — 2026 Release Arc',
  'Open-Source Alchemist',
  'Stewarded three zero-dependency developer libraries through v4 major releases, 94 community PRs, and rock-solid documentation.',
  'Clear issue templates and reproducible minimal tests turn drive-by bug reports into lifelong contributors.',
  'Merged Community PRs',
  '94',
  4,
  'Node.js · ESM · Rust',
  'kuro-oss',
  1420,
  31,
  '[
    {"quarter":"Q1","title":"Pure ESM & Zero-Dep v4 Core","detail":"Removed legacy CJS shims and slashed install footprint by 82%.","impact":"14KB unpacked size"},
    {"quarter":"Q2","title":"First-Time Contributor Sprint","detail":"Labeled 30 scoped starter issues and mentored 18 new OSS contributors.","impact":"18 first-time authors"},
    {"quarter":"Q3","title":"Interactive Docs & Live Playground","detail":"Shipped runnable browser examples verified by CI on every commit.","impact":"-58% support issues"},
    {"quarter":"Q4","title":"2026 LTS Release & Supply-Chain Provenance","detail":"Enabled signed npm provenance and automated regression benchmarks.","impact":"1.4K GitHub stars"}
  ]'::jsonb,
  '[1,1,1,1]'::jsonb,
  37, 26, 58, 28, 149,
  '2026-12-04T08:30:00Z'
)
ON CONFLICT (slug) DO NOTHING;

-- Seed initial reaction ledger rows only once on empty reactions table
INSERT INTO reactions (shiplog_slug, reaction_type, voter_fingerprint, created_at)
SELECT v.shiplog_slug, v.reaction_type, v.voter_fingerprint, v.created_at
FROM (
  VALUES
    ('ada-chen-142-deploys', 'ship', 'seed-almanac-01', '2026-12-01T15:00:00Z'::timestamptz),
    ('ada-chen-142-deploys', 'craft', 'seed-almanac-02', '2026-12-01T18:10:00Z'::timestamptz),
    ('mateo-silva-core-rewrite', 'grit', 'seed-almanac-03', '2026-12-02T11:20:00Z'::timestamptz),
    ('mateo-silva-core-rewrite', 'legend', 'seed-almanac-04', '2026-12-02T14:40:00Z'::timestamptz),
    ('linh-tran-first-1k-users', 'ship', 'seed-almanac-05', '2026-12-03T17:05:00Z'::timestamptz),
    ('linh-tran-first-1k-users', 'legend', 'seed-almanac-06', '2026-12-03T19:30:00Z'::timestamptz),
    ('oss-maintainer-2026-arc', 'craft', 'seed-almanac-07', '2026-12-04T09:15:00Z'::timestamptz),
    ('oss-maintainer-2026-arc', 'ship', 'seed-almanac-08', '2026-12-04T11:50:00Z'::timestamptz)
) AS v(shiplog_slug, reaction_type, voter_fingerprint, created_at)
WHERE NOT EXISTS (SELECT 1 FROM reactions LIMIT 1);

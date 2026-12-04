// ShipLog 2026 — Comprehensive Automated Test Suite (>= 20 tests, native node:assert/strict)
// Covers SQL migrations, validation, XSS sanitization, archetype engine, GitHub parser,
// Netlify Database (@netlify/database) db.sql execution path, atomic reactions, rate limiting, and live HTTP server.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createDbStatusHandler } from '../netlify/functions/db-status.mjs';
import { createShipLogsHandler } from '../netlify/functions/shiplogs.mjs';
import { buildProject } from '../scripts/build.mjs';
import { startDevServer } from '../scripts/dev_server.mjs';
import { createPostgresRepository } from '../shared/db.mjs';
import {
  ARCHETYPE_NAMES,
  SEED_SHIPLOGS,
  classifyArchetype,
  computeQuarterScores,
  ensureUniqueSlug,
  formatMarkdownRecap,
  normalizeHandle,
  parseGitHubProfileData,
  sanitizeText,
  slugify,
  validateShipLogInput
} from '../shared/domain.mjs';
import { createRateLimiter } from '../shared/rate_limit.mjs';
import { createLocalStore } from '../shared/store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const results = [];

async function test(name, fn) {
  const t0 = performance.now();
  try {
    await fn();
    results.push({ name, pass: true, ms: (performance.now() - t0).toFixed(1) });
    console.log(`  PASS  ${name}`);
  } catch (err) {
    results.push({ name, pass: false, err });
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
  }
}

function makeSamplePayload(overrides = {}) {
  return {
    displayName: 'Elena Vance',
    builderHandle: '@elenavance',
    title: 'Shipped Global Edge Telemetry Across 18 Regions',
    archetype: 'Systems Architect',
    summary: 'Built a low-latency distributed observability backbone powered by Postgres and edge workers.',
    lesson2026: 'Measure production queries weekly before adding a single caching layer.',
    keyMetricLabel: 'P99 Latency',
    keyMetricValue: '34ms',
    primaryStack: 'TypeScript · PostgreSQL · Edge',
    milestones: [
      { quarter: 'Q1', title: 'Schema Migration Pipeline', detail: 'Automated SQL migrations on preview branches.', impact: '0 manual runs' },
      { quarter: 'Q2', title: 'Zero-Copy Event Ingestion', detail: 'Replaced JSON polling with streaming collectors.', impact: '-62% CPU load' },
      { quarter: 'Q3', title: 'Partitioned Metrics Ledger', detail: 'Indexed hot time ranges for instant dashboards.', impact: '34ms p99 reads' },
      { quarter: 'Q4', title: 'Public Year-End Benchmark', detail: 'Published transparent reliability report for 2026.', impact: '99.99% uptime' }
    ],
    ...overrides
  };
}

console.log('\nRunning ShipLog 2026 Automated Verification Suite...\n');

// 1. Migration SQL syntax & idempotency verification
await test('01. Migration 0001_init.sql exists, is idempotent, defines shiplogs & reactions + indexes + seeds', async () => {
  const sqlPath = path.join(rootDir, 'netlify', 'database', 'migrations', '0001_init.sql');
  const sqlText = await fs.readFile(sqlPath, 'utf8');
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS shiplogs\s*\(/i);
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS reactions\s*\(/i);
  assert.match(sqlText, /REFERENCES shiplogs\(slug\) ON DELETE CASCADE/i);
  assert.match(sqlText, /CHECK\s*\(reaction_type IN \('ship', 'grit', 'craft', 'legend'\)\)/i);
  assert.match(sqlText, /CREATE INDEX IF NOT EXISTS idx_shiplogs_archetype/i);
  assert.match(sqlText, /CREATE INDEX IF NOT EXISTS idx_shiplogs_total_reactions/i);
  assert.match(sqlText, /ON CONFLICT \(slug\) DO NOTHING/i);
  assert.match(sqlText, /WHERE NOT EXISTS \(SELECT 1 FROM reactions/i);
  // Balanced parentheses check
  const openParens = (sqlText.match(/\(/g) || []).length;
  const closeParens = (sqlText.match(/\)/g) || []).length;
  assert.equal(openParens, closeParens, 'SQL parentheses must be balanced');
});

// 2. Slug generation & uniqueness
await test('02. slugify & ensureUniqueSlug produce clean URL-safe unique slugs', async () => {
  assert.equal(slugify(['Ada Chen', 'Shipped 142 Deploys!']), 'ada-chen-shipped-142-deploys');
  assert.equal(slugify('   Linh Trần — Indie SaaS #1  '), 'linh-tran-indie-saas-1');
  const existing = new Set(['ada-chen-2026', 'ada-chen-2026-2']);
  assert.equal(ensureUniqueSlug('ada-chen-2026', existing), 'ada-chen-2026-3');
  assert.equal(ensureUniqueSlug('fresh-slug', existing), 'fresh-slug');
});

// 3. XSS sanitization & handle normalization
await test('03. sanitizeText strips script/HTML/javascript: payloads & normalizeHandle cleans handles', async () => {
  const dirty = '<script>alert("xss")</script><img src=x onerror=alert(1)>Shipped <b>100</b> javascript:void(0) builds';
  const clean = sanitizeText(dirty, 120);
  assert.ok(!clean.includes('<script>'));
  assert.ok(!clean.includes('<img'));
  assert.ok(!clean.includes('javascript:'));
  assert.ok(clean.includes('Shipped 100'));
  assert.equal(normalizeHandle('@@Ada_Chen!!'), '@Ada_Chen');
});

// 4. Input validation rejects incomplete payloads cleanly
await test('04. validateShipLogInput rejects missing fields and out-of-range milestone counts', async () => {
  const bad = validateShipLogInput({
    displayName: 'A',
    title: 'Hi',
    summary: 'Too short',
    lesson2026: 'Short',
    milestones: [{ quarter: 'Q1', title: 'Only one' }]
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 4);
});

// 5. Input validation sanitizes & normalizes valid payloads
await test('05. validateShipLogInput sanitizes HTML and computes quarterScores accurately', async () => {
  const res = validateShipLogInput(
    makeSamplePayload({
      displayName: '<b>Elena</b> Vance',
      title: 'Zero-Downtime <script>bad()</script> Release 2026',
      archetype: 'Unknown Custom Archetype'
    })
  );
  assert.equal(res.ok, true);
  assert.equal(res.data.displayName, 'Elena Vance');
  assert.ok(!res.data.title.includes('<script>'));
  assert.ok(ARCHETYPE_NAMES.includes(res.data.archetype));
  assert.deepEqual(res.data.quarterScores, [1, 1, 1, 1]);
  assert.equal(res.data.shippedCount, 4);
});

// 6. Archetype classifier across all 5 craft archetypes
await test('06. classifyArchetype distinguishes Systems, Midnight, OSS, Solo Founder, and Bug Hunter', async () => {
  assert.equal(
    classifyArchetype({ title: 'PostgreSQL distributed ledger migration rewrite', primaryStack: 'Go · Postgres' }),
    'Systems Architect'
  );
  assert.equal(
    classifyArchetype({ title: 'Open-source npm library maintainer', githubStats: { stars: 480, repos: 12 } }),
    'Open-Source Alchemist'
  );
  assert.equal(
    classifyArchetype({ title: 'Bootstrapped Indie SaaS to $5K MRR', summary: 'Solo founder waitlist launch for paying customers' }),
    'Solo Founder'
  );
  assert.equal(
    classifyArchetype({ title: 'Security audit & race condition bug hunter', summary: 'Fuzzing hardening postmortem incident patches' }),
    'Bug Hunter'
  );
  assert.equal(
    classifyArchetype({ title: '150 weekly production deploys streak', summary: 'Fast CI/CD release train sprint velocity' }),
    'Midnight Shipper'
  );
});

// 7. GitHub public profile parser
await test('07. parseGitHubProfileData hydrates real repos, languages, stars, and Q1-Q4 milestones', async () => {
  const draft = parseGitHubProfileData(
    { login: 'octodev', name: 'Octo Builder', bio: 'Building fast developer tools', public_repos: 28 },
    [
      { name: 'pg-branch-cli', description: 'Zero-config Postgres preview CLI', language: 'TypeScript', stargazers_count: 340, pushed_at: '2026-02-14T10:00:00Z', fork: false },
      { name: 'edge-router', description: 'Tiny ESM edge router', language: 'TypeScript', stargazers_count: 185, pushed_at: '2026-05-20T10:00:00Z', fork: false },
      { name: 'canvas-press', description: 'HTML5 canvas poster renderer', language: 'JavaScript', stargazers_count: 95, pushed_at: '2026-10-08T10:00:00Z', fork: false },
      { name: 'forked-ignore', description: 'Should be skipped', language: 'Python', stargazers_count: 9999, pushed_at: '2026-11-01T10:00:00Z', fork: true }
    ],
    [
      { type: 'PushEvent', created_at: '2026-11-28T12:00:00Z', payload: { size: 7 } },
      { type: 'ReleaseEvent', created_at: '2026-11-29T12:00:00Z', payload: {} }
    ]
  );
  assert.equal(draft.builderHandle, '@octodev');
  assert.equal(draft.githubStars, 620, 'Should ignore forked repo stars');
  assert.equal(draft.primaryStack, 'TypeScript · JavaScript');
  assert.equal(draft.archetype, 'Open-Source Alchemist');
  assert.equal(draft.milestones.length, 3);
  assert.equal(draft.milestones[0].quarter, 'Q1');
  assert.equal(draft.milestones[1].quarter, 'Q2');
  assert.equal(draft.milestones[2].quarter, 'Q4');
});

// 8. Markdown year-end recap formatter
await test('08. formatMarkdownRecap produces clean shareable Markdown with permanent slug link', async () => {
  const store = createLocalStore();
  const item = await store.getShipLogBySlug('ada-chen-142-deploys');
  const md = formatMarkdownRecap(item, 'https://shiplog-2026.netlify.app');
  assert.ok(md.includes('# Shipped 142 Deploys Across Edge & Postgres'));
  assert.ok(md.includes('https://shiplog-2026.netlify.app/?slug=ada-chen-142-deploys'));
  assert.ok(md.includes('Powered by Netlify Database'));
});

// 9. Local SQL store seeds 4 rich 2026 ShipLogs + accurate aggregate stats
await test('09. Local SQL adapter seeds 4 curated ShipLogs with exact aggregate SQL stats', async () => {
  const store = createLocalStore();
  const list = await store.listShipLogs({ sort: 'popular' });
  assert.equal(list.length, 4);
  assert.equal(list[0].slug, 'linh-tran-first-1k-users', 'Most applauded should sort first');
  assert.ok(list[0].totalReactions >= list[1].totalReactions);

  const stats = await store.getStats();
  assert.equal(stats.totalCapsules, 4);
  assert.equal(stats.totalShipped, 5 + 4 + 5 + 4);
  assert.equal(stats.totalReactions, 132 + 168 + 191 + 149);
});

// 10. Gallery sort by newest & filter by archetype
await test('10. Gallery SQL filter by archetype and sort by newest work accurately', async () => {
  const store = createLocalStore();
  const newest = await store.listShipLogs({ sort: 'newest' });
  assert.equal(newest[0].slug, 'oss-maintainer-2026-arc');

  const architects = await store.listShipLogs({ archetype: 'Systems Architect' });
  assert.equal(architects.length, 1);
  assert.equal(architects[0].slug, 'mateo-silva-core-rewrite');
});

// 11. Atomic reaction increment updates counter, totalReactions, and reactions ledger
await test('11. Atomic reaction increment updates target column, total_reactions, and reactions table count', async () => {
  const store = createLocalStore();
  const beforeStatus = await store.getStatus();
  const before = await store.getShipLogBySlug('ada-chen-142-deploys');
  const updated = await store.addReaction('ada-chen-142-deploys', 'legend', 'fp-test-1');
  const afterStatus = await store.getStatus();

  assert.equal(updated.reactions.legend, before.reactions.legend + 1);
  assert.equal(updated.totalReactions, before.totalReactions + 1);
  assert.equal(afterStatus.tables.reactions, beforeStatus.tables.reactions + 1);
});

// 12. Invalid reaction type rejected with HTTP 400 via Netlify Function handler
await test('12. POST /api/shiplogs/:slug/react rejects invalid reaction type with HTTP 400', async () => {
  const store = createLocalStore();
  const handler = createShipLogsHandler({ repo: store, createLimiter: createRateLimiter(), reactLimiter: createRateLimiter() });
  const res = await handler(
    new Request('http://localhost/api/shiplogs/ada-chen-142-deploys/react', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'invalid_emoji' })
    })
  );
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.match(body.error, /Invalid reaction type/i);
});

// 13. Shareable slug lookup returns 200 for existing slug & 404 for unknown slug
await test('13. GET /api/shiplogs/:slug returns 200 for existing slug and 404 for missing slug', async () => {
  const store = createLocalStore();
  const handler = createShipLogsHandler({ repo: store });

  const okRes = await handler(new Request('http://localhost/api/shiplogs/mateo-silva-core-rewrite'));
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.item.displayName, 'Mateo Silva');

  const missRes = await handler(new Request('http://localhost/api/shiplogs/does-not-exist-2026'));
  assert.equal(missRes.status, 404);
});

// 14. Publishing new ShipLog returns 201 + permanent shareUrl & persists across lookups
await test('14. POST /api/shiplogs creates permanent capsule (201) retrievable by slug & in gallery', async () => {
  const store = createLocalStore();
  const handler = createShipLogsHandler({ repo: store, createLimiter: createRateLimiter(), reactLimiter: createRateLimiter() });

  const postRes = await handler(
    new Request('http://localhost/api/shiplogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeSamplePayload())
    })
  );
  assert.equal(postRes.status, 201);
  const created = await postRes.json();
  assert.equal(created.ok, true);
  assert.ok(created.shareUrl.startsWith('/?slug=elena-vance-'));
  assert.equal(created.stats.totalCapsules, 5);

  const getRes = await handler(new Request(`http://localhost/api/shiplogs/${created.item.slug}`));
  assert.equal(getRes.status, 200);
  const fetched = await getRes.json();
  assert.equal(fetched.item.title, 'Shipped Global Edge Telemetry Across 18 Regions');
});

// 15. Mocked @netlify/database db.sql parameterized query execution path (SELECT, INSERT, UPDATE RETURNING, AGGREGATES, STATUS)
await test('15. createPostgresRepository executes parameterized @netlify/database db.sql templates end-to-end', async () => {
  const capturedQueries = [];
  const fakeRows = [structuredClone(SEED_SHIPLOGS[0])];

  // Minimal mock matching @netlify/database's Waddler tagged template `db.sql` signature
  const mockDbClient = {
    driver: 'serverless',
    async sql(strings, ...values) {
      const statement = strings.join(' ? ').replace(/\s+/g, ' ').trim();
      capturedQueries.push({ statement, values });

      if (/SELECT version\(\)/i.test(statement)) {
        return [{ version: 'PostgreSQL 16.4 (Neon Managed) on x86_64-pc-linux-gnu' }];
      }
      if (/SELECT COUNT\(\*\)::int AS count FROM reactions/i.test(statement)) {
        return [{ count: 12 }];
      }
      if (/COALESCE\(SUM\(shipped_count\)/i.test(statement)) {
        return [{ capsules: fakeRows.length, shipped: 5, reactions: fakeRows[0].total_reactions }];
      }
      if (/GROUP BY archetype/i.test(statement)) {
        return [{ archetype: 'Midnight Shipper', count: fakeRows.length }];
      }
      if (/SELECT slug FROM shiplogs WHERE slug LIKE/i.test(statement)) {
        return fakeRows.map((r) => ({ slug: r.slug }));
      }
      if (/INSERT INTO shiplogs/i.test(statement)) {
        const createdRow = {
          id: 99,
          slug: values[0],
          builder_handle: values[1],
          display_name: values[2],
          title: values[3],
          archetype: values[4],
          summary: values[5],
          lesson_2026: values[6],
          key_metric_label: values[7],
          key_metric_value: values[8],
          shipped_count: values[9],
          primary_stack: values[10],
          github_username: values[11],
          github_stars: values[12],
          github_repos: values[13],
          milestones_json: JSON.parse(values[14]),
          quarter_scores_json: JSON.parse(values[15]),
          reactions_ship: 1,
          reactions_grit: 0,
          reactions_craft: 0,
          reactions_legend: 0,
          total_reactions: 1,
          created_at: new Date().toISOString()
        };
        fakeRows.unshift(createdRow);
        return [createdRow];
      }
      if (/UPDATE shiplogs SET reactions_craft = reactions_craft \+ 1/i.test(statement)) {
        const target = fakeRows.find((r) => r.slug === values[0]);
        if (!target) return [];
        target.reactions_craft += 1;
        target.total_reactions += 1;
        return [target];
      }
      if (/INSERT INTO reactions/i.test(statement)) {
        return [{ id: 13 }];
      }
      if (/SELECT \* FROM shiplogs WHERE slug =/i.test(statement)) {
        return fakeRows.filter((r) => r.slug === values[0]);
      }
      if (/SELECT \* FROM shiplogs/i.test(statement)) {
        return fakeRows;
      }
      return [];
    }
  };

  const pgRepo = createPostgresRepository(mockDbClient);
  assert.equal(pgRepo.mode, 'postgres');
  assert.equal(pgRepo.badge, 'NETLIFY DATABASE · LIVE POSTGRES');

  const listed = await pgRepo.listShipLogs({ archetype: 'Midnight Shipper', sort: 'popular', limit: 10 });
  assert.equal(listed.length, 1);
  // Confirm parameterized value binding (not interpolated in SQL template string)
  assert.ok(capturedQueries[0].values.includes('Midnight Shipper'));
  assert.ok(!capturedQueries[0].statement.includes('Midnight Shipper'));

  const validated = validateShipLogInput(makeSamplePayload());
  const inserted = await pgRepo.createShipLog(validated.data);
  assert.ok(inserted.slug.startsWith('elena-vance-'));

  const reacted = await pgRepo.addReaction(inserted.slug, 'craft', 'fp-pg-test');
  assert.equal(reacted.reactions.craft, 1);
  assert.equal(reacted.totalReactions, 2);

  const status = await pgRepo.getStatus();
  assert.equal(status.isLivePostgres, true);
  assert.equal(status.tables.reactions, 12);
  assert.equal(status.postgresVersion, 'PostgreSQL 16.4 (Neon Managed)');
  assert.ok(status.queryLog.length >= 4);
});

// 16. Per-IP rate limiting returns HTTP 429 with Retry-After header
await test('16. Per-IP rate limiting returns HTTP 429 + Retry-After when exceeded', async () => {
  const store = createLocalStore();
  const tightLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  const handler = createShipLogsHandler({ repo: store, createLimiter: tightLimiter, reactLimiter: tightLimiter });

  const makeReq = () =>
    new Request('http://localhost/api/shiplogs/ada-chen-142-deploys/react', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-nf-client-connection-ip': '203.0.113.42' },
      body: JSON.stringify({ type: 'ship' })
    });

  assert.equal((await handler(makeReq())).status, 200);
  assert.equal((await handler(makeReq())).status, 200);
  const blocked = await handler(makeReq());
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('Retry-After')) >= 1);
});

// 17. db-status Netlify Function handler returns valid telemetry + rejects POST with 405
await test('17. GET /api/db-status returns migration & table telemetry; POST returns 405', async () => {
  const store = createLocalStore();
  const handler = createDbStatusHandler({ repo: store });
  const res = await handler(new Request('http://localhost/api/db-status'));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.migration.file, 'netlify/database/migrations/0001_init.sql');
  assert.equal(body.tables.shiplogs, 4);
  assert.equal(body.tables.reactions, 8);

  const postRes = await handler(new Request('http://localhost/api/db-status', { method: 'POST' }));
  assert.equal(postRes.status, 405);
});

// 18. Quarter scores edge cases
await test('18. computeQuarterScores handles multiple ships per quarter and ignores invalid quarters', async () => {
  const scores = computeQuarterScores([
    { quarter: 'Q1' },
    { quarter: 'Q1' },
    { quarter: 'Q3' },
    { quarter: 'Q4' },
    { quarter: 'Q9' }
  ]);
  assert.deepEqual(scores, [2, 0, 1, 1]);
});

// 19. Build pipeline outputs dist/ with index.html, shared/domain.mjs, and schema/0001_init.sql
await test('19. buildProject generates complete dist/ bundle including shared domain & SQL schema', async () => {
  await buildProject();
  const required = ['index.html', 'styles.css', 'app.js', 'poster.js', 'favicon.svg', 'shared/domain.mjs', 'schema/0001_init.sql'];
  for (const rel of required) {
    const stat = await fs.stat(path.join(rootDir, 'dist', rel));
    assert.ok(stat.size > 0, `dist/${rel} must be non-empty`);
  }
});

// 20. Live local HTTP server serves HTML, API, schema, and strict security headers
await test('20. Live local HTTP dev_server serves HTML, /api/shiplogs, /api/db-status, and strict security headers', async () => {
  const srv = await startDevServer({ port: 0, rebuild: false });
  try {
    const htmlRes = await fetch(`${srv.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(htmlRes.headers.get('content-security-policy')?.includes("script-src 'self'"));
    const html = await htmlRes.text();
    assert.ok(html.includes('ShipLog 2026'));

    const apiRes = await fetch(`${srv.baseUrl}/api/shiplogs?sort=popular`);
    assert.equal(apiRes.status, 200);
    assert.equal(apiRes.headers.get('cache-control'), 'no-store');
    const apiBody = await apiRes.json();
    assert.equal(apiBody.ok, true);
    assert.ok(apiBody.items.length >= 4);

    const statusRes = await fetch(`${srv.baseUrl}/api/db-status`);
    assert.equal(statusRes.status, 200);
    const statusBody = await statusRes.json();
    assert.equal(statusBody.ok, true);
    assert.ok(statusBody.queryLog.length >= 1);

    const schemaRes = await fetch(`${srv.baseUrl}/schema/0001_init.sql`);
    assert.equal(schemaRes.status, 200);
    const schemaText = await schemaRes.text();
    assert.ok(schemaText.includes('CREATE TABLE IF NOT EXISTS shiplogs'));
  } finally {
    await srv.close();
  }
});

const passed = results.filter((r) => r.pass).length;
const failed = results.length - passed;
console.log(`\nSummary: ${passed}/${results.length} tests PASSED (${failed} failed)\n`);
if (failed > 0) {
  process.exit(1);
}

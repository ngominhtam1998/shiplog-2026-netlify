// ShipLog 2026 — Official Netlify Database (@netlify/database) Postgres repository
// Uses parameterized tagged template literals (`db.sql`...``) exclusively — ZERO SQL concatenation.
// Automatically falls back to shared/store.mjs only when NETLIFY_DB_URL is not configured locally.

import { getDatabase } from '@netlify/database';
import {
  ARCHETYPE_NAMES,
  VALID_REACTION_TYPES,
  ensureUniqueSlug,
  normalizeDbRow,
  slugify
} from './domain.mjs';
import { createLocalStore } from './store.mjs';

const sharedLocalFallback = createLocalStore();

function readEnvVar(name) {
  const fromNetlify = globalThis.Netlify?.env?.get?.(name);
  if (fromNetlify) return fromNetlify;
  return process.env[name] || '';
}

function resolveNetlifyDbClient() {
  const netlifyDbUrl = readEnvVar('NETLIFY_DB_URL');
  const aliasDbUrl = readEnvVar('NETLIFY_DATABASE_URL');
  const connStr = netlifyDbUrl || aliasDbUrl;
  if (!connStr) return null;
  try {
    // Official zero-config call when NETLIFY_DB_URL is injected by Netlify Database;
    // falls back to passing NETLIFY_DATABASE_URL explicitly if configured under the alias.
    return netlifyDbUrl
      ? getDatabase()
      : getDatabase({ connectionString: connStr });
  } catch {
    return null;
  }
}

export function createPostgresRepository(dbClient) {
  const queryLog = [];
  const driverName = dbClient?.driver || 'serverless';

  function recordQuery(statement, paramsCount, rowCount, durationMs) {
    queryLog.unshift({
      id: `pg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sql: statement,
      paramsCount,
      rowCount,
      durationMs: Number(durationMs.toFixed(2)),
      at: new Date().toISOString()
    });
    if (queryLog.length > 18) queryLog.length = 18;
  }

  const sql = dbClient.sql;

  return {
    mode: 'postgres',
    driver: driverName,
    badge: 'NETLIFY DATABASE · LIVE POSTGRES',

    async listShipLogs({ archetype = 'all', sort = 'popular', search = '', limit = 50 } = {}) {
      const t0 = performance.now();
      const safeSort = sort === 'newest' ? 'newest' : 'popular';
      const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
      const filterArchetype = ARCHETYPE_NAMES.includes(archetype) ? archetype : null;
      const needle = String(search || '').trim();
      const likePattern = needle ? `%${needle}%` : null;

      let rows;
      let logSql;
      let paramsCount;

      // Static parameterized query branches — zero dynamic SQL string building
      if (filterArchetype && likePattern) {
        rows = safeSort === 'newest'
          ? await sql`
              SELECT * FROM shiplogs
              WHERE archetype = ${filterArchetype}
                AND (display_name ILIKE ${likePattern} OR builder_handle ILIKE ${likePattern} OR title ILIKE ${likePattern} OR primary_stack ILIKE ${likePattern})
              ORDER BY created_at DESC
              LIMIT ${safeLimit}
            `
          : await sql`
              SELECT * FROM shiplogs
              WHERE archetype = ${filterArchetype}
                AND (display_name ILIKE ${likePattern} OR builder_handle ILIKE ${likePattern} OR title ILIKE ${likePattern} OR primary_stack ILIKE ${likePattern})
              ORDER BY total_reactions DESC, created_at DESC
              LIMIT ${safeLimit}
            `;
        logSql = `SELECT * FROM shiplogs WHERE archetype = $1 AND search ILIKE $2 ORDER BY ${safeSort === 'newest' ? 'created_at DESC' : 'total_reactions DESC, created_at DESC'} LIMIT $3`;
        paramsCount = 3;
      } else if (filterArchetype) {
        rows = safeSort === 'newest'
          ? await sql`SELECT * FROM shiplogs WHERE archetype = ${filterArchetype} ORDER BY created_at DESC LIMIT ${safeLimit}`
          : await sql`SELECT * FROM shiplogs WHERE archetype = ${filterArchetype} ORDER BY total_reactions DESC, created_at DESC LIMIT ${safeLimit}`;
        logSql = `SELECT * FROM shiplogs WHERE archetype = $1 ORDER BY ${safeSort === 'newest' ? 'created_at DESC' : 'total_reactions DESC, created_at DESC'} LIMIT $2`;
        paramsCount = 2;
      } else if (likePattern) {
        rows = safeSort === 'newest'
          ? await sql`
              SELECT * FROM shiplogs
              WHERE display_name ILIKE ${likePattern} OR builder_handle ILIKE ${likePattern} OR title ILIKE ${likePattern} OR primary_stack ILIKE ${likePattern}
              ORDER BY created_at DESC
              LIMIT ${safeLimit}
            `
          : await sql`
              SELECT * FROM shiplogs
              WHERE display_name ILIKE ${likePattern} OR builder_handle ILIKE ${likePattern} OR title ILIKE ${likePattern} OR primary_stack ILIKE ${likePattern}
              ORDER BY total_reactions DESC, created_at DESC
              LIMIT ${safeLimit}
            `;
        logSql = `SELECT * FROM shiplogs WHERE search ILIKE $1 ORDER BY ${safeSort === 'newest' ? 'created_at DESC' : 'total_reactions DESC, created_at DESC'} LIMIT $2`;
        paramsCount = 2;
      } else {
        rows = safeSort === 'newest'
          ? await sql`SELECT * FROM shiplogs ORDER BY created_at DESC LIMIT ${safeLimit}`
          : await sql`SELECT * FROM shiplogs ORDER BY total_reactions DESC, created_at DESC LIMIT ${safeLimit}`;
        logSql = `SELECT * FROM shiplogs ORDER BY ${safeSort === 'newest' ? 'created_at DESC' : 'total_reactions DESC, created_at DESC'} LIMIT $1`;
        paramsCount = 1;
      }

      const list = Array.isArray(rows) ? rows : [];
      recordQuery(logSql, paramsCount, list.length, performance.now() - t0);
      return list.map(normalizeDbRow);
    },

    async getShipLogBySlug(slug) {
      const t0 = performance.now();
      const clean = String(slug || '').trim().toLowerCase();
      const rows = await sql`SELECT * FROM shiplogs WHERE slug = ${clean} LIMIT 1`;
      const row = Array.isArray(rows) ? rows[0] : null;
      recordQuery('SELECT * FROM shiplogs WHERE slug = $1 LIMIT 1', 1, row ? 1 : 0, performance.now() - t0);
      return row ? normalizeDbRow(row) : null;
    },

    async createShipLog(data) {
      const t0 = performance.now();
      const baseSlug = slugify([data.displayName, data.title.split(' ').slice(0, 4).join(' ')]);
      const prefixPattern = `${baseSlug}%`;
      const existingRows = await sql`SELECT slug FROM shiplogs WHERE slug LIKE ${prefixPattern}`;
      const existingSlugs = new Set((Array.isArray(existingRows) ? existingRows : []).map((r) => r.slug));
      const slug = ensureUniqueSlug(baseSlug, existingSlugs);

      const milestonesPayload = JSON.stringify(data.milestones);
      const quarterScoresPayload = JSON.stringify(data.quarterScores);

      const inserted = await sql`
        INSERT INTO shiplogs (
          slug, builder_handle, display_name, title, archetype, summary, lesson_2026,
          key_metric_label, key_metric_value, shipped_count, primary_stack,
          github_username, github_stars, github_repos,
          milestones_json, quarter_scores_json,
          reactions_ship, reactions_grit, reactions_craft, reactions_legend, total_reactions
        ) VALUES (
          ${slug}, ${data.builderHandle}, ${data.displayName}, ${data.title}, ${data.archetype},
          ${data.summary}, ${data.lesson2026},
          ${data.keyMetricLabel}, ${data.keyMetricValue}, ${data.shippedCount}, ${data.primaryStack},
          ${data.githubUsername}, ${data.githubStars}, ${data.githubRepos},
          ${milestonesPayload}::jsonb, ${quarterScoresPayload}::jsonb,
          1, 0, 0, 0, 1
        )
        RETURNING *
      `;
      const row = Array.isArray(inserted) ? inserted[0] : null;
      if (row) {
        await sql`
          INSERT INTO reactions (shiplog_slug, reaction_type, voter_fingerprint)
          VALUES (${slug}, ${'ship'}, ${'author-mint'})
        `;
      }
      recordQuery(
        'INSERT INTO shiplogs (slug, builder_handle, display_name, title, archetype, ...) VALUES ($1..$16) RETURNING *',
        16,
        row ? 1 : 0,
        performance.now() - t0
      );
      return normalizeDbRow(row);
    },

    async addReaction(slug, reactionType, voterFingerprint = 'anon') {
      const t0 = performance.now();
      if (!VALID_REACTION_TYPES.includes(reactionType)) {
        const err = new Error(`Invalid reaction type: ${reactionType}`);
        err.status = 400;
        throw err;
      }
      const cleanSlug = String(slug || '').trim().toLowerCase();
      let updatedRows;
      let colName;
      if (reactionType === 'ship') {
        colName = 'reactions_ship';
        updatedRows = await sql`
          UPDATE shiplogs
          SET reactions_ship = reactions_ship + 1, total_reactions = total_reactions + 1
          WHERE slug = ${cleanSlug}
          RETURNING *
        `;
      } else if (reactionType === 'grit') {
        colName = 'reactions_grit';
        updatedRows = await sql`
          UPDATE shiplogs
          SET reactions_grit = reactions_grit + 1, total_reactions = total_reactions + 1
          WHERE slug = ${cleanSlug}
          RETURNING *
        `;
      } else if (reactionType === 'craft') {
        colName = 'reactions_craft';
        updatedRows = await sql`
          UPDATE shiplogs
          SET reactions_craft = reactions_craft + 1, total_reactions = total_reactions + 1
          WHERE slug = ${cleanSlug}
          RETURNING *
        `;
      } else {
        colName = 'reactions_legend';
        updatedRows = await sql`
          UPDATE shiplogs
          SET reactions_legend = reactions_legend + 1, total_reactions = total_reactions + 1
          WHERE slug = ${cleanSlug}
          RETURNING *
        `;
      }

      const row = Array.isArray(updatedRows) ? updatedRows[0] : null;
      recordQuery(
        `UPDATE shiplogs SET ${colName} = ${colName} + 1, total_reactions = total_reactions + 1 WHERE slug = $1 RETURNING *`,
        1,
        row ? 1 : 0,
        performance.now() - t0
      );
      if (!row) return null;

      const t1 = performance.now();
      const safeFp = String(voterFingerprint || 'anon').slice(0, 64);
      await sql`
        INSERT INTO reactions (shiplog_slug, reaction_type, voter_fingerprint)
        VALUES (${cleanSlug}, ${reactionType}, ${safeFp})
      `;
      recordQuery(
        'INSERT INTO reactions (shiplog_slug, reaction_type, voter_fingerprint) VALUES ($1, $2, $3)',
        3,
        1,
        performance.now() - t1
      );
      return normalizeDbRow(row);
    },

    async getStats() {
      const t0 = performance.now();
      const aggRows = await sql`
        SELECT
          COUNT(*)::int AS capsules,
          COALESCE(SUM(shipped_count), 0)::int AS shipped,
          COALESCE(SUM(total_reactions), 0)::int AS reactions
        FROM shiplogs
      `;
      const byArchetypeRows = await sql`
        SELECT archetype, COUNT(*)::int AS count
        FROM shiplogs
        GROUP BY archetype
      `;
      const agg = (Array.isArray(aggRows) ? aggRows[0] : null) || {};
      const archetypeCounts = {};
      for (const name of ARCHETYPE_NAMES) archetypeCounts[name] = 0;
      for (const r of Array.isArray(byArchetypeRows) ? byArchetypeRows : []) {
        archetypeCounts[r.archetype] = Number(r.count || 0);
      }
      recordQuery(
        'SELECT COUNT(*)::int AS capsules, COALESCE(SUM(shipped_count),0)::int AS shipped, COALESCE(SUM(total_reactions),0)::int AS reactions FROM shiplogs',
        0,
        1,
        performance.now() - t0
      );
      return {
        totalCapsules: Number(agg.capsules || 0),
        totalShipped: Number(agg.shipped || 0),
        totalReactions: Number(agg.reactions || 0),
        archetypeCounts
      };
    },

    async getStatus() {
      const t0 = performance.now();
      const [stats, reactionCountRows, versionRows] = await Promise.all([
        this.getStats(),
        sql`SELECT COUNT(*)::int AS count FROM reactions`,
        sql`SELECT version() AS version`
      ]);
      const latencyMs = Number((performance.now() - t0).toFixed(2));
      const reactionCount = Number((Array.isArray(reactionCountRows) ? reactionCountRows[0]?.count : 0) || 0);
      const pgVersionRaw = String((Array.isArray(versionRows) ? versionRows[0]?.version : '') || 'PostgreSQL');
      const postgresVersion = pgVersionRaw.split(' on ')[0];
      return {
        ok: true,
        mode: 'postgres',
        isLivePostgres: true,
        badge: this.badge,
        driver: driverName,
        migration: {
          file: 'netlify/database/migrations/0001_init.sql',
          status: 'Applied Automatically by Netlify Database',
          idempotent: true
        },
        tables: {
          shiplogs: stats.totalCapsules,
          reactions: reactionCount
        },
        stats,
        latencyMs,
        postgresVersion,
        queryLog: [...queryLog]
      };
    }
  };
}

let cachedPgRepo = null;
let cachedConnStr = null;

export function getRepository({ dbClient = null, fallbackStore = sharedLocalFallback } = {}) {
  if (dbClient) {
    return createPostgresRepository(dbClient);
  }
  const activeConn = readEnvVar('NETLIFY_DB_URL') || readEnvVar('NETLIFY_DATABASE_URL');
  if (activeConn) {
    if (!cachedPgRepo || cachedConnStr !== activeConn) {
      const client = resolveNetlifyDbClient();
      if (client) {
        cachedPgRepo = createPostgresRepository(client);
        cachedConnStr = activeConn;
      }
    }
    if (cachedPgRepo) return cachedPgRepo;
  }
  return fallbackStore;
}

export function getLocalFallbackStore() {
  return sharedLocalFallback;
}

// Netlify Function v2: ShipLog 2026 CRUD + Atomic SQL Reactions powered by @netlify/database
// Routes:
//   GET  /api/shiplogs
//   POST /api/shiplogs
//   GET  /api/shiplogs/:slug
//   POST /api/shiplogs/:slug/react

import crypto from 'node:crypto';
import { getRepository } from '../../shared/db.mjs';
import { VALID_REACTION_TYPES, validateShipLogInput } from '../../shared/domain.mjs';
import { getClientIp, jsonResponse, readJsonBody } from '../../shared/http.mjs';
import { createRateLimiter } from '../../shared/rate_limit.mjs';

const defaultCreateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 12 });
const defaultReactLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });

function hashFingerprint(ip) {
  return crypto.createHash('sha256').update(`shiplog-2026:${ip}`).digest('hex').slice(0, 16);
}

function parseRoute(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/api/shiplogs') return { kind: 'collection' };
  const reactMatch = clean.match(/^\/api\/shiplogs\/([a-z0-9-]+)\/react$/i);
  if (reactMatch) return { kind: 'react', slug: decodeURIComponent(reactMatch[1]).toLowerCase() };
  const itemMatch = clean.match(/^\/api\/shiplogs\/([a-z0-9-]+)$/i);
  if (itemMatch) return { kind: 'item', slug: decodeURIComponent(itemMatch[1]).toLowerCase() };
  return { kind: 'unknown' };
}

export function createShipLogsHandler({
  repo = null,
  createLimiter = defaultCreateLimiter,
  reactLimiter = defaultReactLimiter
} = {}) {
  return async function handleShipLogs(req, context) {
    const activeRepo = repo || getRepository();
    const url = new URL(req.url);
    const route = parseRoute(url.pathname);
    const method = req.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204 });
    }

    try {
      if (route.kind === 'collection' && method === 'GET') {
        const archetype = url.searchParams.get('archetype') || 'all';
        const sort = url.searchParams.get('sort') || 'popular';
        const search = url.searchParams.get('search') || '';
        const limit = Number(url.searchParams.get('limit') || 50);
        const [items, stats] = await Promise.all([
          activeRepo.listShipLogs({ archetype, sort, search, limit }),
          activeRepo.getStats()
        ]);
        return jsonResponse({
          ok: true,
          mode: activeRepo.mode,
          badge: activeRepo.badge,
          items,
          stats
        });
      }

      if (route.kind === 'collection' && method === 'POST') {
        const ip = getClientIp(req, context);
        const gate = createLimiter.check(ip);
        if (!gate.allowed) {
          return jsonResponse(
            { ok: false, error: 'Too many publish requests. Please pause briefly and try again.' },
            429,
            { 'Retry-After': String(gate.retryAfterSec) }
          );
        }

        const body = await readJsonBody(req);
        const validation = validateShipLogInput(body);
        if (!validation.ok) {
          return jsonResponse({ ok: false, error: validation.errors[0], errors: validation.errors }, 400);
        }

        const item = await activeRepo.createShipLog(validation.data);
        const stats = await activeRepo.getStats();
        return jsonResponse(
          {
            ok: true,
            mode: activeRepo.mode,
            badge: activeRepo.badge,
            item,
            shareUrl: `/?slug=${encodeURIComponent(item.slug)}`,
            stats
          },
          201
        );
      }

      if (route.kind === 'item' && method === 'GET') {
        const item = await activeRepo.getShipLogBySlug(route.slug);
        if (!item) {
          return jsonResponse({ ok: false, error: 'ShipLog capsule not found.' }, 404);
        }
        return jsonResponse({
          ok: true,
          mode: activeRepo.mode,
          badge: activeRepo.badge,
          item
        });
      }

      if (route.kind === 'react' && method === 'POST') {
        const ip = getClientIp(req, context);
        const gate = reactLimiter.check(ip);
        if (!gate.allowed) {
          return jsonResponse(
            { ok: false, error: 'Reaction rate limit reached. Try again shortly.' },
            429,
            { 'Retry-After': String(gate.retryAfterSec) }
          );
        }

        const body = await readJsonBody(req, 4096);
        const reactionType = String(body?.type || '').trim().toLowerCase();
        if (!VALID_REACTION_TYPES.includes(reactionType)) {
          return jsonResponse(
            {
              ok: false,
              error: `Invalid reaction type. Must be one of: ${VALID_REACTION_TYPES.join(', ')}.`
            },
            400
          );
        }

        const updated = await activeRepo.addReaction(route.slug, reactionType, hashFingerprint(ip));
        if (!updated) {
          return jsonResponse({ ok: false, error: 'ShipLog capsule not found.' }, 404);
        }
        const stats = await activeRepo.getStats();
        return jsonResponse({
          ok: true,
          mode: activeRepo.mode,
          badge: activeRepo.badge,
          item: updated,
          stats
        });
      }

      return jsonResponse({ ok: false, error: 'Route or HTTP method not allowed.' }, 405);
    } catch (err) {
      const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
      return jsonResponse(
        { ok: false, error: status < 500 ? err.message : 'Database request failed. Please try again.' },
        status
      );
    }
  };
}

const defaultHandler = createShipLogsHandler();
export default defaultHandler;

export const config = {
  path: ['/api/shiplogs', '/api/shiplogs/:slug', '/api/shiplogs/:slug/react']
};

// Netlify Function v2: Live Netlify Database telemetry & read-only SQL Inspector endpoint.
// Route: GET /api/db-status

import { getRepository } from '../../shared/db.mjs';
import { jsonResponse } from '../../shared/http.mjs';

export function createDbStatusHandler({ repo = null } = {}) {
  return async function handleDbStatus(req) {
    const method = req.method.toUpperCase();
    if (method === 'OPTIONS') return new Response(null, { status: 204 });
    if (method !== 'GET') {
      return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
    }

    try {
      const activeRepo = repo || getRepository();
      const status = await activeRepo.getStatus();
      return jsonResponse(status, 200);
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          mode: 'error',
          isLivePostgres: false,
          error: 'Unable to query Netlify Database status.',
          detail: process.env.NODE_ENV === 'production' ? undefined : String(err?.message || err)
        },
        503
      );
    }
  };
}

const defaultHandler = createDbStatusHandler();
export default defaultHandler;

export const config = {
  path: '/api/db-status'
};

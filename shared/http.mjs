// Shared HTTP response helpers & strict security headers for Netlify Functions v2 and local server.

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store'
};

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extraHeaders
    }
  });
}

export async function readJsonBody(req, maxBytes = 64 * 1024) {
  const raw = await req.text();
  if (raw.length > maxBytes) {
    const err = new Error('Payload too large.');
    err.status = 413;
    throw err;
  }
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON payload.');
    err.status = 400;
    throw err;
  }
}

export function getClientIp(req, context) {
  if (context?.ip) return String(context.ip);
  const xnf = req.headers.get('x-nf-client-connection-ip');
  if (xnf) return xnf.trim();
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return '127.0.0.1';
}

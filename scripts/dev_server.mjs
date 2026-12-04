// Zero-dependency local development & QA HTTP server for ShipLog 2026.
// Serves dist/ with Netlify-matching security headers and invokes the exact Netlify Functions v2 handlers.

import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import handleDbStatus from '../netlify/functions/db-status.mjs';
import handleShipLogs from '../netlify/functions/shiplogs.mjs';
import { buildProject } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.sql': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

const STATIC_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://api.github.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
};

async function readNodeRequestBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function sendWebResponse(res, webRes) {
  const headersObj = {};
  webRes.headers.forEach((value, key) => {
    headersObj[key] = value;
  });
  res.writeHead(webRes.status, headersObj);
  if (webRes.status === 204 || !webRes.body) {
    res.end();
    return;
  }
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.end(buf);
}

export async function startDevServer({ port = Number(process.env.PORT || 4173), host = '127.0.0.1', rebuild = true } = {}) {
  if (rebuild) {
    await buildProject();
  }

  const server = http.createServer(async (req, res) => {
    try {
      const origin = `http://${req.headers.host || `${host}:${port}`}`;
      const url = new URL(req.url || '/', origin);
      const pathname = url.pathname;

      if (pathname === '/api/db-status' || pathname === '/api/shiplogs' || pathname.startsWith('/api/shiplogs/')) {
        const body = await readNodeRequestBody(req);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (Array.isArray(v)) headers.set(k, v.join(', '));
          else if (typeof v === 'string') headers.set(k, v);
        }
        const webReq = new Request(url.toString(), {
          method: req.method,
          headers,
          body: body && body.length > 0 ? body : undefined
        });
        const context = { ip: req.socket.remoteAddress || '127.0.0.1' };
        const webRes = pathname === '/api/db-status'
          ? await handleDbStatus(webReq, context)
          : await handleShipLogs(webReq, context);
        await sendWebResponse(res, webRes);
        return;
      }

      // Resolve static file safely inside distDir
      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, normalized);

      if (!filePath.startsWith(distDir)) {
        res.writeHead(403, STATIC_SECURITY_HEADERS);
        res.end('Forbidden');
        return;
      }

      let data;
      try {
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }
        data = await fs.readFile(filePath);
      } catch {
        // Fallback to index.html only for non-asset SPA routes
        if (!path.extname(filePath)) {
          filePath = path.join(distDir, 'index.html');
          data = await fs.readFile(filePath);
        } else {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...STATIC_SECURITY_HEADERS });
          res.end('Not found');
          return;
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
        ...STATIC_SECURITY_HEADERS
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', ...STATIC_SECURITY_HEADERS });
      res.end(JSON.stringify({ ok: false, error: 'Internal server error', detail: String(err?.message || err) }));
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  const baseUrl = `http://${host}:${actualPort}`;
  return {
    server,
    port: actualPort,
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    }
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { baseUrl } = await startDevServer();
  console.log(`[dev] ShipLog 2026 running at ${baseUrl}`);
}

// Real Headless Chrome (--headless=new) Visual QA & Interactive E2E Harness for ShipLog 2026.
// Zero external dependencies — speaks raw Chrome DevTools Protocol (CDP) via Node 24 built-in WebSocket.
// Verifies 0 console errors, 0 page errors, 0 failed requests, 0px overflow on Desktop (1440x900) & Mobile (390x844),
// tests live UI flows (Story View, SQL Reactions, Mint Builder Publish, SQL Inspector Drawer, 1200x630 Canvas PNG),
// and saves verified screenshots into qa-screenshots/.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDevServer } from './dev_server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'qa-screenshots');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function findFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

async function waitForCdpEndpoint(port, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome still booting
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for Headless Chrome CDP on port ${port}`);
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();

    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej, method });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        on(event, fn) {
          if (!listeners.has(event)) listeners.set(event, []);
          listeners.get(event).push(fn);
        },
        close() {
          ws.close();
        }
      });
    });

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(`CDP ${msg.error.message}`));
        else res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runVisualQa() {
  await fs.mkdir(outDir, { recursive: true });
  const srv = await startDevServer({ port: 0, rebuild: true });
  const cdpPort = await findFreePort();
  const tmpProfile = await fs.mkdtemp(path.join(os.tmpdir(), 'shiplog-qa-chrome-'));

  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${tmpProfile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=1440,900',
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  let cdp = null;
  try {
    const wsUrl = await waitForCdpEndpoint(cdpPort);
    cdp = await createCdpClient(wsUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Log.enable');

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push(p.args.map((a) => a.value ?? a.description).join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unhandled exception');
    });
    cdp.on('Log.entryAdded', (p) => {
      if (p.entry?.level === 'error') {
        consoleErrors.push(`[Log] ${p.entry.text}`);
      }
    });
    cdp.on('Network.loadingFailed', (p) => {
      if (!p.canceled) {
        failedRequests.push(`Failed: ${p.errorText} (${p.type})`);
      }
    });
    cdp.on('Network.responseReceived', (p) => {
      if (p.response.status >= 400) {
        failedRequests.push(`HTTP ${p.response.status}: ${p.response.url}`);
      }
    });

    const evalJs = async (expression) => {
      const res = await cdp.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      }
      return res.result?.value;
    };

    const setViewport = async (width, height, mobile = false) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: mobile ? 2 : 1,
        mobile
      });
      await sleep(250);
    };

    const capturePng = async (filename, { fullPage = false } = {}) => {
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: fullPage,
        fromSurface: true
      });
      const dest = path.join(outDir, filename);
      await fs.writeFile(dest, Buffer.from(data, 'base64'));
      return dest;
    };

    const assertZeroOverflow = async (label) => {
      const metrics = await evalJs(`(() => {
        const vw = window.innerWidth;
        const culprits = [];
        for (const el of document.querySelectorAll('h1, h2, h3, p, button, input, select, article, section, aside, .input-prefix-wrap')) {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > vw + 1.5) {
            culprits.push(el.tagName + (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.') + ' right=' + r.right.toFixed(1) + ' > ' + vw);
          }
        }
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          innerWidth: vw,
          culprits: culprits.slice(0, 5)
        };
      })()`);
      assert.ok(
        metrics.scrollWidth <= metrics.clientWidth,
        `[${label}] Horizontal overflow: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`
      );
      assert.equal(
        metrics.culprits.length,
        0,
        `[${label}] Visual right-edge clipping detected:\n${metrics.culprits.join('\n')}`
      );
    };

    // 1. Desktop 1440x900 — Hero & Community Almanac Gallery
    await setViewport(1440, 900, false);
    await cdp.send('Page.navigate', { url: srv.baseUrl });
    await sleep(1600);
    await evalJs(`document.fonts && document.fonts.ready`);
    await sleep(300);

    const cardCount = await evalJs(`document.querySelectorAll('#gallery-grid .almanac-card').length`);
    assert.equal(cardCount, 4, 'Should render all 4 curated 2026 Almanac cards');
    await assertZeroOverflow('Desktop Almanac');
    const shot1 = await capturePng('01_desktop_almanac_1440x900.png');
    console.log('  CAPTURED', path.basename(shot1));

    // 2. Open Interactive 4-Chapter Story View + Click Live Foil Stamp Reaction
    await evalJs(`document.querySelector('[data-open-slug="linh-tran-first-1k-users"]').click()`);
    await sleep(500);
    const beforeStamp = await evalJs(`document.querySelector('[data-story-react="ship"] .stamp-count').textContent`);
    await evalJs(`document.querySelector('[data-story-react="ship"]').click()`);
    await sleep(500);
    const afterStamp = await evalJs(`document.querySelector('[data-story-react="ship"] .stamp-count').textContent`);
    assert.equal(Number(afterStamp), Number(beforeStamp) + 1, 'Foil stamp click must increment reaction count');
    await assertZeroOverflow('Desktop Story Chapter I');
    const shot2 = await capturePng('02_desktop_story_reactions_1440x900.png');
    console.log('  CAPTURED', path.basename(shot2));

    // 3. Chapter II: Q1–Q4 Constellation Arc & Milestone Timeline
    await evalJs(`document.querySelector('.chapter-pill[data-chapter="1"]').click()`);
    await sleep(350);
    await assertZeroOverflow('Desktop Story Chapter II');
    const shot3 = await capturePng('03_desktop_story_arc_1440x900.png');
    console.log('  CAPTURED', path.basename(shot3));

    // 4. Chapter IV: Extract exact 1200x630 Foil-Stamped Yearbook Poster PNG from Canvas 2D
    await evalJs(`document.querySelector('.chapter-pill[data-chapter="3"]').click()`);
    await sleep(500);
    const posterInfo = await evalJs(`(() => {
      const c = document.getElementById('yearbook-poster-canvas');
      return c ? { width: c.width, height: c.height, dataUrl: c.toDataURL('image/png') } : null;
    })()`);
    assert.ok(posterInfo, 'Yearbook poster canvas must exist in Chapter IV');
    assert.equal(posterInfo.width, 1200);
    assert.equal(posterInfo.height, 630);
    const posterB64 = posterInfo.dataUrl.replace(/^data:image\/png;base64,/, '');
    const posterDest = path.join(outDir, '06_exported_yearbook_poster_1200x630.png');
    await fs.writeFile(posterDest, Buffer.from(posterB64, 'base64'));
    console.log('  CAPTURED', path.basename(posterDest), '(1200x630 PNG)');

    // 5. Switch to Mint Builder Studio -> Load Sample Draft -> Inspect Live Foil Preview -> Publish Custom ShipLog!
    await evalJs(`document.getElementById('tab-create').click()`);
    await sleep(350);
    await evalJs(`document.getElementById('load-sample-draft-btn').click()`);
    await sleep(350);
    await assertZeroOverflow('Desktop Mint Builder');
    const shot4 = await capturePng('04_desktop_mint_builder_1440x900.png');
    console.log('  CAPTURED', path.basename(shot4));

    // Actually submit the custom ShipLog to verify full POST /api/shiplogs + URL ?slug= flow
    await evalJs(`document.getElementById('mint-form').requestSubmit()`);
    await sleep(700);
    const currentUrl = await evalJs(`window.location.href`);
    assert.ok(currentUrl.includes('?slug=nadia-okafor-'), `Expected shareable slug URL, got ${currentUrl}`);

    // 6. Open Live NETLIFY DATABASE · SQL INSPECTOR Drawer + expand 0001_init.sql schema
    await evalJs(`document.getElementById('open-inspector-btn').click()`);
    await sleep(500);
    await evalJs(`document.getElementById('toggle-schema-btn').click()`);
    await sleep(450);
    const inspectorCounts = await evalJs(`({
      shiplogs: document.getElementById('drawer-shiplogs-count').textContent,
      reactions: document.getElementById('drawer-reactions-count').textContent,
      queries: document.querySelectorAll('#drawer-query-log .query-log-item').length
    })`);
    assert.equal(Number(inspectorCounts.shiplogs), 5, 'SQL Inspector must show 5 live shiplogs rows after publish');
    assert.ok(Number(inspectorCounts.reactions) >= 10, 'SQL Inspector must show incremented reactions ledger rows');
    assert.ok(inspectorCounts.queries >= 3, 'SQL Inspector must display live parameterized SQL log');
    const shot5 = await capturePng('05_desktop_sql_inspector_1440x900.png');
    console.log('  CAPTURED', path.basename(shot5));

    // Close drawer and check Mobile 390x844 layout on Almanac Gallery
    await evalJs(`document.getElementById('close-inspector-btn').click()`);
    await sleep(200);
    await evalJs(`document.getElementById('tab-gallery').click()`);
    await sleep(350);
    await setViewport(390, 844, true);
    await evalJs(`window.scrollTo(0, 0)`);
    await sleep(400);
    await assertZeroOverflow('Mobile 390x844 Almanac');
    const shot7 = await capturePng('07_mobile_almanac_390x844.png');
    console.log('  CAPTURED', path.basename(shot7));

    // Final Zero-Error Gates
    assert.equal(consoleErrors.length, 0, `Console errors detected:\n${consoleErrors.join('\n')}`);
    assert.equal(pageErrors.length, 0, `Page errors detected:\n${pageErrors.join('\n')}`);
    assert.equal(failedRequests.length, 0, `Failed network requests detected:\n${failedRequests.join('\n')}`);

    console.log('\n[QA PASS] 0 console errors · 0 page errors · 0 failed requests · 0px overflow (Desktop 1440x900 & Mobile 390x844)');
    console.log(`[QA PASS] Verified live publish URL: ${currentUrl}`);
    console.log(`[QA PASS] SQL Inspector counts: shiplogs=${inspectorCounts.shiplogs}, reactions=${inspectorCounts.reactions}, queries=${inspectorCounts.queries}\n`);
  } finally {
    if (cdp) {
      try { cdp.close(); } catch { /* noop */ }
    }
    try { chrome.kill('SIGTERM'); } catch { /* noop */ }
    await srv.close();
    await sleep(400);
    await fs.rm(tmpProfile, { recursive: true, force: true }).catch(() => {});
  }
}

runVisualQa().catch((err) => {
  console.error('\n[QA FAIL]', err);
  process.exit(1);
});

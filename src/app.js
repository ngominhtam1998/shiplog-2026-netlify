// ShipLog 2026 — Interactive Midnight Almanac Client (Pure Vanilla ES Modules, Zero Framework Bloat)
// Connects directly to Netlify Functions v2 (/api/shiplogs, /api/shiplogs/:slug/react, /api/db-status)
// powered by @netlify/database.

import { renderYearbookPoster } from './poster.js';
import {
  ARCHETYPES,
  REACTION_META,
  VALID_QUARTERS,
  computeQuarterScores,
  formatMarkdownRecap,
  parseGitHubProfileData
} from './shared/domain.mjs';

const state = {
  view: 'gallery',
  items: [],
  stats: null,
  dbStatus: null,
  filterArchetype: 'all',
  sort: 'popular',
  search: '',
  activeLog: null,
  activeChapter: 0,
  showAllChapters: false,
  bumpedMap: new Set(),
  draftMilestones: [
    { quarter: 'Q1', title: '', detail: '', impact: '' },
    { quarter: 'Q2', title: '', detail: '', impact: '' },
    { quarter: 'Q4', title: '', detail: '', impact: '' }
  ],
  draftGithubMeta: { username: '', stars: 0, repos: 0 },
  schemaSqlCache: ''
};

// Safe DOM escaping helper for dynamic template strings
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getArchetypeMeta(name) {
  return ARCHETYPES.find((a) => a.id === name) || ARCHETYPES[0];
}

// Element references
const els = {
  heroPlate: document.querySelector('.hero-plate'),
  brandHomeBtn: document.getElementById('brand-home-btn'),
  headerMintBtn: document.getElementById('header-mint-btn'),
  openInspectorBtn: document.getElementById('open-inspector-btn'),
  navSqlBtn: document.getElementById('nav-sql-btn'),
  footerSqlBtn: document.getElementById('footer-sql-btn'),
  dbPillLabel: document.getElementById('db-pill-label'),
  dbPillMs: document.getElementById('db-pill-ms'),
  heroMigrationChip: document.getElementById('hero-migration-chip'),

  statCapsules: document.getElementById('stat-capsules'),
  statShipped: document.getElementById('stat-shipped'),
  statReactions: document.getElementById('stat-reactions'),
  statLatency: document.getElementById('stat-latency'),

  heroHydrateForm: document.getElementById('hero-hydrate-form'),
  heroGithubInput: document.getElementById('hero-github-input'),
  heroHydrateBtn: document.getElementById('hero-hydrate-btn'),
  heroCustomBtn: document.getElementById('hero-custom-btn'),
  heroHydrateStatus: document.getElementById('hero-hydrate-status'),

  toastBanner: document.getElementById('toast-banner'),

  tabs: {
    gallery: document.getElementById('tab-gallery'),
    story: document.getElementById('tab-story'),
    create: document.getElementById('tab-create')
  },
  panels: {
    gallery: document.getElementById('panel-gallery'),
    story: document.getElementById('panel-story'),
    create: document.getElementById('panel-create')
  },

  archetypeFilters: document.getElementById('archetype-filters'),
  gallerySearch: document.getElementById('gallery-search'),
  gallerySort: document.getElementById('gallery-sort'),
  galleryGrid: document.getElementById('gallery-grid'),
  galleryEmpty: document.getElementById('gallery-empty'),
  emptyResetBtn: document.getElementById('empty-reset-btn'),

  storyBackBtn: document.getElementById('story-back-btn'),
  storyPermalinkText: document.getElementById('story-permalink-text'),
  copyLinkBtn: document.getElementById('copy-link-btn'),
  copyMdBtn: document.getElementById('copy-md-btn'),
  storyContent: document.getElementById('story-content'),
  storyTotalReactions: document.getElementById('story-total-reactions'),
  storyReactionButtons: document.getElementById('story-reaction-buttons'),
  chapterPills: [...document.querySelectorAll('.chapter-pill')],
  toggleAllChaptersBtn: document.getElementById('toggle-all-chapters-btn'),
  chapterFooterNav: document.getElementById('chapter-footer-nav'),
  chapPrevBtn: document.getElementById('chap-prev-btn'),
  chapNextBtn: document.getElementById('chap-next-btn'),
  chapProgressLabel: document.getElementById('chap-progress-label'),

  studioGithubInput: document.getElementById('studio-github-input'),
  studioHydrateBtn: document.getElementById('studio-hydrate-btn'),
  studioHydrateStatus: document.getElementById('studio-hydrate-status'),
  loadSampleDraftBtn: document.getElementById('load-sample-draft-btn'),

  mintForm: document.getElementById('mint-form'),
  fDisplayName: document.getElementById('f-display-name'),
  fHandle: document.getElementById('f-handle'),
  fTitle: document.getElementById('f-title'),
  fArchetype: document.getElementById('f-archetype'),
  fStack: document.getElementById('f-stack'),
  fMetricLabel: document.getElementById('f-metric-label'),
  fMetricValue: document.getElementById('f-metric-value'),
  fSummary: document.getElementById('f-summary'),
  fLesson: document.getElementById('f-lesson'),
  milestonesEditor: document.getElementById('milestones-editor'),
  addMilestoneBtn: document.getElementById('add-milestone-btn'),
  mintFormErrors: document.getElementById('mint-form-errors'),
  publishBtn: document.getElementById('publish-btn'),
  liveCardPreview: document.getElementById('live-card-preview'),

  sqlDrawer: document.getElementById('sql-drawer'),
  sqlDrawerBackdrop: document.getElementById('sql-drawer-backdrop'),
  closeInspectorBtn: document.getElementById('close-inspector-btn'),
  refreshDbBtn: document.getElementById('refresh-db-btn'),
  drawerStatusBanner: document.getElementById('drawer-status-banner'),
  drawerModeBadge: document.getElementById('drawer-mode-badge'),
  drawerShiplogsCount: document.getElementById('drawer-shiplogs-count'),
  drawerReactionsCount: document.getElementById('drawer-reactions-count'),
  drawerLatency: document.getElementById('drawer-latency'),
  drawerDriver: document.getElementById('drawer-driver'),
  drawerMigrationStatus: document.getElementById('drawer-migration-status'),
  drawerMigrationFile: document.getElementById('drawer-migration-file'),
  drawerPgVersion: document.getElementById('drawer-pg-version'),
  toggleSchemaBtn: document.getElementById('toggle-schema-btn'),
  schemaPreviewPre: document.getElementById('schema-preview-pre'),
  drawerQueryLog: document.getElementById('drawer-query-log')
};

let toastTimer = null;
function showToast(message, isError = false) {
  els.toastBanner.textContent = message;
  els.toastBanner.classList.toggle('is-error', isError);
  els.toastBanner.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toastBanner.hidden = true;
  }, 5500);
}

// ================= API CLIENT =================
async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Malformed server response.' }));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.errors = data.errors;
    throw err;
  }
  return data;
}

async function fetchDbStatus() {
  try {
    const status = await apiFetch('/api/db-status');
    state.dbStatus = status;
    renderDbTelemetry();
  } catch (err) {
    els.dbPillLabel.textContent = 'NETLIFY DATABASE · CHECKING';
    els.dbPillMs.textContent = '--ms';
  }
}

async function fetchAlmanac() {
  const params = new URLSearchParams();
  if (state.filterArchetype && state.filterArchetype !== 'all') {
    params.set('archetype', state.filterArchetype);
  }
  params.set('sort', state.sort);
  if (state.search.trim()) {
    params.set('search', state.search.trim());
  }
  const data = await apiFetch(`/api/shiplogs?${params.toString()}`);
  state.items = data.items || [];
  state.stats = data.stats || state.stats;
  if (!state.activeLog && state.items.length > 0) {
    state.activeLog = state.items[0];
  } else if (state.activeLog) {
    const fresh = state.items.find((x) => x.slug === state.activeLog.slug);
    if (fresh) state.activeLog = fresh;
  }
  renderStatsBar();
  renderArchetypeFilters();
  renderGallery();
}

async function fetchSingleLogBySlug(slug) {
  const data = await apiFetch(`/api/shiplogs/${encodeURIComponent(slug)}`);
  return data.item;
}

async function sendReaction(slug, type) {
  const key = `${slug}:${type}`;
  try {
    const data = await apiFetch(`/api/shiplogs/${encodeURIComponent(slug)}/react`, {
      method: 'POST',
      body: JSON.stringify({ type })
    });
    state.bumpedMap.add(key);
    state.stats = data.stats || state.stats;
    state.items = state.items.map((item) => (item.slug === slug ? data.item : item));
    if (state.activeLog && state.activeLog.slug === slug) {
      state.activeLog = data.item;
      renderStoryView();
    }
    renderStatsBar();
    renderGallery();
    fetchDbStatus();
  } catch (err) {
    showToast(err.message || 'Unable to record foil stamp right now.', true);
  }
}

// ================= VIEW SWITCHING & URL SYNC =================
function switchView(nextView, { pushSlug = null, clearSlug = false } = {}) {
  state.view = nextView;
  if (els.heroPlate) {
    els.heroPlate.hidden = nextView !== 'gallery';
  }
  for (const key of ['gallery', 'story', 'create']) {
    const active = key === nextView;
    els.tabs[key].classList.toggle('is-active', active);
    els.tabs[key].setAttribute('aria-selected', String(active));
    els.panels[key].hidden = !active;
  }

  const url = new URL(window.location.href);
  if (pushSlug) {
    url.searchParams.set('slug', pushSlug);
    window.history.pushState({ view: 'story', slug: pushSlug }, '', url);
  } else if (clearSlug && url.searchParams.has('slug')) {
    url.searchParams.delete('slug');
    window.history.pushState({ view: nextView }, '', url);
  }

  if (nextView === 'story') {
    if (!state.activeLog && state.items.length > 0) {
      state.activeLog = state.items[0];
    }
    renderStoryView();
  } else if (nextView === 'create') {
    renderLivePreview();
  }
}

function openStory(log, { updateUrl = true, chapter = 0 } = {}) {
  state.activeLog = log;
  state.activeChapter = chapter;
  switchView('story', { pushSlug: updateUrl ? log.slug : null });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ================= RENDERING: TELEMETRY & KPI =================
function renderStatsBar() {
  if (!state.stats) return;
  els.statCapsules.textContent = Number(state.stats.totalCapsules || 0).toLocaleString('en-US');
  els.statShipped.textContent = Number(state.stats.totalShipped || 0).toLocaleString('en-US');
  els.statReactions.textContent = Number(state.stats.totalReactions || 0).toLocaleString('en-US');
}

function renderDbTelemetry() {
  const s = state.dbStatus;
  if (!s) return;
  const isLocal = !s.isLivePostgres;
  els.openInspectorBtn.classList.toggle('is-local', isLocal);
  els.dbPillLabel.textContent = s.badge || (isLocal ? 'LOCAL SQL ADAPTER · DEV/QA' : 'NETLIFY DATABASE · LIVE POSTGRES');
  els.dbPillMs.textContent = `${s.latencyMs}ms`;
  els.statLatency.textContent = `${s.latencyMs}ms`;
  els.heroMigrationChip.textContent = isLocal ? '0001_init.sql · Verified' : '0001_init.sql · Live PG';

  if (s.stats) {
    state.stats = s.stats;
    renderStatsBar();
  }

  // Drawer contents
  els.drawerStatusBanner.classList.toggle('is-local', isLocal);
  els.drawerModeBadge.textContent = s.badge;
  els.drawerShiplogsCount.textContent = String(s.tables?.shiplogs ?? '--');
  els.drawerReactionsCount.textContent = String(s.tables?.reactions ?? '--');
  els.drawerLatency.textContent = `${s.latencyMs}ms`;
  els.drawerDriver.textContent = s.driver || '--';
  els.drawerMigrationFile.textContent = s.migration?.file || 'netlify/database/migrations/0001_init.sql';
  els.drawerMigrationStatus.textContent = s.migration?.status || 'Applied';
  els.drawerPgVersion.textContent = s.postgresVersion || '';

  const logs = s.queryLog || [];
  if (logs.length === 0) {
    els.drawerQueryLog.innerHTML = '<p class="mono-dim">Interact with the Almanac to stream live parameterized SQL statements.</p>';
  } else {
    els.drawerQueryLog.innerHTML = logs
      .map((entry) => {
        const timeStr = entry.at ? new Date(entry.at).toLocaleTimeString([], { hour12: false }) : '';
        return `
          <div class="query-log-item">
            <div class="query-log-meta">
              <span>${esc(timeStr)} · ${entry.rowCount} row(s) · ${entry.paramsCount} param(s)</span>
              <span>${entry.durationMs}ms</span>
            </div>
            <code class="query-log-sql">${esc(entry.sql)}</code>
          </div>
        `;
      })
      .join('');
  }
}

// ================= RENDERING: COMMUNITY ALMANAC GALLERY =================
function renderArchetypeFilters() {
  const counts = state.stats?.archetypeCounts || {};
  const total = state.stats?.totalCapsules ?? state.items.length;
  const pills = [
    { id: 'all', label: `All Capsules (${total})` },
    ...ARCHETYPES.map((a) => ({
      id: a.id,
      label: `${a.id} (${counts[a.id] || 0})`
    }))
  ];

  els.archetypeFilters.innerHTML = pills
    .map(
      (p) => `
      <button type="button" class="filter-pill ${state.filterArchetype === p.id ? 'is-active' : ''}" data-archetype="${esc(p.id)}">
        ${esc(p.label)}
      </button>
    `
    )
    .join('');
}

function buildCardMarkup(log, { isPreview = false } = {}) {
  const arch = getArchetypeMeta(log.archetype);
  const scores = log.quarterScores || computeQuarterScores(log.milestones || []);
  const maxQ = Math.max(1, ...scores);
  const topMilestones = (log.milestones || []).slice(0, 2);
  const reactions = log.reactions || { ship: 1, grit: 0, craft: 0, legend: 0 };

  return `
    <article class="almanac-card" data-slug="${esc(log.slug || 'preview')}">
      <div class="card-top-row">
        <span class="archetype-seal" style="--seal-accent: ${esc(arch.accent)}">
          <span>${esc(arch.code)}</span>
          <span>${esc(log.archetype)}</span>
        </span>
        <span class="card-metric-badge">
          <span class="card-metric-val">${esc(log.keyMetricValue)}</span>
          <span class="card-metric-lbl">${esc(log.keyMetricLabel)}</span>
        </span>
      </div>

      <div class="card-builder-line">
        <span class="card-builder-name">${esc(log.displayName)}</span>
        <span class="card-builder-handle">${esc(log.builderHandle)}</span>
        <span class="card-stack">${esc(log.primaryStack)}</span>
      </div>

      <h3 class="card-title">${esc(log.title)}</h3>
      <p class="card-summary">${esc(log.summary)}</p>

      <div class="quarter-strip" aria-label="Quarterly shipped density">
        ${VALID_QUARTERS.map((q, idx) => {
          const val = Number(scores[idx] || 0);
          const pct = Math.round((val / maxQ) * 100);
          return `
            <div class="q-col">
              <div class="q-col-top"><span>${q}</span><span>${val}</span></div>
              <div class="q-bar-track"><div class="q-bar-fill" style="width:${val > 0 ? Math.max(22, pct) : 0}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>

      <ul class="card-milestone-peek">
        ${topMilestones
          .map(
            (m) => `
            <li>
              <span class="q-tag">${esc(m.quarter)}</span>
              <span>${esc(m.title)}</span>
              <span class="milestone-impact-chip">${esc(m.impact)}</span>
            </li>
          `
          )
          .join('')}
      </ul>

      <div class="card-footer-row">
        <div class="mini-reactions">
          ${REACTION_META.map((r) => {
            const count = reactions[r.id] || 0;
            const bumped = !isPreview && state.bumpedMap.has(`${log.slug}:${r.id}`);
            return `
              <button
                type="button"
                class="mini-react-btn ${bumped ? 'is-bumped' : ''}"
                ${isPreview ? 'disabled' : `data-react-slug="${esc(log.slug)}" data-react-type="${r.id}"`}
                aria-label="${esc(r.label)} (${count})"
                title="${esc(r.label)}"
              >
                <span>${r.emoji}</span>
                <span>${count}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${
          isPreview
            ? '<span class="mono-dim">Live Preview</span>'
            : `<button type="button" class="btn btn-mini" data-open-slug="${esc(log.slug)}">Open 4-Chapter Story →</button>`
        }
      </div>
    </article>
  `;
}

function renderGallery() {
  if (state.items.length === 0) {
    els.galleryGrid.innerHTML = '';
    els.galleryEmpty.hidden = false;
    return;
  }
  els.galleryEmpty.hidden = true;
  els.galleryGrid.innerHTML = state.items.map((item) => buildCardMarkup(item)).join('');
}

// ================= RENDERING: 4-CHAPTER UNWRAPPED STORY =================
function buildConstellationArcSvg(scores) {
  const vals = scores && scores.length === 4 ? scores : [1, 1, 1, 1];
  const maxVal = Math.max(1, ...vals);
  const coords = vals.map((v, i) => ({
    q: `Q${i + 1}`,
    val: v,
    x: 110 + i * 240,
    y: 132 - (v / maxVal) * 84
  }));
  const polyPoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const colors = ['#FF6B6B', '#F5C451', '#FBBF24', '#34D399'];

  return `
    <svg viewBox="0 0 940 176" class="arc-svg" role="img" aria-label="2026 Q1 to Q4 momentum constellation chart">
      <defs>
        <linearGradient id="storyArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#FF6B6B" />
          <stop offset="50%" stop-color="#F5C451" />
          <stop offset="100%" stop-color="#34D399" />
        </linearGradient>
      </defs>
      <line x1="50" y1="48" x2="890" y2="48" stroke="rgba(245,196,81,0.12)" stroke-dasharray="4 4" />
      <line x1="50" y1="90" x2="890" y2="90" stroke="rgba(245,196,81,0.12)" stroke-dasharray="4 4" />
      <line x1="50" y1="132" x2="890" y2="132" stroke="rgba(245,196,81,0.22)" />
      <polyline points="${polyPoints}" fill="none" stroke="url(#storyArcGrad)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
      ${coords
        .map(
          (c, i) => `
          <g>
            <circle cx="${c.x}" cy="${c.y}" r="14" fill="${colors[i]}" opacity="0.16" />
            <circle cx="${c.x}" cy="${c.y}" r="7" fill="${colors[i]}" stroke="#0C1222" stroke-width="2.5" />
            <text x="${c.x}" y="${Math.max(24, c.y - 18)}" text-anchor="middle" fill="#FDE68A" font-family="JetBrains Mono, monospace" font-size="13" font-weight="600">${c.val} shipped</text>
            <text x="${c.x}" y="158" text-anchor="middle" fill="#C5CEDF" font-family="JetBrains Mono, monospace" font-size="13">${c.q} · 2026</text>
          </g>
        `
        )
        .join('')}
    </svg>
  `;
}

function renderChapterMarkup(log, chapterIdx) {
  const arch = getArchetypeMeta(log.archetype);

  if (chapterIdx === 0) {
    return `
      <div class="chapter-section">
        <p class="chapter-kicker">CHAPTER I · THE 2026 ARCHETYPE SEAL</p>
        <div class="story-hero-grid">
          <div>
            <span class="archetype-seal" style="--seal-accent: ${esc(arch.accent)}">
              <span>${esc(arch.code)}</span>
              <span>${esc(log.archetype)}</span>
            </span>
            <h2 class="story-headline">${esc(log.title)}</h2>
            <p class="story-lead">${esc(log.summary)}</p>
            <div class="story-meta-chips">
              <span class="meta-chip">${esc(log.displayName)} (${esc(log.builderHandle)})</span>
              <span class="meta-chip">${esc(log.primaryStack)}</span>
              <span class="meta-chip">${log.shippedCount} Shipped Milestones</span>
              ${
                log.githubUsername
                  ? `<span class="meta-chip">GitHub @${esc(log.githubUsername)} · ${Number(log.githubStars || 0).toLocaleString('en-US')}★</span>`
                  : ''
              }
            </div>
          </div>

          <div class="foil-seal-plate">
            <div class="foil-seal-ring">
              <span class="seal-metric-val">${esc(log.keyMetricValue)}</span>
              <span class="seal-metric-lbl">${esc(log.keyMetricLabel)}</span>
            </div>
            <strong>${esc(log.archetype)}</strong>
            <p class="seal-motto">“${esc(arch.motto)}”</p>
          </div>
        </div>
      </div>
    `;
  }

  if (chapterIdx === 1) {
    return `
      <div class="chapter-section">
        <p class="chapter-kicker">CHAPTER II · Q1 → Q4 CONSTELLATION ARC</p>
        <div class="arc-svg-box">
          ${buildConstellationArcSvg(log.quarterScores)}
        </div>
        <div class="milestone-timeline">
          ${(log.milestones || [])
            .map(
              (m) => `
              <div class="milestone-card">
                <div class="milestone-card-head">
                  <span class="q-tag">${esc(m.quarter)} · 2026</span>
                  <span class="milestone-impact-chip">${esc(m.impact)}</span>
                </div>
                <h3>${esc(m.title)}</h3>
                <p>${esc(m.detail)}</p>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  if (chapterIdx === 2) {
    const peakQuarterIdx = (log.quarterScores || [0, 0, 0, 0]).reduce(
      (best, val, idx, arr) => (val >= arr[best] ? idx : best),
      0
    );
    return `
      <div class="chapter-section">
        <p class="chapter-kicker">CHAPTER III · THE 2026 HARD-WON LESSON</p>
        <div class="lesson-plate">
          <blockquote class="lesson-quote">“${esc(log.lesson2026)}”</blockquote>
          <p class="lesson-attribution">— ${esc(log.displayName)} (${esc(log.builderHandle)}), archived permanently in Netlify Database</p>
        </div>

        <div class="lesson-stats-row">
          <div class="lesson-stat">
            <span class="mono-label">PEAK SHIPPING QUARTER</span>
            <div class="kpi-value kpi-gold">${VALID_QUARTERS[peakQuarterIdx]} 2026</div>
            <span class="kpi-label">Highest release momentum</span>
          </div>
          <div class="lesson-stat">
            <span class="mono-label">SIGNATURE OUTCOME</span>
            <div class="kpi-value kpi-mint">${esc(log.keyMetricValue)}</div>
            <span class="kpi-label">${esc(log.keyMetricLabel)}</span>
          </div>
          <div class="lesson-stat">
            <span class="mono-label">COMMUNITY APPLAUSE</span>
            <div class="kpi-value kpi-coral">${log.totalReactions}</div>
            <span class="kpi-label">SQL-persisted foil stamps</span>
          </div>
        </div>
      </div>
    `;
  }

  // Chapter IV: Poster Press & Export
  return `
    <div class="chapter-section">
      <p class="chapter-kicker">CHAPTER IV · FOIL PRESS & 1200×630 YEARBOOK POSTER</p>
      <div class="poster-stage">
        <div class="poster-frame">
          <canvas id="yearbook-poster-canvas" class="poster-canvas" width="1200" height="630" aria-label="1200 by 630 Foil-Stamped 2026 Yearbook Poster"></canvas>
        </div>
        <div class="poster-actions">
          <span class="submit-note">Pure HTML5 Canvas 2D · Exact <code>1200×630</code> social & OG yearbook export</span>
          <div style="display:flex;gap:0.6rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline" id="poster-copy-md-btn">Copy Markdown Recap</button>
            <button type="button" class="btn btn-foil" id="download-poster-btn">⬇ Download 1200×630 Poster PNG</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderStoryView() {
  const log = state.activeLog;
  if (!log) return;

  const sharePath = `/?slug=${encodeURIComponent(log.slug)}`;
  els.storyPermalinkText.textContent = sharePath;

  els.chapterPills.forEach((btn, idx) => {
    const active = !state.showAllChapters && state.activeChapter === idx;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  els.toggleAllChaptersBtn.setAttribute('aria-pressed', String(state.showAllChapters));
  els.toggleAllChaptersBtn.textContent = state.showAllChapters ? 'Single Chapter Mode' : 'Show All Chapters';

  if (state.showAllChapters) {
    els.storyContent.innerHTML = [0, 1, 2, 3].map((i) => renderChapterMarkup(log, i)).join('');
    els.chapterFooterNav.hidden = true;
  } else {
    els.storyContent.innerHTML = renderChapterMarkup(log, state.activeChapter);
    els.chapterFooterNav.hidden = false;
    const roman = ['I', 'II', 'III', 'IV'];
    els.chapProgressLabel.textContent = `Chapter ${roman[state.activeChapter]} of IV`;
    els.chapPrevBtn.disabled = state.activeChapter === 0;
    els.chapNextBtn.textContent = state.activeChapter === 3 ? 'Mint Your Own 2026 Log →' : 'Next Chapter →';
  }

  // Render 1200x630 Canvas whenever Chapter IV is in the DOM
  const canvas = document.getElementById('yearbook-poster-canvas');
  if (canvas) {
    const badgeLabel = state.dbStatus?.isLivePostgres
      ? 'NETLIFY DATABASE · LIVE POSTGRES'
      : 'POWERED BY NETLIFY DATABASE';
    renderYearbookPoster(canvas, log, badgeLabel);

    const downloadBtn = document.getElementById('download-poster-btn');
    downloadBtn?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.download = `shiplog-2026-${log.slug}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      showToast(`Exported 1200×630 Foil-Stamped Poster: shiplog-2026-${log.slug}.png`);
    });

    const mdBtn = document.getElementById('poster-copy-md-btn');
    mdBtn?.addEventListener('click', () => copyMarkdownRecap(log));
  }

  // Render Reaction Dock
  els.storyTotalReactions.textContent = `${log.totalReactions} stamp${log.totalReactions === 1 ? '' : 's'}`;
  els.storyReactionButtons.innerHTML = REACTION_META.map((r) => {
    const count = log.reactions?.[r.id] || 0;
    const bumped = state.bumpedMap.has(`${log.slug}:${r.id}`);
    return `
      <button type="button" class="foil-stamp-btn ${bumped ? 'is-bumped' : ''}" data-story-react="${r.id}">
        <span class="stamp-left">
          <span class="stamp-emoji" aria-hidden="true">${r.emoji}</span>
          <span class="stamp-name">${esc(r.label)}</span>
        </span>
        <span class="stamp-count">${count}</span>
      </button>
    `;
  }).join('');
}

async function copyTextSafe(text, okMsg) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast(okMsg);
  } catch {
    showToast('Clipboard blocked by browser — copy directly from the field.', true);
  }
}

function copyMarkdownRecap(log) {
  const md = formatMarkdownRecap(log, window.location.origin);
  copyTextSafe(md, 'Copied 2026 Markdown Year-End Recap to clipboard!');
}

// ================= GITHUB PUBLIC REST AUTO-HYDRATION =================
async function hydrateFromGitHub(rawUsername, statusEl) {
  const username = String(rawUsername || '').trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9-]/g, '');
  if (!username) {
    statusEl.textContent = 'Enter a public GitHub username first (e.g. torvalds or sindresorhus).';
    statusEl.classList.add('is-error');
    return;
  }

  statusEl.classList.remove('is-error');
  statusEl.textContent = `Hydrating @${username} from GitHub Public API...`;

  try {
    const headers = { Accept: 'application/vnd.github+json' };
    const [userRes, reposRes, eventsRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=30`, { headers }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=30`, { headers })
    ]);

    if (userRes.status === 404) {
      throw new Error(`GitHub user "@${username}" was not found.`);
    }
    if (userRes.status === 403) {
      throw new Error('GitHub public API rate limit hit for this IP — try again shortly or fill the custom builder below.');
    }
    if (!userRes.ok) {
      throw new Error(`GitHub API returned HTTP ${userRes.status}.`);
    }

    const user = await userRes.json();
    const repos = reposRes.ok ? await reposRes.json() : [];
    const events = eventsRes.ok ? await eventsRes.json() : [];

    const draft = parseGitHubProfileData(user, repos, events);
    applyDraftToStudio(draft);
    statusEl.textContent = `Hydrated @${draft.githubUsername} (${draft.githubRepos} repos, ${draft.githubStars.toLocaleString('en-US')}★) — review & publish!`;
    switchView('create', { clearSlug: true });
    showToast(`Auto-hydrated @${draft.githubUsername}'s 2026 footprint from GitHub. Customize or publish to Netlify Database!`);
  } catch (err) {
    statusEl.classList.add('is-error');
    statusEl.textContent = err.message || 'Unable to reach GitHub Public API.';
  }
}

function applyDraftToStudio(draft) {
  els.fDisplayName.value = draft.displayName || '';
  els.fHandle.value = draft.builderHandle || '';
  els.fTitle.value = draft.title || '';
  els.fArchetype.value = draft.archetype || ARCHETYPES[0].id;
  els.fStack.value = draft.primaryStack || '';
  els.fMetricLabel.value = draft.keyMetricLabel || '';
  els.fMetricValue.value = draft.keyMetricValue || '';
  els.fSummary.value = draft.summary || '';
  els.fLesson.value = draft.lesson2026 || '';
  state.draftGithubMeta = {
    username: draft.githubUsername || '',
    stars: Number(draft.githubStars || 0),
    repos: Number(draft.githubRepos || 0)
  };
  state.draftMilestones = (draft.milestones || []).slice(0, 6).map((m) => ({
    quarter: m.quarter || 'Q4',
    title: m.title || '',
    detail: m.detail || '',
    impact: m.impact || ''
  }));
  while (state.draftMilestones.length < 3) {
    state.draftMilestones.push({ quarter: 'Q4', title: '', detail: '', impact: '' });
  }
  renderMilestonesEditor();
  renderLivePreview();
}

function loadSampleDraft() {
  applyDraftToStudio({
    displayName: 'Nadia Okafor',
    builderHandle: '@nadiaokafor',
    title: 'Cut Cold-Start Latency 6x & Shipped Postgres Branching',
    archetype: 'Systems Architect',
    primaryStack: 'Node.js · PostgreSQL · WebAssembly',
    keyMetricLabel: 'P95 Latency Drop',
    keyMetricValue: '6.2x',
    summary: 'Re-architected our edge compute and Postgres query pipeline so every pull request tests against real schema migrations.',
    lesson2026: 'Observability beats intuition: putting a live SQL inspector inside the product made every developer care about indexes.',
    githubUsername: '',
    githubStars: 0,
    githubRepos: 0,
    milestones: [
      { quarter: 'Q1', title: 'Automated Idempotent SQL Migrations', detail: 'Replaced manual schema scripts with versioned 0001_init.sql migrations.', impact: '0 deploy drift incidents' },
      { quarter: 'Q2', title: 'Parameterized Query Audit', detail: 'Migrated every endpoint to tagged SQL template literals.', impact: '100% SQLi-safe queries' },
      { quarter: 'Q3', title: 'Live Canvas Export Engine', detail: 'Moved social card rendering from headless Chrome to client Canvas 2D.', impact: '$0 render infra cost' },
      { quarter: 'Q4', title: 'Public Year-End Telemetry Release', detail: 'Opened our 2026 performance ledger to 400+ community engineers.', impact: '6.2x faster p95' }
    ]
  });
  els.studioHydrateStatus.classList.remove('is-error');
  els.studioHydrateStatus.textContent = 'Loaded sample 2026 draft — edit freely or click Publish to 2026 Almanac!';
}

// ================= BUILDER FORM & LIVE PREVIEW =================
function renderArchetypeOptions() {
  els.fArchetype.innerHTML = ARCHETYPES.map(
    (a) => `<option value="${esc(a.id)}">${esc(a.id)} — ${esc(a.code)}</option>`
  ).join('');
}

function renderMilestonesEditor() {
  els.milestonesEditor.innerHTML = state.draftMilestones
    .map(
      (m, idx) => `
      <div class="milestone-row" data-m-idx="${idx}">
        <div class="milestone-row-top">
          <select data-m-field="quarter" aria-label="Milestone ${idx + 1} Quarter">
            ${VALID_QUARTERS.map((q) => `<option value="${q}" ${m.quarter === q ? 'selected' : ''}>${q}</option>`).join('')}
          </select>
          <input type="text" data-m-field="title" maxlength="80" placeholder="Milestone #${idx + 1} title (e.g. Shipped v2 Postgres ledger)" value="${esc(m.title)}" aria-label="Milestone ${idx + 1} Title" />
          <button type="button" class="btn btn-mini" data-remove-m="${idx}" ${state.draftMilestones.length <= 3 ? 'disabled' : ''} aria-label="Remove milestone ${idx + 1}">✕</button>
        </div>
        <div class="milestone-row-bottom">
          <input type="text" data-m-field="detail" maxlength="180" placeholder="What changed or shipped?" value="${esc(m.detail)}" aria-label="Milestone ${idx + 1} Detail" />
          <input type="text" data-m-field="impact" maxlength="48" placeholder="Impact (e.g. -60% latency)" value="${esc(m.impact)}" aria-label="Milestone ${idx + 1} Impact" />
        </div>
      </div>
    `
    )
    .join('');

  els.addMilestoneBtn.disabled = state.draftMilestones.length >= 6;
}

function collectDraftPayload() {
  const milestones = state.draftMilestones.map((m) => ({
    quarter: m.quarter,
    title: m.title.trim(),
    detail: m.detail.trim(),
    impact: m.impact.trim()
  }));
  return {
    displayName: els.fDisplayName.value.trim(),
    builderHandle: els.fHandle.value.trim(),
    title: els.fTitle.value.trim(),
    archetype: els.fArchetype.value,
    primaryStack: els.fStack.value.trim(),
    keyMetricLabel: els.fMetricLabel.value.trim(),
    keyMetricValue: els.fMetricValue.value.trim(),
    summary: els.fSummary.value.trim(),
    lesson2026: els.fLesson.value.trim(),
    githubUsername: state.draftGithubMeta.username || null,
    githubStars: state.draftGithubMeta.stars || 0,
    githubRepos: state.draftGithubMeta.repos || 0,
    milestones
  };
}

function renderLivePreview() {
  const draft = collectDraftPayload();
  const nonEmptyMilestones = draft.milestones.filter((m) => m.title);
  const previewLog = {
    slug: 'preview',
    displayName: draft.displayName || 'Your Name',
    builderHandle: draft.builderHandle ? (draft.builderHandle.startsWith('@') ? draft.builderHandle : `@${draft.builderHandle}`) : '@yourhandle',
    title: draft.title || 'Your 2026 ShipLog Headline',
    archetype: draft.archetype || ARCHETYPES[0].id,
    primaryStack: draft.primaryStack || 'JavaScript · PostgreSQL',
    keyMetricLabel: draft.keyMetricLabel || 'Milestones Shipped',
    keyMetricValue: draft.keyMetricValue || String(Math.max(3, nonEmptyMilestones.length)),
    summary: draft.summary || 'Your 2026 story preview appears live here before permanently archiving into Netlify Database.',
    milestones:
      nonEmptyMilestones.length > 0
        ? nonEmptyMilestones
        : [
            { quarter: 'Q1', title: 'Add your Q1 shipped milestone', impact: 'Impact metric' },
            { quarter: 'Q4', title: 'Add your Q4 year-end ship', impact: 'Shipped in 2026' }
          ],
    quarterScores: computeQuarterScores(nonEmptyMilestones.length > 0 ? nonEmptyMilestones : draft.milestones),
    reactions: { ship: 1, grit: 0, craft: 0, legend: 0 }
  };
  els.liveCardPreview.innerHTML = buildCardMarkup(previewLog, { isPreview: true });
}

async function handlePublishSubmit(e) {
  e.preventDefault();
  els.mintFormErrors.hidden = true;
  const payload = collectDraftPayload();
  els.publishBtn.disabled = true;
  els.publishBtn.textContent = 'Archiving to Netlify Database...';

  try {
    const res = await apiFetch('/api/shiplogs', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    state.stats = res.stats || state.stats;
    state.items = [res.item, ...state.items.filter((i) => i.slug !== res.item.slug)];
    renderStatsBar();
    renderArchetypeFilters();
    renderGallery();
    fetchDbStatus();

    openStory(res.item, { updateUrl: true, chapter: 0 });
    showToast(`✦ Published permanently to Netlify Database! Shareable URL: ${res.shareUrl}`);
  } catch (err) {
    const list = Array.isArray(err.errors) && err.errors.length > 0 ? err.errors : [err.message || 'Validation failed.'];
    els.mintFormErrors.innerHTML = list.map((msg) => `<div>• ${esc(msg)}</div>`).join('');
    els.mintFormErrors.hidden = false;
  } finally {
    els.publishBtn.disabled = false;
    els.publishBtn.textContent = '✦ Publish to 2026 Almanac';
  }
}

// ================= SQL INSPECTOR DRAWER =================
function openSqlDrawer() {
  els.sqlDrawer.hidden = false;
  els.sqlDrawerBackdrop.hidden = false;
  els.openInspectorBtn.setAttribute('aria-expanded', 'true');
  fetchDbStatus();
  els.closeInspectorBtn.focus();
}

function closeSqlDrawer() {
  els.sqlDrawer.hidden = true;
  els.sqlDrawerBackdrop.hidden = true;
  els.openInspectorBtn.setAttribute('aria-expanded', 'false');
}

async function toggleSchemaPreview() {
  if (!els.schemaPreviewPre.hidden) {
    els.schemaPreviewPre.hidden = true;
    els.toggleSchemaBtn.textContent = 'View 0001_init.sql Schema';
    return;
  }
  if (!state.schemaSqlCache) {
    try {
      const res = await fetch('/schema/0001_init.sql');
      state.schemaSqlCache = res.ok ? await res.text() : '-- Schema file unavailable.';
    } catch {
      state.schemaSqlCache = '-- Unable to load 0001_init.sql preview.';
    }
  }
  els.schemaPreviewPre.textContent = state.schemaSqlCache;
  els.schemaPreviewPre.hidden = false;
  els.toggleSchemaBtn.textContent = 'Hide 0001_init.sql Schema';
}

// ================= EVENT WIRING =================
function wireEvents() {
  els.brandHomeBtn.addEventListener('click', () => switchView('gallery', { clearSlug: true }));
  els.headerMintBtn.addEventListener('click', () => switchView('create', { clearSlug: true }));
  els.heroCustomBtn.addEventListener('click', () => switchView('create', { clearSlug: true }));

  els.openInspectorBtn.addEventListener('click', openSqlDrawer);
  els.navSqlBtn.addEventListener('click', openSqlDrawer);
  els.footerSqlBtn.addEventListener('click', openSqlDrawer);
  els.closeInspectorBtn.addEventListener('click', closeSqlDrawer);
  els.sqlDrawerBackdrop.addEventListener('click', closeSqlDrawer);
  els.refreshDbBtn.addEventListener('click', fetchDbStatus);
  els.toggleSchemaBtn.addEventListener('click', toggleSchemaPreview);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.sqlDrawer.hidden) {
      closeSqlDrawer();
    }
  });

  Object.entries(els.tabs).forEach(([view, btn]) => {
    btn.addEventListener('click', () => {
      if (view === 'story' && state.activeLog) {
        switchView('story', { pushSlug: state.activeLog.slug });
      } else {
        switchView(view, { clearSlug: view !== 'story' });
      }
    });
  });

  // Hero GitHub quick hydrate
  els.heroHydrateForm.addEventListener('submit', (e) => {
    e.preventDefault();
    hydrateFromGitHub(els.heroGithubInput.value, els.heroHydrateStatus);
  });

  // Studio GitHub hydrate
  els.studioHydrateBtn.addEventListener('click', () => {
    hydrateFromGitHub(els.studioGithubInput.value, els.studioHydrateStatus);
  });
  els.loadSampleDraftBtn.addEventListener('click', loadSampleDraft);

  // Gallery filters & sorting
  els.archetypeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-archetype]');
    if (!btn) return;
    state.filterArchetype = btn.dataset.archetype;
    fetchAlmanac();
  });

  els.gallerySort.addEventListener('change', () => {
    state.sort = els.gallerySort.value;
    fetchAlmanac();
  });

  let searchDebounce = null;
  els.gallerySearch.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.search = els.gallerySearch.value;
      fetchAlmanac();
    }, 180);
  });

  els.emptyResetBtn.addEventListener('click', () => {
    state.filterArchetype = 'all';
    state.search = '';
    els.gallerySearch.value = '';
    fetchAlmanac();
  });

  // Gallery card actions (react or open story)
  els.galleryGrid.addEventListener('click', (e) => {
    const reactBtn = e.target.closest('[data-react-slug]');
    if (reactBtn) {
      sendReaction(reactBtn.dataset.reactSlug, reactBtn.dataset.reactType);
      return;
    }
    const openBtn = e.target.closest('[data-open-slug]');
    if (openBtn) {
      const target = state.items.find((i) => i.slug === openBtn.dataset.openSlug);
      if (target) openStory(target);
    }
  });

  // Story view actions
  els.storyBackBtn.addEventListener('click', () => switchView('gallery', { clearSlug: true }));
  els.copyLinkBtn.addEventListener('click', () => {
    if (!state.activeLog) return;
    const fullUrl = `${window.location.origin}/?slug=${encodeURIComponent(state.activeLog.slug)}`;
    copyTextSafe(fullUrl, `Copied permanent shareable link: ${fullUrl}`);
  });
  els.copyMdBtn.addEventListener('click', () => {
    if (state.activeLog) copyMarkdownRecap(state.activeLog);
  });

  els.chapterPills.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.showAllChapters = false;
      state.activeChapter = Number(btn.dataset.chapter || 0);
      renderStoryView();
    });
  });

  els.toggleAllChaptersBtn.addEventListener('click', () => {
    state.showAllChapters = !state.showAllChapters;
    renderStoryView();
  });

  els.chapPrevBtn.addEventListener('click', () => {
    if (state.activeChapter > 0) {
      state.activeChapter -= 1;
      renderStoryView();
    }
  });

  els.chapNextBtn.addEventListener('click', () => {
    if (state.activeChapter < 3) {
      state.activeChapter += 1;
      renderStoryView();
    } else {
      switchView('create', { clearSlug: true });
    }
  });

  els.storyReactionButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-story-react]');
    if (!btn || !state.activeLog) return;
    sendReaction(state.activeLog.slug, btn.dataset.storyReact);
  });

  // Builder form dynamic milestones & live preview
  els.addMilestoneBtn.addEventListener('click', () => {
    if (state.draftMilestones.length >= 6) return;
    const nextQ = VALID_QUARTERS[Math.min(3, state.draftMilestones.length)];
    state.draftMilestones.push({ quarter: nextQ, title: '', detail: '', impact: '' });
    renderMilestonesEditor();
    renderLivePreview();
  });

  els.milestonesEditor.addEventListener('input', (e) => {
    const row = e.target.closest('[data-m-idx]');
    const field = e.target.dataset.mField;
    if (!row || !field) return;
    const idx = Number(row.dataset.mIdx);
    if (state.draftMilestones[idx]) {
      state.draftMilestones[idx][field] = e.target.value;
      renderLivePreview();
    }
  });

  els.milestonesEditor.addEventListener('change', (e) => {
    const row = e.target.closest('[data-m-idx]');
    const field = e.target.dataset.mField;
    if (!row || !field) return;
    const idx = Number(row.dataset.mIdx);
    if (state.draftMilestones[idx]) {
      state.draftMilestones[idx][field] = e.target.value;
      renderLivePreview();
    }
  });

  els.milestonesEditor.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-m]');
    if (!btn || state.draftMilestones.length <= 3) return;
    const idx = Number(btn.dataset.removeM);
    state.draftMilestones.splice(idx, 1);
    renderMilestonesEditor();
    renderLivePreview();
  });

  els.mintForm.addEventListener('input', renderLivePreview);
  els.mintForm.addEventListener('change', renderLivePreview);
  els.mintForm.addEventListener('submit', handlePublishSubmit);

  // Browser back/forward deep link handling
  window.addEventListener('popstate', async () => {
    const slug = new URL(window.location.href).searchParams.get('slug');
    if (slug) {
      try {
        const log = await fetchSingleLogBySlug(slug);
        openStory(log, { updateUrl: false, chapter: 0 });
      } catch {
        switchView('gallery', { clearSlug: true });
      }
    } else {
      switchView('gallery');
    }
  });
}

// ================= BOOT =================
async function init() {
  renderArchetypeOptions();
  renderMilestonesEditor();
  renderLivePreview();
  wireEvents();

  await Promise.all([fetchAlmanac(), fetchDbStatus()]);

  // Check permanent shareable deep-link `/?slug=<slug>`
  const slugParam = new URL(window.location.href).searchParams.get('slug');
  if (slugParam) {
    try {
      const log = await fetchSingleLogBySlug(slugParam);
      openStory(log, { updateUrl: false, chapter: 0 });
    } catch {
      showToast(`ShipLog capsule "${slugParam}" was not found in the 2026 Almanac.`, true);
    }
  }
}

init();

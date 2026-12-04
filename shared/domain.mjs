// ShipLog 2026 — Pure domain rules, validation, sanitization, GitHub parser, and archetype engine.
// Shared across Netlify Functions, local dev server, frontend, and test suite.

export const ARCHETYPES = [
  {
    id: 'Systems Architect',
    code: 'ARC-I',
    accent: '#F5C451',
    motto: 'Built foundations that never blinked under load.',
    description: 'Obsessed with invariants, migrations, latency budgets, and zero-downtime cutovers.'
  },
  {
    id: 'Midnight Shipper',
    code: 'ARC-II',
    accent: '#FF6B6B',
    motto: 'Turned quiet hours into relentless production velocity.',
    description: 'Lives in the deploy log — small diffs, rapid feedback loops, zero stale branches.'
  },
  {
    id: 'Open-Source Alchemist',
    code: 'ARC-III',
    accent: '#34D399',
    motto: 'Turned side-project sparks into shared developer leverage.',
    description: 'Stewards libraries, docs, PR reviews, and zero-dependency primitives for the commons.'
  },
  {
    id: 'Solo Founder',
    code: 'ARC-IV',
    accent: '#FBBF24',
    motto: 'Wore every hat from first wireframe to paying customer.',
    description: 'Ships product, design, support, and billing from one lean workbench.'
  },
  {
    id: 'Bug Hunter',
    code: 'ARC-V',
    accent: '#60A5FA',
    motto: 'Tracked down the ghosts everyone else learned to ignore.',
    description: 'Hardens edge cases, squashes race conditions, and leaves every test suite greener.'
  }
];

export const ARCHETYPE_NAMES = ARCHETYPES.map((a) => a.id);

export const REACTION_META = [
  { id: 'ship', emoji: '🚀', label: 'Shipped It', column: 'reactions_ship' },
  { id: 'grit', emoji: '🔥', label: 'Pure Grit', column: 'reactions_grit' },
  { id: 'craft', emoji: '✨', label: 'Clean Craft', column: 'reactions_craft' },
  { id: 'legend', emoji: '🏆', label: 'Legend', column: 'reactions_legend' }
];

export const VALID_REACTION_TYPES = REACTION_META.map((r) => r.id);
export const VALID_QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];

export function sanitizeText(value, maxLen = 200) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  // Strip script/style blocks completely before removing any remaining HTML tags
  text = text.replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ');
  text = text.replace(/<[^>]*>/g, ' ');
  // Remove javascript:/data: URI payloads and control characters
  text = text.replace(/javascript\s*:/gi, '');
  text = text.replace(/[\u0000-\u001F\u007F]/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > maxLen) {
    text = text.slice(0, maxLen).trim();
  }
  return text;
}

export function normalizeHandle(raw) {
  const cleaned = sanitizeText(raw, 40)
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 30);
  return cleaned ? `@${cleaned}` : '';
}

export function slugify(parts) {
  const joined = Array.isArray(parts) ? parts.join(' ') : String(parts || '');
  const base = joined
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 56)
    .replace(/-+$/, '');
  return base || 'shiplog-2026';
}

export function ensureUniqueSlug(baseSlug, existingSlugs) {
  const taken = existingSlugs instanceof Set ? existingSlugs : new Set(existingSlugs || []);
  const clean = slugify(baseSlug);
  if (!taken.has(clean)) return clean;
  for (let i = 2; i <= 9999; i += 1) {
    const candidate = `${clean.slice(0, 50)}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${clean.slice(0, 44)}-${Date.now().toString(36)}`;
}

export function computeQuarterScores(milestones) {
  const counts = [0, 0, 0, 0];
  for (const m of milestones || []) {
    const idx = VALID_QUARTERS.indexOf(m.quarter);
    if (idx >= 0) counts[idx] += 1;
  }
  return counts;
}

export function classifyArchetype({ milestones = [], githubStats = {}, primaryStack = '', title = '', summary = '' } = {}) {
  const corpus = [
    title,
    summary,
    primaryStack,
    ...milestones.map((m) => `${m.title || ''} ${m.detail || ''} ${m.impact || ''}`)
  ]
    .join(' ')
    .toLowerCase();

  const scores = {
    'Systems Architect': 0,
    'Midnight Shipper': 0,
    'Open-Source Alchemist': 0,
    'Solo Founder': 0,
    'Bug Hunter': 0
  };

  const bump = (name, keywords, weight = 2) => {
    for (const kw of keywords) {
      if (corpus.includes(kw)) scores[name] += weight;
    }
  };

  bump('Systems Architect', ['postgres', 'database', 'migration', 'architecture', 'rewrite', 'distributed', 'latency', 'partition', 'queue', 'ledger', 'infra', 'rust', 'go'], 3);
  bump('Midnight Shipper', ['deploy', 'shipped', 'release train', 'edge', 'velocity', 'sprint', 'ci/cd', 'weekly', 'streak', 'fast'], 3);
  bump('Open-Source Alchemist', ['open-source', 'open source', 'oss', 'library', 'package', 'npm', 'crate', 'contributor', 'pr', 'stars', 'cli', 'sdk', 'docs'], 3);
  bump('Solo Founder', ['saas', 'founder', 'indie', 'mrr', 'revenue', 'users', 'customers', 'launch', 'waitlist', 'pricing', 'startup', 'solo'], 3);
  bump('Bug Hunter', ['bug', 'fix', 'audit', 'security', 'fuzz', 'race condition', 'regression', 'incident', 'postmortem', 'debug', 'hardening', 'patch'], 3);

  const stars = Number(githubStats?.stars || 0);
  const repos = Number(githubStats?.repos || 0);
  if (stars >= 150) scores['Open-Source Alchemist'] += 5;
  else if (stars >= 30) scores['Open-Source Alchemist'] += 2;
  if (repos >= 20) scores['Midnight Shipper'] += 3;
  if (milestones.length >= 5) scores['Midnight Shipper'] += 2;

  let best = 'Midnight Shipper';
  let bestScore = -1;
  for (const name of ARCHETYPE_NAMES) {
    if (scores[name] > bestScore) {
      bestScore = scores[name];
      best = name;
    }
  }
  return bestScore > 0 ? best : 'Midnight Shipper';
}

export function validateShipLogInput(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Request payload must be a JSON object.'] };
  }

  const displayName = sanitizeText(raw.displayName ?? raw.display_name, 64);
  const builderHandle = normalizeHandle(raw.builderHandle ?? raw.builder_handle ?? displayName);
  const title = sanitizeText(raw.title, 96);
  const summary = sanitizeText(raw.summary, 280);
  const lesson2026 = sanitizeText(raw.lesson2026 ?? raw.lesson_2026, 240);
  const keyMetricLabel = sanitizeText(raw.keyMetricLabel ?? raw.key_metric_label, 42) || 'Milestones Shipped';
  const keyMetricValue = sanitizeText(raw.keyMetricValue ?? raw.key_metric_value, 24);
  const primaryStack = sanitizeText(raw.primaryStack ?? raw.primary_stack, 64) || 'JavaScript · SQL';
  const githubUsername = sanitizeText(raw.githubUsername ?? raw.github_username, 40)
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9-]/g, '') || null;
  const githubStars = Math.max(0, Math.min(9_999_999, Math.floor(Number(raw.githubStars ?? raw.github_stars ?? 0) || 0)));
  const githubRepos = Math.max(0, Math.min(99_999, Math.floor(Number(raw.githubRepos ?? raw.github_repos ?? 0) || 0)));

  if (displayName.length < 2) errors.push('Display name must be at least 2 characters.');
  if (!builderHandle || builderHandle.length < 2) errors.push('Builder handle is required.');
  if (title.length < 4) errors.push('Capsule title must be at least 4 characters.');
  if (summary.length < 12) errors.push('2026 summary must be at least 12 characters.');
  if (lesson2026.length < 8) errors.push('2026 lesson must be at least 8 characters.');

  const rawMilestones = Array.isArray(raw.milestones) ? raw.milestones : [];
  const milestones = [];
  for (const item of rawMilestones.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const quarter = VALID_QUARTERS.includes(String(item.quarter || '').toUpperCase())
      ? String(item.quarter).toUpperCase()
      : 'Q4';
    const mTitle = sanitizeText(item.title, 80);
    const mDetail = sanitizeText(item.detail, 180);
    const mImpact = sanitizeText(item.impact, 48) || 'Shipped in 2026';
    if (mTitle.length >= 2) {
      milestones.push({
        quarter,
        title: mTitle,
        detail: mDetail || 'Delivered to production in 2026.',
        impact: mImpact
      });
    }
  }

  if (milestones.length < 3 || milestones.length > 6) {
    errors.push('Provide between 3 and 6 shipped milestones across Q1–Q4.');
  }

  const rawArchetype = sanitizeText(raw.archetype, 40);
  const archetype = ARCHETYPE_NAMES.includes(rawArchetype)
    ? rawArchetype
    : classifyArchetype({
        milestones,
        githubStats: { stars: githubStars, repos: githubRepos },
        primaryStack,
        title,
        summary
      });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const quarterScores = computeQuarterScores(milestones);
  const finalMetricValue = keyMetricValue || String(milestones.length);

  return {
    ok: true,
    data: {
      displayName,
      builderHandle,
      title,
      archetype,
      summary,
      lesson2026,
      keyMetricLabel,
      keyMetricValue: finalMetricValue,
      shippedCount: milestones.length,
      primaryStack,
      githubUsername,
      githubStars,
      githubRepos,
      milestones,
      quarterScores
    }
  };
}

export function parseGitHubProfileData(user, repos = [], events = []) {
  if (!user || typeof user !== 'object' || !user.login) {
    throw new Error('GitHub user payload missing login.');
  }
  const username = sanitizeText(user.login, 40).replace(/[^a-zA-Z0-9-]/g, '');
  const displayName = sanitizeText(user.name || user.login, 64);
  const builderHandle = normalizeHandle(username);
  const repoList = Array.isArray(repos) ? repos.filter((r) => r && !r.fork) : [];
  const allRepos = repoList.length > 0 ? repoList : Array.isArray(repos) ? repos : [];

  const totalStars = allRepos.reduce((acc, r) => acc + (Number(r.stargazers_count) || 0), 0);
  const publicRepos = Math.max(Number(user.public_repos) || 0, allRepos.length);

  // Tally primary languages
  const langCount = new Map();
  for (const r of allRepos) {
    if (r.language) {
      langCount.set(r.language, (langCount.get(r.language) || 0) + 1);
    }
  }
  const topLanguages = [...langCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([lang]) => lang);
  const primaryStack = topLanguages.length > 0 ? topLanguages.join(' · ') : 'Open Web · Git';

  // Count 2026 push events if present
  const eventList = Array.isArray(events) ? events : [];
  const pushEvents2026 = eventList.filter(
    (e) => e && (e.type === 'PushEvent' || e.type === 'ReleaseEvent' || e.type === 'PullRequestEvent')
      && String(e.created_at || '').startsWith('2026')
  );
  const totalCommitsFromEvents = pushEvents2026.reduce(
    (acc, e) => acc + (Number(e.payload?.size) || (Array.isArray(e.payload?.commits) ? e.payload.commits.length : 1)),
    0
  );

  // Convert top repos (prioritizing 2026 pushed repos, then stars) into 4–5 Q1–Q4 milestones
  const sortedRepos = [...allRepos].sort((a, b) => {
    const a2026 = String(a.pushed_at || '').startsWith('2026') ? 1 : 0;
    const b2026 = String(b.pushed_at || '').startsWith('2026') ? 1 : 0;
    if (a2026 !== b2026) return b2026 - a2026;
    return (Number(b.stargazers_count) || 0) - (Number(a.stargazers_count) || 0);
  });

  const quarterFromDate = (iso, fallbackIdx) => {
    const d = new Date(iso || '');
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() === 2026) {
      const m = d.getUTCMonth();
      if (m <= 2) return 'Q1';
      if (m <= 5) return 'Q2';
      if (m <= 8) return 'Q3';
      return 'Q4';
    }
    return VALID_QUARTERS[fallbackIdx % 4];
  };

  const milestones = sortedRepos.slice(0, 4).map((repo, idx) => {
    const stars = Number(repo.stargazers_count) || 0;
    const lang = repo.language ? `${repo.language} · ` : '';
    return {
      quarter: quarterFromDate(repo.pushed_at || repo.updated_at, idx),
      title: sanitizeText(`Shipped ${repo.name}`, 80),
      detail: sanitizeText(
        repo.description || `Maintained and iterated on ${repo.name} (${repo.language || 'multi-language'}) across 2026.`,
        180
      ),
      impact: stars > 0 ? `${lang}${stars.toLocaleString('en-US')} ★` : `${lang}Public Repo`
    };
  });

  // Pad to minimum 3 milestones if user has fewer than 3 public repos
  const fallbackMilestones = [
    { quarter: 'Q1', title: 'Established 2026 Engineering Cadence', detail: 'Scoped public architecture goals and cleaned core repositories.', impact: `${publicRepos} public repos` },
    { quarter: 'Q2', title: 'Mid-Year Refactor & Tooling Pass', detail: 'Automated release workflows and tightened build performance.', impact: primaryStack },
    { quarter: 'Q4', title: '2026 Year-End Snapshot Archived', detail: 'Recorded annual open-source footprint permanently in ShipLog 2026.', impact: 'Archived in Postgres' }
  ];
  while (milestones.length < 3) {
    milestones.push(fallbackMilestones[milestones.length]);
  }

  // Sort milestones chronologically Q1 -> Q4
  milestones.sort((a, b) => VALID_QUARTERS.indexOf(a.quarter) - VALID_QUARTERS.indexOf(b.quarter));

  const title = sanitizeText(
    totalStars >= 100
      ? `${displayName}'s 2026 Open-Source ShipLog (${totalStars.toLocaleString('en-US')}★)`
      : `${displayName}'s 2026 Build Chronicle (${publicRepos} Repos)`,
    96
  );

  const summary = sanitizeText(
    user.bio
      ? `${user.bio} — Shipped across ${publicRepos} public repositories using ${primaryStack}.`
      : `Shipped across ${publicRepos} public repositories in ${primaryStack}, earning ${totalStars.toLocaleString('en-US')} community stars in 2026.`,
    280
  );

  const archetype = classifyArchetype({
    milestones,
    githubStats: { stars: totalStars, repos: publicRepos },
    primaryStack,
    title,
    summary
  });

  const keyMetricLabel = totalStars >= 25
    ? 'GitHub Stars'
    : totalCommitsFromEvents >= 5
      ? 'Recent 2026 Commits'
      : 'Public Repositories';
  const keyMetricValue = totalStars >= 25
    ? totalStars.toLocaleString('en-US')
    : totalCommitsFromEvents >= 5
      ? String(totalCommitsFromEvents)
      : String(publicRepos);

  return {
    displayName,
    builderHandle,
    title,
    archetype,
    summary,
    lesson2026: 'Consistency compounds faster than perfection — keep the commit log honest and the deploys small.',
    keyMetricLabel,
    keyMetricValue,
    primaryStack,
    githubUsername: username,
    githubStars: totalStars,
    githubRepos: publicRepos,
    milestones
  };
}

export function normalizeDbRow(row) {
  if (!row) return null;
  const parseJson = (val, fallback) => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try { return JSON.parse(val); } catch { return fallback; }
    }
    return fallback;
  };

  const milestones = parseJson(row.milestones_json ?? row.milestones, []);
  const quarterScores = parseJson(row.quarter_scores_json ?? row.quarterScores, computeQuarterScores(milestones));
  const reactions = {
    ship: Number(row.reactions_ship ?? row.reactions?.ship ?? 0),
    grit: Number(row.reactions_grit ?? row.reactions?.grit ?? 0),
    craft: Number(row.reactions_craft ?? row.reactions?.craft ?? 0),
    legend: Number(row.reactions_legend ?? row.reactions?.legend ?? 0)
  };
  const totalReactions = Number(
    row.total_reactions ?? row.totalReactions ?? (reactions.ship + reactions.grit + reactions.craft + reactions.legend)
  );

  return {
    id: Number(row.id ?? 0),
    slug: String(row.slug),
    builderHandle: String(row.builder_handle ?? row.builderHandle),
    displayName: String(row.display_name ?? row.displayName),
    title: String(row.title),
    archetype: String(row.archetype),
    summary: String(row.summary),
    lesson2026: String(row.lesson_2026 ?? row.lesson2026),
    keyMetricLabel: String(row.key_metric_label ?? row.keyMetricLabel),
    keyMetricValue: String(row.key_metric_value ?? row.keyMetricValue),
    shippedCount: Number(row.shipped_count ?? row.shippedCount ?? milestones.length),
    primaryStack: String(row.primary_stack ?? row.primaryStack ?? 'JavaScript'),
    githubUsername: row.github_username ?? row.githubUsername ?? null,
    githubStars: Number(row.github_stars ?? row.githubStars ?? 0),
    githubRepos: Number(row.github_repos ?? row.githubRepos ?? 0),
    milestones,
    quarterScores,
    reactions,
    totalReactions,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : (row.createdAt || new Date().toISOString())
  };
}

export function formatMarkdownRecap(log, originUrl = '') {
  const link = originUrl ? `${originUrl.replace(/\/$/, '')}/?slug=${encodeURIComponent(log.slug)}` : `/?slug=${encodeURIComponent(log.slug)}`;
  const lines = [
    `# ${log.title}`,
    `**${log.displayName}** (${log.builderHandle}) · **2026 Archetype:** \`${log.archetype}\` · **${log.keyMetricLabel}:** \`${log.keyMetricValue}\``,
    '',
    `> ${log.summary}`,
    '',
    '## 2026 Shipped Milestones',
    ...log.milestones.map((m) => `- **${m.quarter} — ${m.title}** (${m.impact}): ${m.detail}`),
    '',
    '## 2026 Hard-Won Lesson',
    `> "${log.lesson2026}"`,
    '',
    `---`,
    `Archived permanently in **ShipLog 2026** (Powered by Netlify Database): ${link}`
  ];
  return lines.join('\n');
}

export const SEED_SHIPLOGS = [
  {
    id: 1,
    slug: 'ada-chen-142-deploys',
    builder_handle: '@adachen',
    display_name: 'Ada Chen',
    title: 'Shipped 142 Deploys Across Edge & Postgres',
    archetype: 'Midnight Shipper',
    summary: 'Turned a sprawling monolith into a crisp weekly release train with zero Friday rollbacks and sub-60ms global API responses.',
    lesson_2026: 'Shipping small, boring diffs every Tuesday beats heroic midnight rewrites every single quarter.',
    key_metric_label: 'Production Deploys',
    key_metric_value: '142',
    shipped_count: 5,
    primary_stack: 'TypeScript · Postgres · Edge',
    github_username: 'adachen-dev',
    github_stars: 418,
    github_repos: 24,
    milestones_json: [
      { quarter: 'Q1', title: 'Automated Preview DB Branches', detail: 'Wired ephemeral Postgres preview databases for every pull request.', impact: '-74% QA regression rate' },
      { quarter: 'Q2', title: 'Edge Auth Gateway Cutover', detail: 'Moved session validation to edge middleware with strict CSP headers.', impact: '41ms global p95 latency' },
      { quarter: 'Q3', title: 'Zero-Bundle Checkout Rewrite', detail: 'Stripped 210KB of client dependencies into pure modular vanilla ESM.', impact: '+18% mobile conversion' },
      { quarter: 'Q4', title: 'Self-Healing Queue Replay CLI', detail: 'Built idempotent dead-letter replay tooling used by 6 product squads.', impact: '0 lost webhook events' },
      { quarter: 'Q4', title: 'Year-End Reliability Benchmark', detail: 'Published full 2026 uptime ledger with 99.98% availability across 142 ships.', impact: '99.98% annual uptime' }
    ],
    quarter_scores_json: [1, 1, 1, 2],
    reactions_ship: 48,
    reactions_grit: 29,
    reactions_craft: 36,
    reactions_legend: 19,
    total_reactions: 132,
    created_at: '2026-12-01T14:20:00.000Z'
  },
  {
    id: 2,
    slug: 'mateo-silva-core-rewrite',
    builder_handle: '@mateosilva',
    display_name: 'Mateo Silva',
    title: 'Zero-Downtime Core Rewrite in Production',
    archetype: 'Systems Architect',
    summary: 'Replaced a six-year-old billing ledger with dual-write Postgres verification while serving 38M live monthly transactions.',
    lesson_2026: 'Shadow-reading real production traffic reveals more edge cases in one hour than six weeks of synthetic benchmarks.',
    key_metric_label: 'Transactions Migrated',
    key_metric_value: '38.4M',
    shipped_count: 4,
    primary_stack: 'Go · PostgreSQL · WebSockets',
    github_username: 'mateo-systems',
    github_stars: 692,
    github_repos: 19,
    milestones_json: [
      { quarter: 'Q1', title: 'Deterministic Ledger Diff Harness', detail: 'Ran continuous shadow parity checks between legacy store and Postgres v16.', impact: '99.9999% row parity' },
      { quarter: 'Q2', title: 'Partitioned Audit Trail Schema', detail: 'Introduced monthly range partitioning and covering composite indexes.', impact: '11x faster range queries' },
      { quarter: 'Q3', title: 'Live Canary Traffic Cutover', detail: 'Shifted read/write primaries in 5% increments with automated rollback triggers.', impact: '0 seconds downtime' },
      { quarter: 'Q4', title: 'Open-Sourced Migration Playbook', detail: 'Documented dual-write invariants and lock-free backfill patterns.', impact: '2,400+ engineering reads' }
    ],
    quarter_scores_json: [1, 1, 1, 1],
    reactions_ship: 42,
    reactions_grit: 51,
    reactions_craft: 44,
    reactions_legend: 31,
    total_reactions: 168,
    created_at: '2026-12-02T09:45:00.000Z'
  },
  {
    id: 3,
    slug: 'linh-tran-first-1k-users',
    builder_handle: '@linhtran',
    display_name: 'Linh Tran',
    title: 'Indie SaaS From Sketchbook to First 1K Users',
    archetype: 'Solo Founder',
    summary: 'Built, priced, launched, and iterated a design-ops changelog studio solo — turning side-project curiosity into real recurring revenue.',
    lesson_2026: 'Talking to ten churned users taught me more product strategy than reading a hundred launch threads.',
    key_metric_label: 'Active Builders',
    key_metric_value: '1,084',
    shipped_count: 5,
    primary_stack: 'JavaScript · Canvas 2D · SQL',
    github_username: 'linhtran-studio',
    github_stars: 285,
    github_repos: 16,
    milestones_json: [
      { quarter: 'Q1', title: 'Shipped Public Waitlist & Interactive Demo', detail: 'Launched an instant no-signup sandbox so visitors felt value in 15 seconds.', impact: '340 early signups' },
      { quarter: 'Q2', title: 'First 50 Paying Teams', detail: 'Added team workspaces, custom domains, and automated release digests.', impact: '$2.4K MRR milestone' },
      { quarter: 'Q3', title: 'Canvas OG Card Press', detail: 'Built zero-server-cost shareable visual changelogs directly in HTML5 Canvas.', impact: '3.2x organic shares' },
      { quarter: 'Q4', title: 'Crossed 1,000 Active Makers', detail: 'Shipped API webhooks, CSV export, and darkroom editorial themes.', impact: '1,084 active users' },
      { quarter: 'Q4', title: 'Profitable Solo Year-End Close', detail: 'Kept infra lean on serverless functions + managed Postgres under $35/mo.', impact: '96% gross margin' }
    ],
    quarter_scores_json: [1, 1, 1, 2],
    reactions_ship: 64,
    reactions_grit: 47,
    reactions_craft: 39,
    reactions_legend: 41,
    total_reactions: 191,
    created_at: '2026-12-03T16:10:00.000Z'
  },
  {
    id: 4,
    slug: 'oss-maintainer-2026-arc',
    builder_handle: '@kuro-oss',
    display_name: 'Kenji Sato',
    title: 'Open-Source Maintainer — 2026 Release Arc',
    archetype: 'Open-Source Alchemist',
    summary: 'Stewarded three zero-dependency developer libraries through v4 major releases, 94 community PRs, and rock-solid documentation.',
    lesson_2026: 'Clear issue templates and reproducible minimal tests turn drive-by bug reports into lifelong contributors.',
    key_metric_label: 'Merged Community PRs',
    key_metric_value: '94',
    shipped_count: 4,
    primary_stack: 'Node.js · ESM · Rust',
    github_username: 'kuro-oss',
    github_stars: 1420,
    github_repos: 31,
    milestones_json: [
      { quarter: 'Q1', title: 'Pure ESM & Zero-Dep v4 Core', detail: 'Removed legacy CJS shims and slashed install footprint by 82%.', impact: '14KB unpacked size' },
      { quarter: 'Q2', title: 'First-Time Contributor Sprint', detail: 'Labeled 30 scoped starter issues and mentored 18 new OSS contributors.', impact: '18 first-time authors' },
      { quarter: 'Q3', title: 'Interactive Docs & Live Playground', detail: 'Shipped runnable browser examples verified by CI on every commit.', impact: '-58% support issues' },
      { quarter: 'Q4', title: '2026 LTS Release & Supply-Chain Provenance', detail: 'Enabled signed npm provenance and automated regression benchmarks.', impact: '1.4K GitHub stars' }
    ],
    quarter_scores_json: [1, 1, 1, 1],
    reactions_ship: 37,
    reactions_grit: 26,
    reactions_craft: 58,
    reactions_legend: 28,
    total_reactions: 149,
    created_at: '2026-12-04T08:30:00.000Z'
  }
];

export const SEED_REACTIONS = [
  { id: 1, shiplog_slug: 'ada-chen-142-deploys', reaction_type: 'ship', voter_fingerprint: 'seed-almanac-01', created_at: '2026-12-01T15:00:00.000Z' },
  { id: 2, shiplog_slug: 'ada-chen-142-deploys', reaction_type: 'craft', voter_fingerprint: 'seed-almanac-02', created_at: '2026-12-01T18:10:00.000Z' },
  { id: 3, shiplog_slug: 'mateo-silva-core-rewrite', reaction_type: 'grit', voter_fingerprint: 'seed-almanac-03', created_at: '2026-12-02T11:20:00.000Z' },
  { id: 4, shiplog_slug: 'mateo-silva-core-rewrite', reaction_type: 'legend', voter_fingerprint: 'seed-almanac-04', created_at: '2026-12-02T14:40:00.000Z' },
  { id: 5, shiplog_slug: 'linh-tran-first-1k-users', reaction_type: 'ship', voter_fingerprint: 'seed-almanac-05', created_at: '2026-12-03T17:05:00.000Z' },
  { id: 6, shiplog_slug: 'linh-tran-first-1k-users', reaction_type: 'legend', voter_fingerprint: 'seed-almanac-06', created_at: '2026-12-03T19:30:00.000Z' },
  { id: 7, shiplog_slug: 'oss-maintainer-2026-arc', reaction_type: 'craft', voter_fingerprint: 'seed-almanac-07', created_at: '2026-12-04T09:15:00.000Z' },
  { id: 8, shiplog_slug: 'oss-maintainer-2026-arc', reaction_type: 'ship', voter_fingerprint: 'seed-almanac-08', created_at: '2026-12-04T11:50:00.000Z' }
];

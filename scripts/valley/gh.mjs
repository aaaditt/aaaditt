// The workshop's data layer: everything the live cards read from GitHub, in one place.
// Factored out of the old build-stats / build-pulse / build-reel so each builder only draws.
//
//   live:  GITHUB_TOKEN=$(gh auth token) GH_LOGIN=aaaditt node scripts/build-city.mjs
//   mock:  node scripts/build-city.mjs --mock            (synthetic, offline, deterministic)
//          node scripts/build-city.mjs --mock cal.json   (old {start, levels, total, repos, langs} format)
import { readFileSync, existsSync } from 'node:fs';

export const LOGIN = process.env.GH_LOGIN || 'aaaditt';
export const TOKEN = process.env.GITHUB_TOKEN;
export const TZ = Number(process.env.TZ_OFFSET ?? 4);          // Dubai, UTC+4
export const TZ_LABEL = process.env.TZ_LABEL || 'gulf standard time';
export const MOCK = process.argv.includes('--mock');

/** The file given after --mock, if any (`--mock` alone means synthetic data). */
const mockFile = () => {
  const i = process.argv.indexOf('--mock');
  const f = process.argv[i + 1];
  return f && !f.startsWith('--') && existsSync(f) ? f : null;
};

/** `--name=value` from argv. */
export const arg = (name, fallback = null) =>
  process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;

// A small seeded PRNG so mock output is identical on every run.
export function rng(seed = 7) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- contributions + repos (GraphQL) ----------

const QUERY = `query($login:String!){
  user(login:$login){
    contributionsCollection{
      contributionCalendar{
        totalContributions
        weeks{ contributionDays{ date contributionCount } }
      }
    }
    repositories(first:100, ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC){
      totalCount
      nodes{ stargazerCount languages(first:12, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name color } } } }
    }
  }
}`;

async function liveContrib() {
  if (!TOKEN) {
    console.error('GITHUB_TOKEN is not set. Run with GITHUB_TOKEN=$(gh auth token), or pass --mock.');
    process.exit(1);
  }
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-readme-builder' },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
  });
  const j = await r.json();
  if (j.errors || !j.data || !j.data.user) {
    console.error('\nGitHub API rejected the request.');
    console.error(JSON.stringify(j.errors || j, null, 2));
    console.error('\nFix: create a classic PAT with the read:user scope, save it as a');
    console.error('repository secret named PROFILE_TOKEN, then re-run this workflow.\n');
    process.exit(1);
  }
  const u = j.data.user;
  const cal = u.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks.map(w => w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount })));
  const langTotals = new Map();
  let stars = 0;
  for (const repo of u.repositories.nodes) {
    stars += repo.stargazerCount;
    for (const e of repo.languages.edges) {
      const p = langTotals.get(e.node.name) || { size: 0, color: e.node.color };
      p.size += e.size; langTotals.set(e.node.name, p);
    }
  }
  return {
    weeks,
    days: weeks.flat(),
    total: cal.totalContributions,
    repos: u.repositories.totalCount,
    stars,
    langs: [...langTotals].map(([name, v]) => ({ name, size: v.size, color: v.color })).sort((a, b) => b.size - a.size),
  };
}

/** Group a flat day list into Sunday-first weeks, the way GitHub's calendar does. */
export function toWeeks(days) {
  const weeks = []; let wk = [];
  for (const d of days) {
    const wd = new Date(d.date + 'T00:00:00Z').getUTCDay();
    if (wd === 0 && wk.length) { weeks.push(wk); wk = []; }
    wk.push(d);
  }
  if (wk.length) weeks.push(wk);
  return weeks;
}

function mockContrib() {
  const f = mockFile();
  let days, total, repos, stars, langs;
  if (f) {
    const m = JSON.parse(readFileSync(f, 'utf8'));
    const start = new Date(m.start + 'T00:00:00Z');
    days = m.levels.map((l, i) => ({
      date: new Date(start.getTime() + i * 864e5).toISOString().slice(0, 10),
      count: [0, 1, 3, 6, 11][l],
    }));
    ({ total, repos, stars = 0, langs } = m);
  } else {
    // a believable year: quiet weekends, exam-season lulls, a couple of hackathon spikes
    const R = rng(22);
    const end = new Date(); end.setUTCHours(0, 0, 0, 0);
    const start = new Date(end.getTime() - 370 * 864e5);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());     // back to a Sunday
    days = [];
    for (let t = start.getTime(); t <= end.getTime(); t += 864e5) {
      const d = new Date(t), wd = d.getUTCDay(), m = d.getUTCMonth();
      const season = [0.7, 0.8, 0.9, 0.6, 0.4, 0.8, 1.0, 1.1, 0.9, 1.0, 1.2, 1.3][m];
      const p = (wd === 0 || wd === 6 ? 0.35 : 0.72) * season;
      let c = R() < p ? Math.ceil(R() * R() * 9 * season) : 0;
      if (R() < 0.012) c += 18 + Math.floor(R() * 20);
      days.push({ date: d.toISOString().slice(0, 10), count: c });
    }
    total = days.slice(-365).reduce((s, d) => s + d.count, 0);
    repos = 23; stars = 41;
    langs = [
      { name: 'TypeScript', size: 912000 }, { name: 'Python', size: 640000 },
      { name: 'JavaScript', size: 302000 }, { name: 'CSS', size: 121000 },
      { name: 'HTML', size: 64000 }, { name: 'Jupyter Notebook', size: 40000 }, { name: 'Shell', size: 9000 },
    ];
  }
  return { weeks: toWeeks(days), days, total, repos, stars, langs };
}

/** Contribution calendar + public repo stats. Live unless --mock. */
export const contributions = () => (MOCK ? mockContrib() : liveContrib());

// ---------- derived numbers ----------

/**
 * Streaks over a chronological day list. GitHub-style: an empty *today* doesn't break
 * the current streak (the day isn't over yet).
 */
export function streaks(days) {
  let best = 0, run = 0;
  for (const d of days) { if (d.count > 0) { run++; if (run > best) best = run; } else run = 0; }
  let cur = 0, i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  for (; i >= 0; i--) { if (days[i].count > 0) cur++; else break; }
  return { cur, best };
}

/** The busiest single day. */
export const busiest = days => days.reduce((b, d) => (d.count > (b?.count ?? 0) ? d : b), null);

/** Robust scale: the q-quantile of active days, so one huge day can't flatten the year. */
export function quantile(days, q = 0.9) {
  const nz = days.map(d => d.count).filter(c => c > 0).sort((a, b) => a - b);
  return Math.max(1, nz[Math.min(nz.length - 1, Math.floor(nz.length * q))] || 1);
}

/** 0..4 heat level against a scale. */
export const levelOf = (count, scale) => (count <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((count / scale) * 4))));

export const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** The last 12 calendar months present in `days`, oldest first. */
export function months(days) {
  const by = new Map();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(d);
  }
  return [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-12).map(([key, list]) => {
    const [y, m] = key.split('-').map(Number);
    return {
      key, year: y, month: m, label: MON[m - 1], days: list,
      total: list.reduce((s, d) => s + d.count, 0),
      active: list.filter(d => d.count > 0).length,
      peak: busiest(list),
    };
  });
}

// ---------- push events (REST) ----------

export const ago = iso => {
  const m = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  const d = Math.floor(m / 1440);
  return d === 1 ? 'yesterday' : `${d}d ago`;
};

function mockEvents() {
  const f = mockFile();
  if (f) return JSON.parse(readFileSync(f, 'utf8'));
  const R = rng(5), out = [];
  const repos = ['aaaditt/aadit-portfolio', 'aaaditt/ghost-fleet', 'aaaditt/groundtruth', 'aaaditt/aaaditt'];
  let t = Date.now() - 2 * 3600e3;
  for (let i = 0; i < 160; i++) {
    // evenings and late nights in Dubai, a few mornings
    const h = R() < 0.7 ? 19 + Math.floor(R() * 6) : 9 + Math.floor(R() * 8);
    const d = new Date(t); d.setUTCHours((h - TZ + 24) % 24, Math.floor(R() * 60));
    out.push({ type: 'PushEvent', created_at: d.toISOString(), repo: { name: repos[Math.floor(R() * R() * repos.length)] }, payload: { distinct_size: 1 + Math.floor(R() * 4) } });
    t -= (0.3 + R() * 1.6) * 864e5 / 2;
  }
  return out;
}

async function liveEvents() {
  const out = [];
  for (let page = 1; page <= 3; page++) {
    const r = await fetch(`https://api.github.com/users/${LOGIN}/events/public?per_page=100&page=${page}`,
      { headers: { 'User-Agent': 'profile-readme-builder', ...(TOKEN ? { Authorization: `bearer ${TOKEN}` } : {}) } });
    if (!r.ok) break;
    const j = await r.json();
    if (!Array.isArray(j) || !j.length) break;
    out.push(...j);
    if (j.length < 100) break;
  }
  return out;
}

/** Up to ~300 recent public events. Live unless --mock. */
export const events = () => (MOCK ? mockEvents() : liveEvents());

/** Commit rhythm from push events: per-hour totals (local TZ), best 4h window, last push, this week. */
export function analyse(ev) {
  const push = ev.filter(e => e.type === 'PushEvent');
  const hours = new Array(24).fill(0);
  const weekAgo = Date.now() - 7 * 864e5;
  let weekCommits = 0; const weekRepos = new Set();
  for (const e of push) {
    const n = e.payload?.distinct_size ?? e.payload?.size ?? 1;
    const t = new Date(e.created_at);
    hours[(t.getUTCHours() + TZ + 24) % 24] += n;
    if (t.getTime() >= weekAgo) { weekCommits += n; weekRepos.add(e.repo.name); }
  }
  let bs = 0, bi = 0;                                   // best contiguous 4h window, wraps midnight
  for (let i = 0; i < 24; i++) {
    const s = hours[i] + hours[(i + 1) % 24] + hours[(i + 2) % 24] + hours[(i + 3) % 24];
    if (s > bs) { bs = s; bi = i; }
  }
  const last = push[0];
  return {
    hours, weekCommits, weekRepos: weekRepos.size,
    peak: [bi, (bi + 4) % 24],
    lastRepo: last ? last.repo.name.split('/')[1] : null,
    lastAgo: last ? ago(last.created_at) : null,
    total: push.length,
  };
}

/** data/now.json, the one hand-written signal (building / learning / open_to / status). */
export const nowJson = () => (existsSync('data/now.json') ? JSON.parse(readFileSync('data/now.json', 'utf8')) : {});

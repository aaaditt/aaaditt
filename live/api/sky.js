// GET /api/sky?theme=day|night[&at=ISO][&mock=1]
// A live 1000x180 SVG: the valley's skyline under the real sky over Dubai right now,
// the local time, the "building" line from data/now.json and the latest public push.
//
// Always answers 200 with an SVG, even when GitHub is slow or down: every network call
// has a 3s timeout and a fallback, and a render error falls back to a plain sky.
import { renderSky, fallbackSky } from '../lib/render.js';
import { sunPosition } from '../lib/astro.js';

const OWNER = 'aaaditt';
const NOW_URL = `https://raw.githubusercontent.com/${OWNER}/${OWNER}/main/data/now.json`;
const EVENTS_URL = `https://api.github.com/users/${OWNER}/events/public?per_page=30`;
const TTL = 120e3;              // reuse fetched data for 2 minutes per warm instance
const cache = new Map();

async function cached(key, mock, load) {
  if (mock) return null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  try {
    const v = await load();
    cache.set(key, { t: Date.now(), v });
    return v;
  } catch {
    return hit?.v ?? null;      // stale beats nothing
  }
}

async function getJSON(url, headers = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': 'valley-sky', ...headers }, signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}

const loadNow = () => getJSON(NOW_URL);
async function loadPush() {
  const auth = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const events = await getJSON(EVENTS_URL, { Accept: 'application/vnd.github+json', ...auth });
  const e = Array.isArray(events) ? events.find(x => x?.type === 'PushEvent') : null;
  return e ? { repo: String(e.repo?.name ?? ''), at: String(e.created_at ?? '') } : null;
}

function ago(fromIso, ms) {
  const t = Date.parse(fromIso);
  if (Number.isNaN(t)) return '';
  const m = Math.max(0, Math.round((ms - t) / 60000));
  if (m < 60) return `${m}m ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

export default async function handler(req, res) {
  let body;
  let ms = Date.now();
  let theme = 'night';
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const q = url.searchParams;
    const at = q.get('at');
    if (at && !Number.isNaN(Date.parse(at))) ms = Date.parse(at);
    const mock = q.get('mock') === '1';
    const t = q.get('theme');
    // default: follow the real sun (day theme while it's up or in civil twilight)
    theme = t === 'day' || t === 'night' ? t : (sunPosition(ms).alt > -6 ? 'day' : 'night');

    const [now, push] = await Promise.all([cached('now', mock, loadNow), cached('push', mock, loadPush)]);
    const nowLine = (now && typeof now.building === 'string' && now.building) ? `building ${now.building}`
      : mock ? 'building a cinematic portfolio' : 'out exploring the valley';
    const status = String(now?.status ?? (mock ? 'ON AIR' : '')).toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 12).trim();
    const pushLine = push?.repo ? `${push.repo} · ${ago(push.at, ms)}`
      : mock ? `${OWNER}/${OWNER} · 12m ago` : 'quiet for now';
    body = renderSky({ ms, theme, nowLine, push: pushLine, status });
  } catch {
    body = fallbackSky(ms, theme);
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, max-age=0, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  res.end(body);
}

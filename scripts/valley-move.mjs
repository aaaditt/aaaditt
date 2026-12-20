// GROW THE VALLEY: one move in the community building game.
//
// A visitor opens an issue titled `valley|place|<type>`. The workflow
// (.github/workflows/valley.yml) passes the title and the author's login in through
// environment variables (never through the shell), and this script decides where
// the block lands. Visitors never choose coordinates: placement is deterministic from
// the plot's current state, so the island grows outward from the centre and stays tidy.
//
//   VALLEY_TITLE="valley|place|lantern" VALLEY_LOGIN=octocat node scripts/valley-move.mjs
//
// Env / flags:
//   VALLEY_TITLE, VALLEY_LOGIN   the move (required)
//   VALLEY_NOW or --now <ISO>    override the clock (tests of the rate limit)
//   VALLEY_PLOT or --plot <path> plot file (default data/plot.json)
//   VALLEY_COMMENT_FILE          if set, a Markdown reply for the issue is written here
// Prints one JSON line: {ok, code, message, type, login, x, z, y, total}. Exit code is 0
// for accepted and rejected moves alike; non-zero only for a broken plot file.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TYPES = ['grass', 'water', 'stone', 'wood', 'lantern', 'flower'];
export const TITLE_RE = /^valley\|place\|(grass|water|stone|wood|lantern|flower)$/;
const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
export const COOLDOWN_MS = 10 * 60 * 1000;
// Growth limits: keep the plot SVG inside its size budget, and stop a swarm of
// throwaway accounts from filling the island in an afternoon.
export const MAX_TOTAL = 500;       // the island is finished at 500 community blocks
export const PER_BUILDER = 25;      // lifetime blocks per person
export const HOURLY = 40;           // blocks per rolling hour, across everyone
export const MAX_H = 4;           // tallest stack of stone/wood
const SIZE = 24;
const RADIUS = 11.2;              // buildable disc inside the 24x24 plot: the corners stay sea
const DECOR = new Set(['flower', 'lantern', 'tree', 'sign']);   // sit on a column's top, nothing above
const PROFILE = 'https://github.com/aaaditt';
const PLAY = 'https://github.com/aaaditt/aaaditt/issues/new?title=valley%7Cplace%7C';

const key = (x, z) => `${x},${z}`;

/** FNV-1a: a tiny stable hash so "random" choices are reproducible from the plot alone. */
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Every buildable cell, ordered as an outward spiral: by ring distance, then by angle. */
export const SPIRAL = (() => {
  const c = (SIZE - 1) / 2, cells = [];
  for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) {
    const dx = x - c, dz = z - c, d = Math.hypot(dx, dz);
    if (d > RADIUS) continue;
    let a = Math.atan2(dz, dx); if (a < 0) a += 2 * Math.PI;
    cells.push({ x, z, ring: Math.round(d * 2) / 2, a, d });
  }
  cells.sort((p, q) => p.ring - q.ring || p.a - q.a);
  cells.forEach((p, i) => { p.i = i; });
  return cells;
})();
const ORDER = new Map(SPIRAL.map(p => [key(p.x, p.z), p.i]));

/** Columns: "x,z" -> blocks sorted bottom-up. */
export function columns(plot) {
  const cols = new Map();
  for (const b of plot.blocks) {
    const k = key(b.x, b.z);
    if (!cols.has(k)) cols.set(k, []);
    cols.get(k).push(b);
  }
  for (const col of cols.values()) col.sort((a, b) => a.y - b.y);
  return cols;
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The cell a new block of `type` should go to, or a reason it can't. Pure. */
export function choose(plot, type, salt = '') {
  const cols = columns(plot);
  const top = k => { const c = cols.get(k); return c ? c[c.length - 1] : null; };
  const pickFrom = (list, k) => list.length ? list[hash(`${plot.total}|${type}|${salt}`) % Math.min(k, list.length)] : null;

  // Free ground cells that touch the island, nearest the centre first.
  const frontier = SPIRAL.filter(p => !cols.has(key(p.x, p.z))
    && N4.some(([dx, dz]) => cols.has(key(p.x + dx, p.z + dz))));
  const ground = (cell) => cell && { x: cell.x, z: cell.z, y: 0 };

  if (type === 'grass') {
    return ground(pickFrom(frontier, 5)) ?? { err: 'full', why: 'every ground cell of the plot is taken' };
  }

  if (type === 'water') {
    // Water only at ground level on the island's edge; it pools next to other water so
    // the shoreline gets lagoons rather than scattered puddles.
    const wet = frontier.slice(0, 14).filter(p => N4.some(([dx, dz]) => top(key(p.x + dx, p.z + dz))?.type === 'water'));
    return ground(pickFrom(wet.length ? wet : frontier, wet.length ? 3 : 6))
      ?? { err: 'full', why: 'there is no shoreline left for water' };
  }

  if (type === 'stone' || type === 'wood') {
    const base = type === 'stone' ? ['stone', 'grass', 'sand'] : ['wood', 'stone', 'grass'];
    const stack = [];
    for (const [k, col] of cols) {
      const t = col[col.length - 1];
      if (col.length >= MAX_H || !base.includes(t.type)) continue;
      const [x, z] = k.split(',').map(Number);
      stack.push({ x, z, y: col.length, same: t.type === type ? 0 : 1, i: ORDER.get(k) ?? 1e9 });
    }
    // Stack on a column of the same material when one is low enough (towers and
    // cottages grow), but keep the middle open: prefer columns away from the centre and
    // away from other tall columns, so the tree and the sign stay in view.
    const tall = (x, z) => { let n = 0; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if ((cols.get(key(x + dx, z + dz))?.length ?? 0) >= 3) n++; return n; };
    const mid = (SIZE - 1) / 2;
    stack.forEach(c => { c.score = c.same * 2 + tall(c.x, c.z) + (Math.hypot(c.x - mid, c.z - mid) < 2.6 ? 3 : 0); });
    stack.sort((a, b) => a.score - b.score || b.i - a.i);
    const roll = hash(`${plot.total}|stack|${type}|${salt}`) % 10;
    if (stack.length && (roll < 4 || !frontier.length)) return pickFrom(stack, 6);
    return ground(pickFrom(frontier, 5)) ?? { err: 'full', why: `no room left for ${type}` };
  }

  if (type === 'flower' || type === 'lantern') {
    const cands = [];
    for (const [k, col] of cols) {
      const t = col[col.length - 1];
      if (t.type !== 'grass' && t.type !== 'stone') continue;
      const [x, z] = k.split(',').map(Number);
      cands.push({ x, z, y: col.length, grass: t.type === 'grass' ? 0 : 1, i: ORDER.get(k) ?? 1e9 });
    }
    if (!cands.length) return { err: 'nospot', why: 'no free grass or stone top to sit on. Place some grass first' };
    if (type === 'flower') {
      // Flowers like grass, and like company: meadows form next to other flowers.
      const near = c => N4.some(([dx, dz]) => top(key(c.x + dx, c.z + dz))?.type === 'flower') ? 0 : 1;
      cands.sort((a, b) => a.grass - b.grass || near(a) - near(b) || a.i - b.i);
      return pickFrom(cands, 6);
    }
    // Lanterns spread out: the spot farthest from every other light, tree or sign.
    const lights = plot.blocks.filter(b => b.type === 'lantern' || b.type === 'tree' || b.type === 'sign');
    const spread = c => lights.length ? Math.min(...lights.map(l => Math.hypot(l.x - c.x, l.z - c.z))) : 99;
    cands.forEach(c => { c.s = Math.min(spread(c), 6); });
    cands.sort((a, b) => b.s - a.s || a.i - b.i);
    return pickFrom(cands, 3);
  }
  return { err: 'type', why: 'unknown block type' };
}

const ordinal = n => n + ((n % 100 > 10 && n % 100 < 14) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] ?? 'th');
const article = t => (/^[aeiou]/.test(t) ? 'an' : 'a');
const noun = t => ({ grass: 'grass block', water: 'water block', stone: 'stone block', wood: 'wood block', lantern: 'lantern', flower: 'flower' })[t];

function howToPlay(reason) {
  return [
    `### Grow the valley`,
    '',
    reason,
    '',
    'To play, open an issue whose title is exactly one of these (or press a block button on the profile):',
    '',
    ...TYPES.map(t => `- [\`valley|place|${t}\`](${PLAY}${t})`),
    '',
    `You can't choose where it lands: the island decides, growing outward from the centre. One block per builder every 10 minutes.`,
    '',
    `Back to the valley: ${PROFILE}`,
  ].join('\n');
}

/** Apply one move to `plot` (mutates on success). Returns the result object. */
export function move(plot, { title, login, now = Date.now() }) {
  const m = TITLE_RE.exec(String(title ?? ''));
  if (!m) return { ok: false, code: 'invalid', message: 'That title is not a valley move.', comment: howToPlay(`That title isn't a move I understand, so nothing was placed.`) };
  const type = m[1];
  if (!LOGIN_RE.test(String(login ?? ''))) return { ok: false, code: 'login', type, message: 'Unrecognised builder login.', comment: howToPlay('Only GitHub user accounts can place blocks.') };

  const placedByMe = plot.blocks.filter(b => b.by === login && b.by !== 'aaaditt').length;
  const lastHour = plot.blocks.filter(b => b.by !== 'aaaditt' && now - (Date.parse(b.at) || 0) < 3600e3).length;
  if ((plot.total ?? 0) >= MAX_TOTAL) return { ok: false, code: 'full', type, login, message: 'The valley is finished.', comment: howToPlay(`The valley is finished: ${MAX_TOTAL} blocks, all placed by visitors. Thank you for stopping by. Season two is coming.`) };
  if (placedByMe >= PER_BUILDER) return { ok: false, code: 'quota', type, login, message: `@${login} has placed ${PER_BUILDER} blocks.`, comment: howToPlay(`You've placed ${PER_BUILDER} blocks, the most anyone can. Leave some room for the next visitor!`) };
  if (lastHour >= HOURLY) return { ok: false, code: 'busy', type, login, message: 'The valley is busy.', comment: howToPlay('The valley is getting a lot of builders right now, so this block was not placed. Try again in an hour.') };
  const last = Math.max(0, ...plot.blocks.filter(b => b.by === login).map(b => Date.parse(b.at) || 0));
  if (now - last < COOLDOWN_MS) {
    const mins = Math.max(1, Math.ceil((COOLDOWN_MS - (now - last)) / 60000));
    return {
      ok: false, code: 'cooldown', type, login, message: `@${login} must wait ${mins} more minute${mins === 1 ? '' : 's'}.`,
      comment: `Easy there, @${login}: one block per builder every 10 minutes, so the valley grows from many hands. Your last block is still settling in. Try again in about ${mins} minute${mins === 1 ? '' : 's'}.\n\nBack to the valley: ${PROFILE}`,
    };
  }

  const spot = choose(plot, type, login);
  if (!spot || spot.err) {
    const why = spot?.why ?? 'no spot found';
    return { ok: false, code: spot?.err ?? 'nospot', type, login, message: `No room for ${type}: ${why}.`, comment: howToPlay(`Couldn't place your ${noun(type)}: ${why}. Try a different block!`) };
  }

  const at = new Date(now).toISOString();
  plot.blocks.push({ x: spot.x, z: spot.z, y: spot.y, type, by: login, at });
  plot.builders[login] = (plot.builders[login] ?? 0) + 1;
  plot.recent = [{ login, type, at }, ...plot.recent].slice(0, 8);
  plot.total += 1;
  const mine = plot.builders[login];
  return {
    ok: true, code: 'placed', type, login, x: spot.x, z: spot.z, y: spot.y, total: plot.total,
    message: `@${login} placed ${article(noun(type))} ${noun(type)} at (${spot.x}, ${spot.z}), height ${spot.y}.`,
    comment: [
      `### @${login} placed ${article(type)} ${noun(type)}`,
      '',
      `It landed at **(${spot.x}, ${spot.z})**, height ${spot.y}. That's block **#${plot.total}** in the valley${mine > 1 ? `, and your ${ordinal(mine)}` : ''}.`,
      '',
      `The island redraws in about a minute. Go and find your block: ${PROFILE}`,
      '',
      'Thanks for building. Come back in 10 minutes to place another.',
    ].join('\n'),
  };
}

// ---------- CLI ----------
function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = arg('plot') ?? process.env.VALLEY_PLOT ?? 'data/plot.json';
  const nowArg = arg('now') ?? process.env.VALLEY_NOW;
  const now = nowArg ? Date.parse(nowArg) : Date.now();
  if (Number.isNaN(now)) { console.error('bad --now'); process.exit(2); }

  const plot = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(plot.blocks)) { console.error('plot.json has no blocks'); process.exit(2); }
  plot.builders ??= {}; plot.recent ??= []; plot.total ??= 0;

  const res = move(plot, { title: process.env.VALLEY_TITLE, login: process.env.VALLEY_LOGIN, now });
  if (res.ok) writeFileSync(file, JSON.stringify(plot, null, 1) + '\n');
  if (process.env.VALLEY_COMMENT_FILE) writeFileSync(process.env.VALLEY_COMMENT_FILE, res.comment + '\n');
  const { comment, ...out } = res;
  console.log(JSON.stringify(out));
}

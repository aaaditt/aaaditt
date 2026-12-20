// GROW THE VALLEY, drawn: data/plot.json -> assets/plot-{day,night}.svg and the six
// block buttons assets/block-<type>-{day,night}.svg.
//
// The plot is a floating voxel slab (the portfolio's island, in miniature) with a sea
// on top; every community block stands on it. The newest block drops in with a bounce
// and a sparkle. A dialog panel keeps score and a ticker scrolls the latest builders.
//
//   node scripts/build-plot.mjs [--plot data/plot.json] [--out assets]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { THEMES, SANS, MONO, esc, shade, DIALOG, svg } from './valley/theme.mjs';
import { pixelText, textWidth } from './valley/font.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const PLOT_FILE = arg('plot', 'data/plot.json');
const OUT = arg('out', 'assets');

// Model colours, from the portfolio's src/world/voxel/models.ts (K).
const K = {
  cream: '#efe3c8', creamD: '#dfd0ac', wood: '#8b6b4a', woodD: '#5e4630', woodL: '#a8835a',
  leaf: '#4f9a4d', leafD: '#3d7f3f', leafL: '#66ad5b', yellow: '#e8c15a', white: '#f5f3ea',
  red: '#d2493a', pink: '#e79aa0', orange: '#e58f3c', blue: '#4f86c6', navyD: '#1c2838',
  lamp: '#f6d27c', lampLit: '#ffd889',
};
const BLOOMS = [K.red, K.pink, K.yellow, K.white, K.orange, K.blue];

// ---------- colour helpers ----------
const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const A = hex2(a), B = hex2(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
/** Night dims and cools everything that isn't a light source. */
const tint = (T, c) => (T.name === 'night' ? mix(c, '#10182e', 0.45) : c);

function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const f1 = n => (Math.round(n * 10) / 10).toString();

// ---------- the voxel engine ----------
// A box is {x,y,z,w,h,d, top, side, faces?} in world units. `view(s, ox, oy, rot)` projects
// with the theme's 2:1 iso, optionally yawed by `rot` degrees about (cx, cz).
function makeView(s, ox, oy, rot = 0, cx = 0.5, cz = 0.5) {
  const c = Math.cos(rot * Math.PI / 180), n = Math.sin(rot * Math.PI / 180);
  const P = (x, y, z) => {
    const dx = x - cx, dz = z - cz;
    const xr = cx + dx * c - dz * n, zr = cz + dx * n + dz * c;
    return [ox + (xr - zr) * s, oy + (xr + zr) * s / 2 - y * s];
  };
  return { P, s, rot, c, n };
}
const poly = (pts, fill, extra = '') =>
  `<path fill="${fill}"${extra} d="M${pts.map(p => `${f1(p[0])} ${f1(p[1])}`).join('L')}z"/>`;

/** The visible faces of an axis-aligned box in a fixed (unrotated) view: top, +z (left), +x (right). */
function boxFixed(V, b) {
  const { x, y, z, w, h, d } = b, P = V.P, f = b.faces ?? 'tlr';
  let out = '';
  if (f.includes('l')) out += poly([P(x, y + h, z + d), P(x + w, y + h, z + d), P(x + w, y, z + d), P(x, y, z + d)], shade(b.side ?? b.top, 0.8), b.attr);
  if (f.includes('r')) out += poly([P(x + w, y + h, z), P(x + w, y + h, z + d), P(x + w, y, z + d), P(x + w, y, z)], shade(b.side ?? b.top, 0.64), b.attr);
  if (f.includes('t')) out += poly([P(x, y + h, z), P(x + w, y + h, z), P(x + w, y + h, z + d), P(x, y + h, z + d)], b.top, b.attr);
  return out;
}

/** Any yaw: all six faces, back-face culled by winding, lit by their turned normal. */
function boxTurned(V, b) {
  const { x, y, z, w, h, d } = b, P = V.P;
  const X0 = x, X1 = x + w, Y0 = y, Y1 = y + h, Z0 = z, Z1 = z + d;
  const faces = [
    { q: [[X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1]], top: true },
    { q: [[X0, Y1, Z1], [X1, Y1, Z1], [X1, Y0, Z1], [X0, Y0, Z1]], nx: 0, nz: 1 },
    { q: [[X1, Y1, Z0], [X1, Y1, Z1], [X1, Y0, Z1], [X1, Y0, Z0]], nx: 1, nz: 0 },
    { q: [[X1, Y1, Z0], [X0, Y1, Z0], [X0, Y0, Z0], [X1, Y0, Z0]], nx: 0, nz: -1 },
    { q: [[X0, Y1, Z1], [X0, Y1, Z0], [X0, Y0, Z0], [X0, Y0, Z1]], nx: -1, nz: 0 },
  ];
  let out = '';
  for (const F of faces) {
    const pts = F.q.map(p => P(...p));
    if (F.top) { out += poly(pts, b.top, b.attr); continue; }
    // turned normal; visible when it points toward the viewer (+x' +z')
    const nx = F.nx * V.c - F.nz * V.n, nz = F.nx * V.n + F.nz * V.c;
    if (nx + nz <= 0.001) continue;
    out += poly(pts, shade(b.side ?? b.top, 0.72 + 0.08 * (nz - nx)), b.attr);
  }
  return out;
}

// ---------- what each block type looks like ----------
/** Boxes for one block of `type` at (x,y,z). `seed` varies tones/details per cell. */
function model(T, type, x, y, z, seed = 0) {
  const t = c => tint(T, c);
  const B = [];
  const box = (bx, by, bz, w, h, d, top, side, faces) => B.push({ x: x + bx, y: y + by, z: z + bz, w, h, d, top, side, faces });
  switch (type) {
    case 'grass': {
      box(0, 0, 0, 1, 0.7, 1, t(T.dirt), t(T.dirt), 'lr');
      box(0, 0.7, 0, 1, 0.3, 1, T.grass[seed % 4], shade(T.grass[(seed + 1) % 4], 0.95));
      break;
    }
    case 'sand': box(0, 0, 0, 1, 1, 1, t(T.sand[seed % 2]), t(shade(T.sand[0], 0.94))); break;
    case 'stone': {
      box(0, 0, 0, 1, 1, 1, t(T.stone[seed % 3]), t(T.stone[(seed + 1) % 3]));
      const sx = 0.15 + (seed % 5) * 0.1, sz = 0.15 + ((seed >>> 3) % 5) * 0.1;
      box(sx, 1, sz, 0.28, 0.001, 0.28, t(shade(T.stone[0], 1.12)), undefined, 't');
      break;
    }
    case 'wood': {
      box(0, 0, 0, 1, 0.47, 1, t(K.wood), t(K.wood), 'lr');
      box(0, 0.47, 0, 1, 0.06, 1, t(K.woodD), t(K.woodD), 'lr');
      box(0, 0.53, 0, 1, 0.47, 1, t(K.woodL), t(K.wood));
      box(0.25, 1, 0.25, 0.5, 0.001, 0.5, t(shade(K.woodL, 0.88)), undefined, 't');
      break;
    }
    case 'water': {
      const top = T.name === 'night' ? shade(T.water, 1.35) : shade(T.water, 1.12);
      B.push({ x, y, z, w: 1, h: 0.82, d: 1, top, side: T.water, attr: ' fill-opacity=".9"' });
      box(0.12, 0.82, 0.55, 0.35, 0.001, 0.08, T.name === 'night' ? '#9cc4ea' : '#e6f6ff', undefined, 't');
      break;
    }
    case 'lantern': {
      const lit = T.name === 'night';
      box(0.42, 0, 0.42, 0.16, 0.55, 0.16, t(K.woodD), t(K.woodD));
      box(0.29, 0.55, 0.29, 0.42, 0.4, 0.42, lit ? K.lampLit : K.lamp, lit ? '#ffc56b' : '#e9b85c');
      box(0.25, 0.95, 0.25, 0.5, 0.1, 0.5, t('#27374d'), t('#27374d'));
      box(0.43, 1.05, 0.43, 0.14, 0.08, 0.14, t('#27374d'), t('#27374d'));
      break;
    }
    case 'flower': {
      const n = 2 + (seed % 2);
      for (let i = 0; i < n; i++) {
        const hs = hash(`${seed}:${i}`);
        const px = 0.12 + (hs % 6) * 0.12, pz = 0.12 + ((hs >>> 4) % 6) * 0.12, ph = 0.22 + ((hs >>> 8) % 3) * 0.08;
        box(px + 0.06, 0, pz + 0.06, 0.07, ph, 0.07, t(K.leafD), t(K.leafD));
        box(px, ph, pz, 0.2, 0.16, 0.2, t(BLOOMS[(hs >>> 12) % BLOOMS.length]), t(BLOOMS[(hs >>> 12) % BLOOMS.length]));
        box(px + 0.07, ph + 0.16, pz + 0.07, 0.06, 0.001, 0.06, t(K.yellow), undefined, 't');
      }
      break;
    }
    case 'tree': {
      box(0.36, 0, 0.36, 0.28, 1.5, 0.28, t(K.wood), t(K.wood));
      box(-0.25, 1.2, -0.25, 1.5, 0.95, 1.5, t(K.leaf), t(K.leafD));
      box(-0.45, 1.4, 0.3, 1.9, 0.5, 0.4, t(K.leafL), t(K.leaf));
      box(0.1, 2.15, 0.1, 0.8, 0.55, 0.8, t(K.leafL), t(K.leaf));
      break;
    }
    case 'sign': {
      box(0.2, 0, 0.47, 0.08, 0.95, 0.08, t(K.woodD), t(K.woodD));
      box(0.72, 0, 0.47, 0.08, 0.95, 0.08, t(K.woodD), t(K.woodD));
      box(0.08, 0.5, 0.42, 0.84, 0.42, 0.12, t(K.cream), t(K.cream));
      box(0.2, 0.72, 0.535, 0.6, 0.06, 0.006, t('#c8553d'), t('#c8553d'), 'l');
      box(0.2, 0.6, 0.535, 0.4, 0.05, 0.006, t('#27374d'), t('#27374d'), 'l');
      break;
    }
  }
  return B;
}

const GLOWS = new Set(['lantern']);
const NOUN = { grass: 'grass', water: 'water', stone: 'stone', wood: 'wood', lantern: 'a lantern', flower: 'a flower' };

// ---------- the plot ----------
const W = 1000, H = 420;
const CX = 305, CY = 170;             // screen position of the plot's centre at sea level
const SLAB_W = 540;                   // the slab's on-screen width, whatever its size

/** The slab grows with the island: a small island gets a close-up, a big one the whole plot. */
function frame(plot) {
  const N = plot.size ?? 24, c = N / 2;
  let reach = 0;
  for (const b of plot.blocks) reach = Math.max(reach, Math.abs(b.x + 0.5 - c), Math.abs(b.z + 0.5 - c));
  const half = Math.min(c, Math.max(6, Math.ceil(reach + 2.5)));
  const lo = c - half, hi = c + half;
  const S = SLAB_W / (4 * half);
  // P(c,0,c) must land on (CX,CY): iso X=(x-z)S, Y=(x+z)S/2
  return { lo, hi, S, ox: CX, oy: CY - c * S };
}

function plotSVG(T, plot) {
  const { lo, hi, S, ox, oy } = frame(plot);
  const V = makeView(S, ox, oy);
  const P = V.P, N = hi;
  const night = T.name === 'night';
  const cols = new Map();
  for (const b of plot.blocks) {
    const k = `${b.x},${b.z}`;
    if (!cols.has(k)) cols.set(k, new Map());
    cols.get(k).set(b.y, b);
  }
  const at = (x, y, z) => cols.get(`${x},${z}`)?.get(y);
  const newest = plot.total > 0 ? plot.blocks[plot.blocks.length - 1] : null;

  // sky
  let out = `<defs>`
    + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.skyTop}"/><stop offset=".62" stop-color="${T.skyMid}"/><stop offset="1" stop-color="${T.haze}"/></linearGradient>`
    + `<radialGradient id="glow"><stop offset="0" stop-color="${T.glow}" stop-opacity=".75"/><stop offset=".45" stop-color="${T.glow}" stop-opacity=".22"/><stop offset="1" stop-color="${T.glow}" stop-opacity="0"/></radialGradient>`
    + `<clipPath id="card"><rect width="${W}" height="${H}" rx="14"/></clipPath>`
    + `<clipPath id="tick"><rect x="150" y="356" width="812" height="44"/></clipPath>`
    + `</defs><g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="url(#sky)"/>`;

  if (night) {
    let st = '';
    for (let i = 0; i < 46; i++) {
      const h = hash(`star${i}`), x = h % W, y = (h >>> 10) % 230, r = (h >>> 20) % 3 === 0 ? 2 : 1.4;
      st += `<rect class="tw tw${i % 3}" x="${x}" y="${y}" width="${r}" height="${r}" fill="#f4f1e8"/>`;
    }
    out += st + `<g fill="#f4f1e8" opacity=".9"><path d="${pixelPath8(['..###.', '.##...', '##....', '##....', '##....', '.##...', '..###.'], 3, 540, 26)}"/></g>`;
  } else {
    const cloud = (x, y, k) => `<g class="cl cl${k}"><path fill="#ffffff" fill-opacity=".85" d="M${x} ${y + 12}h84v12h-84zM${x + 12} ${y}h48v12h-48zM${x + 54} ${y + 6}h20v8h-20z"/></g>`;
    out += cloud(40, 40, 0) + cloud(430, 22, 1) + cloud(780, 300, 2);
  }

  // floating slab: hanging rocks, earth body, sea
  const hang = [];
  for (let i = lo + 1; i < N; i += 1) {
    const h1 = hash(`hz${i}`), h2 = hash(`hx${i}`);
    if (h1 % 3 !== 0) hang.push({ x: i, y: -1.1 - 0.3 - (h1 >>> 4) % 3 * 0.25, z: N - 1, w: 1, h: 0.3 + (h1 >>> 4) % 3 * 0.25, d: 1, top: tint(T, T.highRock), side: tint(T, T.highRock), faces: 'lr' });
    if (h2 % 3 !== 0) hang.push({ x: N - 1, y: -1.1 - 0.3 - (h2 >>> 4) % 3 * 0.25, z: i, w: 1, h: 0.3 + (h2 >>> 4) % 3 * 0.25, d: 1, top: tint(T, T.highRock), side: tint(T, T.highRock), faces: 'lr' });
  }
  out += `<g>${hang.map(b => boxFixed(V, b)).join('')}</g>`;
  out += boxFixed(V, { x: lo, y: -1.1, z: lo, w: N - lo, h: 0.6, d: N - lo, top: tint(T, T.stone[1]), side: tint(T, T.stone[1]), faces: 'lr' });
  out += boxFixed(V, { x: lo, y: -0.5, z: lo, w: N - lo, h: 0.5, d: N - lo, top: tint(T, T.dirt), side: tint(T, T.dirt), faces: 'lr' });
  const sea = night ? T.waterDeep : T.water;
  out += boxFixed(V, { x: lo, y: -0.02, z: lo, w: N - lo, h: 0.02, d: N - lo, top: sea, side: sea, faces: 't' });
  // a lighter rim on the sea's front edges, like the portfolio's glassy water
  out += `<path fill="none" stroke="${shade(sea, night ? 1.6 : 1.3)}" stroke-width="1.5" stroke-opacity=".7" d="M${P(lo, 0, N).map(f1).join(' ')}L${P(N, 0, N).map(f1).join(' ')}L${P(N, 0, lo).map(f1).join(' ')}"/>`;

  // shallows: sea cells within reach of land turn turquoise, so the island has a shore
  let shallow = '', glints = '';
  for (let x = lo; x < N; x++) for (let z = lo; z < N; z++) {
    if (cols.has(`${x},${z}`)) continue;
    let near = 9;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (cols.has(`${x + dx},${z + dz}`)) near = Math.min(near, Math.max(Math.abs(dx), Math.abs(dz)));
    if (near <= 2) {
      const c = near === 1 ? mix(sea, night ? '#4d7aa6' : '#bfe8e6', night ? 0.35 : 0.55) : mix(sea, night ? '#4d7aa6' : '#bfe8e6', night ? 0.18 : 0.28);
      shallow += poly([P(x, 0, z), P(x + 1, 0, z), P(x + 1, 0, z + 1), P(x, 0, z + 1)], c);
    } else if (hash(`g${x},${z}`) % 13 === 0) {
      const [gx, gy] = P(x + 0.5, 0, z + 0.5);
      glints += `<rect class="gl gl${hash(`${x}${z}`) % 4}" x="${f1(gx - 4)}" y="${f1(gy)}" width="8" height="1.6" fill="${night ? '#9cc4ea' : '#ffffff'}"/>`;
    }
  }
  out += shallow + glints;

  // night: warm pools of light on the ground around each lantern
  if (night) {
    for (const b of plot.blocks) if (GLOWS.has(b.type)) {
      const [gx, gy] = P(b.x + 0.5, b.y, b.z + 0.5);
      out += `<ellipse cx="${f1(gx)}" cy="${f1(gy)}" rx="${f1(S * 3.4)}" ry="${f1(S * 1.7)}" fill="url(#glow)" opacity=".55"/>`;
    }
  }

  // blocks, painter's order: back-to-front by x+z, bottom-up within a column
  const sorted = [...plot.blocks].sort((a, b) => (a.x + a.z) - (b.x + b.z) || a.x - b.x || a.y - b.y);
  let blocks = '';
  for (const b of sorted) {
    const seed = hash(`${b.x},${b.z},${b.y}`);
    let boxes = model(T, b.type, b.x, b.y, b.z, seed);
    // cull faces buried against a full neighbour block (keeps big islands small on disk)
    const solid = (x, y, z) => { const n = at(x, y, z); return n && ['grass', 'sand', 'stone', 'wood'].includes(n.type); };
    if (['grass', 'sand', 'stone', 'wood'].includes(b.type)) {
      const hideL = solid(b.x, b.y, b.z + 1), hideR = solid(b.x + 1, b.y, b.z), hideT = !!at(b.x, b.y + 1, b.z) && solid(b.x, b.y + 1, b.z);
      boxes = boxes.map(q => ({ ...q, faces: [...(q.faces ?? 'tlr')].filter(f => !(f === 'l' && hideL) && !(f === 'r' && hideR) && !(f === 't' && hideT)).join('') }));
    }
    let g = boxes.map(q => boxFixed(V, q)).join('');
    if (night && b.type === 'lantern') {
      const [gx, gy] = P(b.x + 0.5, b.y + 0.75, b.z + 0.5);
      g += `<circle class="lamp" cx="${f1(gx)}" cy="${f1(gy)}" r="${f1(Math.max(12, S * 1.5))}" fill="url(#glow)"/>`;
    }
    blocks += b === newest ? `<g class="drop">${g}</g>` : g;
  }
  out += blocks;

  // newest block: sparkles and a name tag
  if (newest) {
    const top = newest.y + (['lantern', 'flower', 'sign'].includes(newest.type) ? 1.2 : 1);
    const [nx, ny] = P(newest.x + 0.5, top, newest.z + 0.5);
    const k = Math.max(1, S / 14);
    const sp = (dx, dy, i) => `<path class="sp sp${i}" fill="${night ? '#ffe7a8' : '#fffbe6'}" stroke="${night ? 'none' : '#c8553d'}" stroke-width=".6" d="M${f1(nx + dx * k - 1)} ${f1(ny + dy * k - 4)}h2v3h3v2h-3v3h-2v-3h-3v-2h3z"/>`;
    out += sp(-14, -6, 0) + sp(13, -10, 1) + sp(-6, -20, 2) + sp(16, 4, 3);
    const label = `@${newest.by}`;
    const lw = Math.round(label.length * 7.4 + 34);
    const bx = Math.max(8, Math.min(W - lw - 400, nx - lw / 2)), by = Math.max(6, ny - 58);
    out += `<g class="tag">`
      + `<rect x="${f1(bx + 3)}" y="${f1(by + 3)}" width="${lw}" height="24" rx="4" fill="${T.shadow}"/>`
      + `<rect x="${f1(bx)}" y="${f1(by)}" width="${lw}" height="24" rx="4" fill="${T.bubble}" stroke="${T.edge}" stroke-width="2"/>`
      + `<path fill="${T.bubble}" stroke="${T.edge}" stroke-width="2" stroke-linejoin="round" d="M${f1(nx - 5)} ${f1(by + 23)}L${f1(nx)} ${f1(by + 31)}L${f1(nx + 5)} ${f1(by + 23)}"/>`
      + `<rect x="${f1(nx - 6)}" y="${f1(by + 20)}" width="12" height="3" fill="${T.bubble}"/>`
      + `<path fill="${T.panelAccent}" d="${pixelText('NEW', bx + 8, by + 8.5, 1)}"/>`
      + `<text x="${f1(bx + 30)}" y="${f1(by + 16.5)}" style="${MONO};font-size:12px;font-weight:600" fill="${T.bubbleInk}">${esc(label)}</text>`
      + `</g>`;
  }

  // ---------- the scoreboard (dialog panel) ----------
  const px = 600, py = 24, pw = 376, ph = 314;
  out += DIALOG(T, px, py, pw, ph);
  out += `<path fill="${T.panelAccent}" d="${pixelText('THE ARCADE', px + 22, py + 20, 1)}"/>`;
  out += `<path fill="${T.panelInk}" d="${pixelText('GROW THE VALLEY', px + 22, py + 36, 3)}"/>`;
  out += `<text x="${px + 22}" y="${py + 86}" style="${SANS};font-size:14px" fill="${T.panelSoft}">A shared island, built one block at a time</text>`;
  out += `<text x="${px + 22}" y="${py + 104}" style="${SANS};font-size:14px" fill="${T.panelSoft}">by whoever visits. You pick the block;</text>`;
  out += `<text x="${px + 22}" y="${py + 122}" style="${SANS};font-size:14px" fill="${T.panelSoft}">the valley picks the spot.</text>`;
  out += `<path stroke="${T.panelLine}" stroke-width="2" d="M${px + 22} ${py + 140}h${pw - 44}"/>`;

  const builders = Object.entries(plot.builders ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const stat = (x, label, value) =>
    `<path fill="${T.panelSoft}" d="${pixelText(label, x, py + 156, 1)}"/>`
    + `<path fill="${T.panelInk}" d="${pixelText(String(value), x, py + 170, 4)}"/>`;
  out += stat(px + 22, 'BLOCKS PLACED', plot.total ?? 0) + stat(px + 196, 'BUILDERS', builders.length);

  const row = (y, label, body) =>
    `<path fill="${T.panelSoft}" d="${pixelText(label, px + 22, y, 1)}"/>` + body;
  if (builders.length) {
    const [who, n] = builders[0];
    out += row(py + 218, 'TOP BUILDER',
      `<text x="${px + 22}" y="${py + 244}" style="${MONO};font-size:15px;font-weight:700" fill="${T.panelInk}">@${esc(who)}</text>`
      + `<text x="${px + pw - 22}" y="${py + 244}" text-anchor="end" style="${MONO};font-size:13px" fill="${T.panelSoft}">${n} block${n === 1 ? '' : 's'}</text>`);
  } else {
    out += row(py + 218, 'TOP BUILDER', `<text x="${px + 22}" y="${py + 244}" style="${MONO};font-size:14px" fill="${T.panelInk}">this could be you</text>`);
  }
  // newest, with a tiny voxel of its type
  if (newest) {
    const v = makeView(12, px + 35, py + 283);
    const ico = withBase(T, newest.type, model(T, newest.type, 0, 0, 0, 11)).map(q => boxFixed(v, q)).join('');
    out += row(py + 262, 'JUST LANDED', '')
      + `<g>${ico}</g>`
      + `<text x="${px + 62}" y="${py + 292}" style="${MONO};font-size:14px" fill="${T.panelInk}">@${esc(newest.by)} placed ${NOUN[newest.type] ?? esc(newest.type)}</text>`;
  } else {
    out += row(py + 262, 'JUST LANDED', `<text x="${px + 22}" y="${py + 290}" style="${MONO};font-size:14px" fill="${T.panelInk}">nothing yet. Be first!</text>`);
  }

  // ---------- the ticker ----------
  out += DIALOG(T, 24, 352, 952, 52);
  out += `<rect x="31" y="359" width="112" height="38" rx="4" fill="${T.accent}"/>`;
  out += `<path fill="#fffcf4" d="${pixelText('RECENT', 87, 371, 2, 'middle')}"/>`;
  const items = (plot.recent ?? []).map(r => `@${r.login} placed ${NOUN[r.type] ?? r.type}`);
  if (!items.length) items.push('No builders yet. Press a block button below to place the first one');
  const CH = 8.45, GAP = 44;  // monospace advance at 14px; gap between items
  let seq = [...items];
  const seqW = s => s.reduce((w, t) => w + t.length * CH + GAP, 0);
  while (seqW(seq) < 900) seq = seq.concat(items);
  const runW = Math.round(seqW(seq));
  const run = (x0) => {
    let x = x0, s = '';
    for (const t of seq) {
      s += `<text x="${f1(x)}" y="383" style="${MONO};font-size:14px" fill="${T.panelInk}">${esc(t)}</text>`;
      x += t.length * CH + GAP / 2;
      s += `<rect x="${f1(x - 3)}" y="375" width="5" height="5" fill="${T.accent}"/>`;
      x += GAP / 2;
    }
    return s;
  };
  const dur = Math.max(18, Math.round(runW / 45));
  out += `<g clip-path="url(#tick)"><g class="run" style="animation-duration:${dur}s">${run(160)}${run(160 + runW)}</g></g>`;
  out += `</g>`;

  const css = `
.drop{transform-box:fill-box;transform-origin:center;animation:drop 7s cubic-bezier(.3,.7,.4,1) infinite}
@keyframes drop{0%{transform:translateY(-70px);opacity:0}6%{opacity:1}13%{transform:translateY(0)}17%{transform:translateY(-9px)}21%{transform:translateY(0)}24%{transform:translateY(-2px)}27%,100%{transform:translateY(0);opacity:1}}
.sp{transform-box:fill-box;transform-origin:center;opacity:0;animation:sp 7s ease-out infinite}
.sp1{animation-delay:.25s}.sp2{animation-delay:.5s}.sp3{animation-delay:.7s}
@keyframes sp{0%,14%{opacity:0;transform:scale(.2)}22%{opacity:1;transform:scale(1.25)}40%{opacity:0;transform:scale(.6)}100%{opacity:0}}
.tag{transform-box:fill-box;transform-origin:center bottom;animation:tag 7s ease-out infinite}
@keyframes tag{0%,16%{opacity:0;transform:translateY(6px)}26%,92%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(0)}}
.run{animation:run linear infinite}
@keyframes run{from{transform:translateX(0)}to{transform:translateX(-${runW}px)}}
.gl{opacity:0;animation:gl 4s ease-in-out infinite}.gl1{animation-delay:1s}.gl2{animation-delay:2s}.gl3{animation-delay:3s}
@keyframes gl{0%,100%{opacity:0}50%{opacity:.9}}
.tw{animation:tw 3.2s ease-in-out infinite}.tw1{animation-delay:1.1s}.tw2{animation-delay:2.1s}
@keyframes tw{0%,100%{opacity:.95}50%{opacity:.25}}
.lamp{transform-box:fill-box;transform-origin:center;animation:lamp 2.6s ease-in-out infinite}
@keyframes lamp{0%,100%{opacity:.85;transform:scale(1)}50%{opacity:1;transform:scale(1.12)}}
.cl{animation:cl 40s linear infinite alternate}.cl1{animation-duration:55s}.cl2{animation-duration:47s}
@keyframes cl{from{transform:translateX(0)}to{transform:translateX(60px)}}
`;
  const t = `Grow the valley: a community-built voxel island with ${plot.total ?? 0} blocks from ${builders.length} builders`;
  return svg(W, H, out, { css, title: t });
}

// tiny local helper (crescent moon) so night has something in the sky
function pixelPath8(rows, size, x0, y0) {
  let d = '';
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') d += `M${x0 + c * size} ${y0 + r * size}h${size}v${size}h${-size}z`; }));
  return d;
}

/** Decorations get a little turf/stone base when shown alone, so they don't float. */
function withBase(T, type, boxes) {
  if (type !== 'lantern' && type !== 'flower') return boxes;
  const stone = type === 'lantern';
  return [{ x: 0.05, y: -0.22, z: 0.05, w: 0.9, h: 0.22, d: 0.9, top: stone ? tint(T, T.stone[0]) : T.grass[0], side: stone ? tint(T, T.stone[1]) : tint(T, T.dirt) }, ...boxes];
}

// ---------- the block buttons ----------
const BW = 150, BH = 150, FRAMES = 12, SPIN = 4.8;
function buttonSVG(T, type) {
  const night = T.name === 'night';
  const s = type === 'lantern' ? 44 : type === 'flower' ? 40 : 30;
  const cy = type === 'lantern' ? 80 : type === 'flower' ? 70 : 66;
  let frames = '';
  for (let k = 0; k < FRAMES; k++) {
    const V = makeView(s, 75, cy, (k * 90) / FRAMES);
    const all = withBase(T, type, model(T, type, 0, 0, 0, 11)).sort((a, b) => a.y - b.y || (a.x + a.z) - (b.x + b.z));
    frames += `<g class="f" style="animation-delay:${(-(FRAMES - k) * SPIN / FRAMES).toFixed(2)}s">${all.map(q => boxTurned(V, q)).join('')}</g>`;
  }
  const label = `+ ${type.toUpperCase()}`;
  const glow = type === 'lantern' && night ? `<circle class="halo" cx="75" cy="${cy - 30}" r="34" fill="url(#bglow)"/>` : '';
  const body = `<defs><radialGradient id="bglow"><stop offset="0" stop-color="${T.glow}" stop-opacity=".8"/><stop offset=".5" stop-color="${T.glow}" stop-opacity=".22"/><stop offset="1" stop-color="${T.glow}" stop-opacity="0"/></radialGradient></defs>`
    + DIALOG(T, 6, 6, 134, 134, { r: 8, off: 5 })
    + `<ellipse class="sh" cx="75" cy="${cy + s * 0.92}" rx="${s * 1.05}" ry="${s * 0.3}" fill="${T.shadow}" opacity=".35"/>`
    + glow
    + `<g class="bob">${frames}</g>`
    + `<rect x="18" y="114" width="${110}" height="20" rx="3" fill="${T.accent}"/>`
    + `<path fill="#fffcf4" d="${pixelText(label, 73, 117, 2, 'middle')}"/>`;
  const css = `
.f{opacity:0;animation:f ${SPIN}s steps(1,end) infinite}
@keyframes f{0%{opacity:1}${(100 / FRAMES).toFixed(3)}%,100%{opacity:0}}
.bob{transform-box:fill-box;transform-origin:center;animation:bob 2.4s ease-in-out infinite}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.sh{transform-box:fill-box;transform-origin:center;animation:sh 2.4s ease-in-out infinite}
@keyframes sh{0%,100%{transform:scale(1)}50%{transform:scale(.82)}}
.halo{transform-box:fill-box;transform-origin:center;animation:halo 2.4s ease-in-out infinite}
@keyframes halo{0%,100%{opacity:.8;transform:scale(1)}50%{opacity:1;transform:scale(1.15)}}
@media (prefers-reduced-motion: reduce){.f{opacity:0}.f:first-of-type{opacity:1}}
`;
  return svg(BW, BH, body, { css, title: `Place ${NOUN[type]} block in the valley` });
}

// ---------- main ----------
const plot = JSON.parse(readFileSync(PLOT_FILE, 'utf8'));
mkdirSync(OUT, { recursive: true });
const sizes = [];
for (const T of THEMES) {
  const s = plotSVG(T, plot);
  writeFileSync(`${OUT}/plot-${T.name}.svg`, s);
  sizes.push(`plot-${T.name} ${(s.length / 1024).toFixed(0)}KB`);
  for (const type of ['grass', 'water', 'stone', 'wood', 'lantern', 'flower']) {
    writeFileSync(`${OUT}/block-${type}-${T.name}.svg`, buttonSVG(T, type));
  }
}
console.log(`plot: ${plot.total} community blocks, ${plot.blocks.length} total · ${sizes.join(' · ')} · 12 block buttons`);

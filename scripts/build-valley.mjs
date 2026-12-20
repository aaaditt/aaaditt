// The hero: Aadit's valley rises out of the lake, ring by ring, the way the portfolio's
// voxel world does (Voxels.tsx rise shader), with his name dropping in letter by letter.
// Also writes data/island.json, the single source for the hero, the STL and the arcade.
//   node scripts/build-valley.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { themed, svg, shade, esc, SANS, MONO, DIALOG } from './valley/theme.mjs';
import { pixelText, nameLetters, textWidth } from './valley/font.mjs';
import { buildIsland, PROPS, PETALS, K, topColour, bodyColour, hash, toGrid } from './valley/world.mjs';

const W = 1000, H = 560;
const S = 10;                 // one block, in px across
const HS = S / 2;

// ---------- island ----------
const island = buildIsland();
writeFileSync('data/island.json', JSON.stringify(island).replace(/\],\[/g, '],\n['));
const N = island.size, C = (N - 1) / 2;
const col = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? null : island.cols[j * N + i]);

// The island's centre sits here on screen, at block height 0.
const OX = 700, OY = 182;
const P = (x, y, z) => [OX + (x - z) * S, OY + (x + z) * HS - y * S];
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- voxels: terrain columns + props ----------
const solid = new Map();             // "x,y,z" -> true (anything opaque)
const key = (x, y, z) => `${x},${y},${z}`;
const heights = (i, j) => { const c = col(i, j); return c ? c[0] : 0; };
const ringOf = (i, j) => Math.floor(Math.hypot(i - C, j - C) / 1.55);
const props = [];                    // {x,y,z,c,flag,ring}
const sprites = [];                  // lanterns: {i,j,h,ring}
const decals = [];                   // flowers: {i,j,h,c,ring}

for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const c = col(i, j);
  if (!c) continue;
  const [h, ground, prop] = c;
  const ring = ringOf(i, j);
  if (!prop) continue;
  if (prop === 'lantern') { sprites.push({ i, j, h, ring }); continue; }
  if (prop === 'flower') { decals.push({ i, j, h, ring, c: PETALS[Math.floor(hash(i, j, 26) * PETALS.length)] }); continue; }
  for (const [dx, dy, dz, colr, flag] of PROPS[prop]) {
    const x = i + dx, y = h + dy, z = j + dz;
    if (y < heights(x, z)) continue;
    props.push({ x, y, z, c: colr, flag, ring });
    if (flag !== 'deck') solid.set(key(x, y, z), true);
  }
}
const filled = (x, y, z) => y < heights(x, z) || solid.has(key(x, y, z));

// ---------- faces, bucketed by (diagonal, ring) for painter's order + the rise ----------
// Proof sketch: cubes on a grid viewed along (1,1,1) only overlap when they are on the same
// column (draw low first) or the later one has a larger x+z. So drawing diagonals back to
// front, and merging by colour inside each diagonal, is exact.
const groups = new Map();            // "k|ring" -> {k, ring, faces: [{c, d, cls}]}
const G = (x, z, ring) => {
  const id = `${x + z}|${ring}`;
  if (!groups.has(id)) groups.set(id, { k: x + z, ring, faces: [], tops: '' });
  return groups.get(id);
};
const top = (x, y, z) => { const [a, b] = P(x, y, z); return `M${f(a)} ${f(b)}l${S} ${HS}l${-S} ${HS}l${-S} ${-HS}z`; };
const left = (x, y0, y1, z) => { const [a, b] = P(x, y1, z + 1); return `M${f(a)} ${f(b)}l${S} ${HS}v${(y1 - y0) * S}l${-S} ${-HS}z`; };
const right = (x, y0, y1, z) => { const [a, b] = P(x + 1, y1, z + 1); return `M${f(a)} ${f(b)}l${S} ${-HS}v${(y1 - y0) * S}l${-S} ${HS}z`; };
// A window on a side face: an inset panel.
const winL = (x, y, z) => { const [a, b] = P(x + 0.3, y + 0.75, z + 1); return `M${f(a)} ${f(b)}l${0.4 * S} ${0.2 * S}v${0.45 * S}l${-0.4 * S} ${-0.2 * S}z`; };
const winR = (x, y, z) => { const [a, b] = P(x + 1, y + 0.75, z + 0.7); return `M${f(a)} ${f(b)}l${0.4 * S} ${-0.2 * S}v${0.45 * S}l${-0.4 * S} ${0.2 * S}z`; };

// Terrain columns. Water stands a little below the column top, so banks have a lip.
const heff = c => (c[1] === 'water' ? 0.8 : c[0]);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const c = col(i, j);
  if (!c) continue;
  const [, ground] = c;
  const h = heff(c);
  const ring = ringOf(i, j);
  const g = G(i, j, ring);
  const tc = topColour(i, j, ground), bc = bodyColour(ground);
  if (!solid.has(key(i, c[0], j))) {
    g.faces.push({ c: tc, d: top(i, h, j), t: 'top' });
    g.tops += top(i, h, j);
  }
  // Front-left (+z) and front-right (+x) sides, down to whichever is higher: the neighbour or
  // the waterline. Across a ring boundary the neighbour may still be under water, so draw it all.
  for (const [ni, nj, face, tag] of [[i, j + 1, left, 'L'], [i + 1, j, right, 'R']]) {
    const nb = col(ni, nj);
    const lo = nb && ringOf(ni, nj) === ring ? heff(nb) : 0;
    if (lo >= h) continue;
    const f2 = tag === 'L' ? 0.8 : 0.64;
    const cap = Math.max(lo, h - 1);
    g.faces.push({ c: tc, d: face(i, cap, h, j), t: tag, f: f2 });
    if (cap > lo) g.faces.push({ c: bc, d: face(i, lo, cap, j), t: tag, f: f2 });
  }
}
// Prop voxels.
for (const v of props) {
  const { x, y, z, c, flag, ring } = v;
  const g = G(x, z, ring);
  if (flag === 'deck') {
    // A plank slab just above the water, level with the beaches.
    g.faces.push({ c, d: top(x, 1.2, z), t: 'top' }, { c, d: left(x, 0.85, 1.2, z), t: 'L', f: 0.8 }, { c, d: right(x, 0.85, 1.2, z), t: 'R', f: 0.64 });
    const [a, b2] = P(x + 0.5, 1.2, z + 0.5);
    g.faces.push({ c: K.woodD, d: `M${f(a - 5)} ${f(b2 - 2.5)}l10 5v1l-10 -5z`, t: 'deco' });
    continue;
  }
  if (!filled(x, y + 1, z)) g.faces.push({ c, d: top(x, y + 1, z), t: 'top' });
  if (!filled(x, y, z + 1)) {
    g.faces.push({ c, d: left(x, y, y + 1, z), t: 'L', f: 0.8 });
    if (flag === 'win') g.faces.push({ c: 'WIN', d: winL(x, y, z), t: 'win' });
  }
  if (!filled(x + 1, y, z)) {
    g.faces.push({ c, d: right(x, y, y + 1, z), t: 'R', f: 0.64 });
    if (flag === 'win') g.faces.push({ c: 'WIN', d: winR(x, y, z), t: 'win' });
  }
  if (flag === 'lamp') g.faces.push({ c: 'LAMP', d: top(x, y + 1, z) + left(x, y, y + 1, z) + right(x, y, y + 1, z), t: 'lamp' });
}
// Shimmer on the river and the lake opening, kept in each water cell's own group so it is
// hidden by whatever stands in front.
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const c = col(i, j);
  if (!c || c[1] !== 'water' || c[2] || hash(i, j, 83) > 0.2) continue;
  const [x, y] = P(i + 0.5, 0.8, j + 0.5);
  const g = G(i, j, ringOf(i, j));
  (g.shimmer ||= []).push({ x: (x - 4).toFixed(0), y: (y - 1).toFixed(0), delay: (-hash(i, j, 84) * 3).toFixed(2) });
}
// Flowers: a tiny petal diamond on the grass.
for (const { i, j, h, ring, c } of decals) {
  const [a, b] = P(i + 0.5, h, j + 0.5);
  G(i, j, ring).faces.push({ c, d: `M${f(a)} ${f(b - 2)}l3 1.5l-3 1.5l-3 -1.5z`, t: 'deco' });
}

// ---------- theme colour mapping ----------
const NIGHT_GRASS = { '#86c25a': 0, '#7ab852': 1, '#92cc64': 2, '#80bd56': 3 };
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}
const paint = (T, c) => {
  if (T.name === 'day') return c;
  if (c in NIGHT_GRASS) return T.grass[NIGHT_GRASS[c]];
  if (c === '#4f9fd8') return T.water;
  if (c === '#3b84c0') return T.waterDeep;
  return mix(c, '#141b36', 0.5);
};

// ---------- render one theme ----------
function render(T) {
  const night = T.name === 'night';
  const bubbles = loadBubbles();
  const out = [];
  const css = [];

  // Sky.
  out.push(`<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${night
    ? `<stop offset="0" stop-color="#070b1a"/><stop offset=".55" stop-color="${T.skyTop}"/><stop offset="1" stop-color="${T.skyMid}"/>`
    : `<stop offset="0" stop-color="${T.skyTop}"/><stop offset=".5" stop-color="${T.skyMid}"/><stop offset=".86" stop-color="${T.haze}"/>`}</linearGradient>
<radialGradient id="lake" cx=".5" cy=".5" r=".5"><stop offset=".78" stop-color="${T.water}"/><stop offset=".88" stop-color="${T.water}" stop-opacity=".55"/><stop offset="1" stop-color="${T.water}" stop-opacity="0"/></radialGradient>
<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset=".2" stop-color="#fffbe8" stop-opacity=".75"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></radialGradient>
<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${T.window}" stop-opacity=".85"/><stop offset="1" stop-color="${T.window}" stop-opacity="0"/></radialGradient>
<radialGradient id="moonglow" cx=".5" cy=".5" r=".5"><stop offset=".3" stop-color="#fff6d8" stop-opacity=".35"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient>
</defs>`);
  out.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);

  if (night) {
    // Stars and a pixel moon.
    let d1 = '', d2 = '', d3 = '';
    for (let n = 0; n < 90; n++) {
      const x = Math.floor(hash(n, 1, 71) * W), y = Math.floor(hash(n, 2, 71) * 300);
      const s2 = hash(n, 3, 71) < 0.2 ? 3 : 2;
      const d = `M${x} ${y}h${s2}v${s2}h${-s2}z`;
      if (n % 3 === 0) d1 += d; else if (n % 3 === 1) d2 += d; else d3 += d;
    }
    out.push(`<path class="tw tw1" d="${d1}" fill="#fff6d8"/><path class="tw tw2" d="${d2}" fill="#fff6d8"/><path class="tw tw3" d="${d3}" fill="#cfe0ff"/>`);
    const mx = 905, my = 84;
    out.push(`<circle cx="${mx}" cy="${my}" r="70" fill="url(#moonglow)"/>`);
    const moon = [];
    for (let y = -6; y <= 6; y++) { let row = ''; for (let x = -6; x <= 6; x++) row += x * x + y * y <= 40 ? '#' : '.'; moon.push(row); }
    out.push(`<path d="${pixelRows(moon, 4, mx - 26, my - 26)}" fill="#f4ecd2"/>`);
    out.push(`<path d="${pixelRows(['##.', '###', '.#.'], 4, mx - 10, my - 12)}${pixelRows(['##', '##'], 4, mx + 8, my + 6)}${pixelRows(['#'], 4, mx - 14, my + 10)}" fill="#ddd2b0"/>`);
  } else {
    // A soft sun behind the haze.
    out.push(`<circle cx="900" cy="100" r="120" fill="url(#sun)"/><circle cx="900" cy="100" r="26" fill="#fffbe8"/>`);
  }

  // Distant hills on the horizon, stepped like voxels.
  const hillC = night ? '#141b38' : mix(T.skyMid, T.haze, 0.55);
  const hillC2 = night ? '#10162e' : mix(T.skyMid, T.haze, 0.25);
  out.push(`<path d="${hills(7, 330, 70, 40)}" fill="${hillC2}"/><path d="${hills(3, 352, 46, 26)}" fill="${hillC}"/>`);

  // Clouds (day) drifting; at night a couple of faint ones.
  const clouds = [[120, 70, 1.2, 70], [430, 40, 0.8, 95], [760, 130, 1.3, 80], [300, 30, 0.7, 110], [620, 70, 0.9, 120]];
  clouds.filter((_, n) => !night || n % 2 === 0).forEach(([x, y, sc, dur], n) => {
    out.push(`<g class="cl" style="animation-duration:${dur}s;animation-delay:${-n * 17}s"><g transform="translate(${x} ${y}) scale(${sc})" opacity="${night ? 0.09 : 0.95}">${cloud(n, night)}</g></g>`);
  });

  // The lake: behind the island (soft-edged), with ripples and shimmer...
  const [lx, ly0] = P(C + 0.5, 1, C + 0.5);
  const ly = ly0 + 6, rx = 372, ry = 172;
  const lakeFx = (clip) => {
    let sh = '';
    for (let n = 0; n < 34; n++) {
      const a = hash(n, 5, 81) * Math.PI * 2, rr = 0.6 + hash(n, 6, 81) * 0.3;
      const x = lx + Math.cos(a) * rx * rr, y = ly + Math.sin(a) * ry * rr;
      const w = 8 + Math.floor(hash(n, 7, 81) * 10);
      sh += `<rect class="sh" style="animation-delay:${(-hash(n, 8, 81) * 3).toFixed(2)}s" x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w}" height="2" fill="#fff"/>`;
    }
    return `<g${clip ? ' clip-path="url(#front)"' : ''}><ellipse class="rip" cx="${lx}" cy="${ly}" rx="${rx * 0.8}" ry="${ry * 0.8}" fill="none" stroke="#fff" stroke-opacity="${night ? 0.2 : 0.45}" stroke-width="2" stroke-dasharray="14 22"/><g opacity="${night ? 0.35 : 0.8}">${sh}</g></g>`;
  };
  out.push(`<ellipse cx="${lx}" cy="${ly}" rx="${rx}" ry="${ry}" fill="url(#lake)"/>`);
  out.push(lakeFx(false));

  // ...the island, ring by ring (river shimmer lives in each water cell's own group)...
  const order = [...groups.values()].sort((a, b) => a.k - b.k || a.ring - b.ring);
  for (const g of order) {
    const byColour = new Map();
    for (const fc of g.faces) {
      let fill;
      if (fc.c === 'WIN') fill = night ? T.window : K.glass;
      else if (fc.c === 'LAMP') fill = night ? T.window : K.fire;
      else fill = fc.f ? shade(paint(T, fc.c), fc.f) : paint(T, fc.c);
      const cls = fc.c === 'WIN' && night ? 'w' : fc.c === 'LAMP' && night ? 'w' : '';
      const id = fill + '|' + cls;
      byColour.set(id, (byColour.get(id) || '') + fc.d);
    }
    let body = '';
    for (const [id, d] of byColour) {
      const [fill, cls] = id.split('|');
      body += `<path${cls ? ` class="${cls}"` : ''} fill="${fill}" d="${d}"/>`;
    }
    for (const sp of sprites.filter(s => s.i + s.j === g.k && s.ring === g.ring)) body += lantern(T, sp);
    for (const w of g.shimmer || []) body += `<rect class="sh" style="animation-delay:${w.delay}s" x="${w.x}" y="${w.y}" width="8" height="2" fill="#fff" fill-opacity="${night ? 0.35 : 0.85}"/>`;
    if (g.tops) body += `<path class="fl" d="${g.tops}"/>`;
    out.push(`<g class="r r${g.ring}">${body}</g>`);
  }

  // ...and the lake again in front, solid (it lies wholly inside the back lake's opaque core, so
  // no double alpha), cut to below the island's front shore: the island's base is under water.
  out.push(`<clipPath id="front"><path d="${frontHole()}"/></clipPath><ellipse clip-path="url(#front)" cx="${lx}" cy="${ly}" rx="${(rx * 0.76).toFixed(0)}" ry="${(ry * 0.76).toFixed(0)}" fill="${T.water}"/>`);
  out.push(lakeFx(true));

  // Windmill sails, turning (the tower is in the voxels).
  out.push(windmillSails(T));

  // The character on the lookout, waving, and his speech bubble.
  out.push(character(T, bubbles));

  // Name, kicker and subtitle.
  out.push(title(T));

  // Cinema bars, opening.
  out.push(`<rect class="bar bt" width="${W}" height="64" fill="#0c0f14"/><rect class="bar bb" y="${H - 64}" width="${W}" height="64" fill="#0c0f14"/>`);

  // ---------- motion ----------
  const RISE0 = 0.55, STEP = 0.12, DUR = 0.85;
  const maxRing = Math.max(...order.map(g => g.ring));
  css.push(`.r{animation:rise ${DUR}s cubic-bezier(.3,1.5,.5,1) both}`);
  css.push(`.fl{fill:#ffd08a;opacity:0;animation:flash ${DUR}s ease-out both}`);
  for (let r = 0; r <= maxRing; r++) css.push(`.r${r},.r${r}>.fl{animation-delay:${(RISE0 + r * STEP).toFixed(2)}s}`);
  css.push(`@keyframes rise{0%{transform:translateY(90px);opacity:0}25%{opacity:1}100%{transform:none;opacity:1}}`);
  css.push(`@keyframes flash{0%,45%{opacity:0}62%{opacity:.75}100%{opacity:0}}`);
  css.push(`.bar{transform-box:fill-box;animation:bars .9s cubic-bezier(.4,0,.2,1) .25s both}.bt{transform:translateY(-101%)}.bb{transform:translateY(101%)}`);
  css.push(`@keyframes bars{from{transform:none}}`);
  css.push(`.cl{animation:drift 80s linear infinite}@keyframes drift{from{transform:translateX(-420px)}to{transform:translateX(1100px)}}`);
  css.push(`.sh{opacity:0;animation:shim 3s ease-in-out infinite}@keyframes shim{0%,100%{opacity:0}50%{opacity:.9}}`);
  css.push(`.rip{transform-box:fill-box;transform-origin:center;animation:rip 6s ease-in-out infinite}@keyframes rip{0%,100%{transform:scale(1);opacity:.6}50%{transform:scale(1.04);opacity:.2}}`);
  css.push(`.tw{animation:tw 3s ease-in-out infinite}.tw2{animation-duration:4.3s;animation-delay:-1s}.tw3{animation-duration:2.4s;animation-delay:-2s}@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}`);
  css.push(`.w{animation:glow 3.2s ease-in-out infinite}@keyframes glow{0%,100%{opacity:1}50%{opacity:.72}}`);
  css.push(`.halo{transform-box:fill-box;transform-origin:center;animation:halo 2.6s ease-in-out infinite}@keyframes halo{0%,100%{opacity:.9;transform:scale(1)}50%{opacity:.55;transform:scale(.85)}}`);
  css.push(`.sail{transform-box:fill-box;transform-origin:center;animation:spin 7s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}`);
  // Name: each letter drops in with a bounce, 0.09s apart (as the portfolio's wordmark).
  const NAME0 = 1.25;
  css.push(`.L{animation:drop .7s cubic-bezier(.3,1.5,.5,1) both}@keyframes drop{0%{transform:translateY(-110px);opacity:0}30%{opacity:1}100%{transform:none;opacity:1}}`);
  for (let n = 0; n < 5; n++) css.push(`.L${n}{animation-delay:${(NAME0 + n * 0.09).toFixed(2)}s}`);
  css.push(`.up{animation:up .7s cubic-bezier(.2,.8,.2,1) both}@keyframes up{from{transform:translateY(16px);opacity:0}}`);
  css.push(`.k{animation-delay:1.1s}.p{animation-delay:1.95s}`);
  // Character pops up once his ring has landed; then waves on a loop.
  const charAt = RISE0 + ringOf(LOOK.i, LOOK.j) * STEP + DUR * 0.6;
  css.push(`.ch{transform-box:fill-box;transform-origin:50% 100%;animation:pop .5s cubic-bezier(.3,1.6,.5,1) ${charAt.toFixed(2)}s both}@keyframes pop{from{transform:scale(.2,0);opacity:0}}`);
  css.push(`.arm{transform-box:fill-box;transform-origin:15% 90%;animation:wave 1.6s ease-in-out infinite}@keyframes wave{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(18deg)}}`);
  css.push(`.bob{animation:bob 2.4s ease-in-out infinite}@keyframes bob{0%,100%{transform:none}50%{transform:translateY(-2px)}}`);
  // Bubbles: one at a time, 3s each, forever.
  const B0 = charAt + 0.5, per = 3, total = per * bubbles.length;
  const a = (100 / bubbles.length).toFixed(2);
  css.push(`.bu{opacity:0;transform-box:fill-box;transform-origin:30% 100%;animation:bub ${total}s ease-in-out infinite both}.bu0{opacity:1}`);
  css.push(`@keyframes bub{0%{opacity:0;transform:scale(.6)}${(a * 0.08).toFixed(2)}%{opacity:1;transform:none}${(a * 0.9).toFixed(2)}%{opacity:1;transform:none}${a}%{opacity:0;transform:scale(.9)}100%{opacity:0}}`);
  bubbles.forEach((_, n) => css.push(`.bu${n}{animation-delay:${(B0 + n * per).toFixed(2)}s}`));

  return svg(W, H, out.join(''), {
    css: css.join(''),
    title: 'Aadit Chandra: a voxel valley rises out of a lake while the name AADIT drops in. Computer Science student at BITS Pilani Dubai.',
  });
}

// ---------- pieces ----------
function pixelRows(rows, px, x0, y0) {
  let d = '';
  rows.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (row[c] !== '#') { c++; continue; }
      let e = c;
      while (e < row.length && row[e] === '#') e++;
      d += `M${x0 + c * px} ${y0 + r * px}h${(e - c) * px}v${px}h${-(e - c) * px}z`;
      c = e;
    }
  });
  return d;
}

function hills(seed, base, amp, step) {
  let d = `M0 ${H}V${base}`;
  for (let x = 0; x < W; x += step) {
    const y = base - Math.round((0.35 + 0.65 * (Math.sin(x / 140 + seed) * 0.5 + 0.5) * (0.6 + 0.4 * hash(x, seed, 91))) * amp / 6) * 6;
    d += `V${y}H${x + step}`;
  }
  return d + `V${H}z`;
}

function cloud(n, night) {
  // A few cuboids, drawn as flat iso blocks (top + two sides) at cloud scale.
  const parts = [[0, 0, 0, 8, 2, 3], [1, 2, 0.5, 5, 1, 2], [6, 0.6, -0.5, 3, 1.4, 2.5]];
  if (n % 2) parts.push([-2, 0, 1, 3, 1.2, 2]);
  const s = 7, hs = 3.5;
  const p = (x, y, z) => `${f((x - z) * s)} ${f((x + z) * hs - y * s)}`;
  let t = '', l = '', r = '';
  for (const [x, y, z, w, h, d] of parts) {
    t += `M${p(x, y + h, z)}L${p(x + w, y + h, z)}L${p(x + w, y + h, z + d)}L${p(x, y + h, z + d)}z`;
    l += `M${p(x, y + h, z + d)}L${p(x + w, y + h, z + d)}L${p(x + w, y, z + d)}L${p(x, y, z + d)}z`;
    r += `M${p(x + w, y + h, z)}L${p(x + w, y + h, z + d)}L${p(x + w, y, z + d)}L${p(x + w, y, z)}z`;
  }
  return `<path fill="${night ? '#c9d3ff' : '#ffffff'}" d="${t}"/><path fill="${night ? '#aab6e6' : '#e6eef3'}" d="${l}"/><path fill="${night ? '#8f9cd0' : '#d3dfe8'}" d="${r}"/>`;
}

/** Everything below the island's front shoreline (at the waterline), as one closed path: the hole
 *  the front lake is cut with, so water covers only the island's submerged base. */
function frontHole() {
  const env = new Map(); // screen X node -> lowest Y of the footprint there
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!col(i, j)) continue;
    for (const [a, b] of [[i, j + 1], [i + 1, j + 1], [i + 1, j]]) {
      const [X, Y] = P(a, 1, b);
      if (!env.has(X) || env.get(X) < Y) env.set(X, Y);
    }
  }
  const xs = [...env.keys()].sort((a, b) => a - b);
  // Walk counter to the ellipse's direction so even-odd cuts it cleanly.
  return `M${f(xs[0])} ${H + 50}` + xs.map(X => `L${f(X)} ${f(env.get(X))}`).join('') + `L${f(xs[xs.length - 1])} ${H + 50}z`;
}

/** The island's outline at the waterline (block height 1), as a closed path. */
function footprint() {
  const inside = (i, j) => !!col(i, j);
  const edges = new Map(); // start "i,j" -> end [i,j] (grid corners), counter-clockwise
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!inside(i, j)) continue;
    if (!inside(i, j - 1)) edges.set(`${i},${j}`, [i + 1, j]);
    if (!inside(i + 1, j)) edges.set(`${i + 1},${j}`, [i + 1, j + 1]);
    if (!inside(i, j + 1)) edges.set(`${i + 1},${j + 1}`, [i, j + 1]);
    if (!inside(i - 1, j)) edges.set(`${i},${j + 1}`, [i, j]);
  }
  let d = '';
  while (edges.size) {
    const [startKey] = edges.keys();
    let cur = startKey.split(',').map(Number);
    const pts = [];
    for (let guard = 0; guard < 10000; guard++) {
      const k = `${cur[0]},${cur[1]}`;
      const nxt = edges.get(k);
      if (!nxt) break;
      edges.delete(k);
      pts.push(cur);
      cur = nxt;
    }
    d += 'M' + pts.map(([i, j]) => P(i, 1, j).map(f).join(' ')).join('L') + 'z';
  }
  return d;
}

function lantern(T, { i, j, h }) {
  const [x, y] = P(i + 0.5, h, j + 0.5);
  const night = T.name === 'night';
  const post = night ? '#0c1222' : K.navyD;
  let s = '';
  if (night) s += `<circle class="halo" cx="${f(x)}" cy="${f(y - 17)}" r="16" fill="url(#halo)"/>`;
  s += `<path fill="${post}" d="M${f(x - 1)} ${f(y - 14)}h2v14h-2zM${f(x - 4)} ${f(y - 22)}h8v2h-8z"/>`;
  s += `<path${night ? ' class="w"' : ''} fill="${night ? T.window : K.fire}" d="M${f(x - 3)} ${f(y - 20)}h6v6h-6z"/>`;
  return s;
}

function windmillSails(T) {
  const g = island.cols.findIndex(c => c && c[2] === 'windmill');
  if (g < 0) return '';
  const i = g % N, j = Math.floor(g / N), h = col(i, j)[0];
  // Hub on the front of the tower's 5th block, facing the viewer.
  const [x, y] = P(i + 1, h + 4.5, j + 1);
  const night = T.name === 'night';
  const sail = night ? '#9aa2bf' : K.white, arm = night ? '#3a3020' : K.wood;
  let d1 = '', d2 = '';
  for (let q = 0; q < 4; q++) {
    const rot = (px, py) => { const a = q * Math.PI / 2; return [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)]; };
    const rect = (x0, y0, w, h2) => { const pts = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h2], [x0, y0 + h2]].map(([a, b]) => rot(a, b)); return 'M' + pts.map(([a, b]) => `${f(a)} ${f(b)}`).join('L') + 'z'; };
    d1 += rect(-1.5, -30, 3, 30);
    d2 += rect(1.5, -28, 8, 22);
  }
  return `<g transform="translate(${f(x)} ${f(y)})"><g class="r r${ringOf(i, j)}"><g class="sail"><path fill="${arm}" d="${d1}"/><path fill="${sail}" d="${d2}"/><rect x="-3" y="-3" width="6" height="6" fill="${K.woodD}"/></g></g></g>`;
}

// The lookout: the character stands just in front of it, like the portfolio's landing shot.
const LOOK = (() => { const g = toGrid(0.8, 25.5); return { i: Math.round(g.i), j: Math.round(g.j) }; })();

function character(T, bubbles) {
  const h = col(LOOK.i, LOOK.j)[0];
  const [x, y] = P(LOOK.i + 0.5, h, LOOK.j + 0.5);
  // Pixel person after Character.tsx: black curly hair, warm skin, navy hoodie with a white tee,
  // charcoal trousers, white trainers. 3px pixels.
  const px = 3;
  const pal = { H: '#1f1a1b', h: '#3b2e2a', S: '#a9744b', s: '#93623e', E: '#2a1d18', M: '#5a2a22', N: '#34447a', D: '#2a3763', W: '#f1eee6', P: '#2a2b33', O: '#ecebe6' };
  const body = [
    '..hHHhHH..',
    '.HHHHHHHH.',
    'HHhHHHHhHH',
    'HHSSSSSSHH',
    '.SSESSESS.',
    '.SSSSSSSS.',
    '.sSSMMSSs.',
    '..SSSSSS..',
    '.DNNWWNND.',
    'NNNNWWNNN.',
    'NNNNNNNNN.',
    'SNNDNNDNN.',
    '.NNNNNNNN.',
    '..PPPPPP..',
    '..PP..PP..',
    '..PP..PP..',
    '.OOO..OOO.',
  ];
  const arm = ['NN', 'NN', 'NN', 'NN', 'SS'];
  const w = body[0].length * px, hgt = body.length * px;
  const ox = x - w / 2, oy = y - hgt - 2;
  const layer = (rows, x0, y0) => {
    const byC = {};
    rows.forEach((row, r) => [...row].forEach((ch, c2) => { if (pal[ch]) byC[ch] = (byC[ch] || '') + `M${f(x0 + c2 * px)} ${f(y0 + r * px)}h${px}v${px}h${-px}z`; }));
    return Object.entries(byC).map(([ch, d]) => `<path fill="${T.name === 'night' && ch !== 'O' && ch !== 'W' ? shade(pal[ch], 0.82) : pal[ch]}" d="${d}"/>`).join('');
  };
  const shadow = `<ellipse cx="${f(x)}" cy="${f(y - 1)}" rx="13" ry="4" fill="#000" opacity=".22"/>`;
  const armSvg = `<g class="arm">${layer(arm, ox + w - px * 1, oy + 8 * px - 4 * px)}</g>`;
  // Speech bubble above-right of his head.
  const bx = x + 10, by = oy - 18;
  const bub = bubbles.map((msg, n) => {
    const lines = wrap(msg.toUpperCase(), 15);
    const tw = Math.max(...lines.map(l => textWidth(l, 2)));
    const bw = tw + 24, bh = lines.length * 18 + 14;
    const x0 = bx - 18, y0 = by - bh;
    let s = `<g class="bu bu${n}">`;
    s += DIALOG(T, x0, y0, bw, bh, { r: 4, off: 3 });
    s += `<path d="M${x0 + 14} ${y0 + bh - 1.5}l6 10l7 -10z" fill="${T.panel}" stroke="${T.edge}" stroke-width="2.5" stroke-linejoin="round"/><rect x="${x0 + 13}" y="${y0 + bh - 4}" width="16" height="4" fill="${T.panel}"/>`;
    lines.forEach((l, k) => { s += `<path fill="${T.panelInk}" d="${pixelText(l, x0 + 12, y0 + 10 + k * 18, 2)}"/>`; });
    return s + '</g>';
  }).join('');
  return `<g class="ch">${shadow}<g class="bob">${layer(body, ox, oy)}${armSvg}</g></g>${bub}`;
}

function wrap(s, n) {
  const words = s.split(' '), lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + ' ' + w).length > n) lines.push(w); else lines[lines.length - 1] = cur ? cur + ' ' + w : w;
  }
  return lines;
}

function title(T) {
  const night = T.name === 'night';
  const x0 = 48, y0 = 146, px = 11;
  const { letters, width } = nameLetters('AADIT', x0, y0, px, 2);
  const outline = night ? '#0a0f1d' : '#17202b';
  let name = '';
  letters.forEach((L, n) => {
    name += `<g class="L L${n}">`
      + `<path d="${L.d}" fill="${night ? '#33416b' : outline}" stroke="${night ? '#33416b' : outline}" stroke-width="8" stroke-linejoin="miter" transform="translate(6 6)"/>`
      + `<path d="${L.d}" fill="${outline}" stroke="${outline}" stroke-width="8" stroke-linejoin="miter"/>`
      + `<path d="${L.d}" fill="#ffffff"/>`
      + '</g>';
  });
  const kicker = `<g class="up k"><path fill="${night ? T.ink : T.navy}" d="${pixelText('PORTFOLIO · DESIGN × ENGINEERING'.replace('·', '-'), x0 + 2, y0 - 28, 2)}"/></g>`;
  // Subtitle on the portfolio's cream panel.
  const pw = 372, ph = 104, py = y0 + 7 * px + 34;
  const lines = ['Computer Science student at BITS', 'Pilani Dubai. I design and build AI', 'agents, data systems and web apps.'];
  let panel = `<g class="up p">${DIALOG(T, x0, py, pw, ph, { r: 3, off: 5 })}`;
  panel += `<text x="${x0 + 20}" y="${py + 32}" style="${SANS.replace(/"/g, "'")};font-size:17px;font-weight:600" fill="${T.panelInk}">`
    + lines.map((l, k) => `<tspan x="${x0 + 20}" dy="${k ? 24 : 0}">${esc(l)}</tspan>`).join('') + '</text>';
  panel += '</g>';
  // A small hint under the panel.
  const hint = `<g class="up p"><path fill="${night ? T.inkSoft : T.ink}" opacity=".8" d="${pixelText('▶ SCROLL TO EXPLORE THE VALLEY', x0 + 2, py + ph + 22, 2)}"/></g>`;
  void width;
  return kicker + name + panel + hint;
}

function loadBubbles() {
  const fallback = ['Pick a build!', 'Scroll for the good stuff', 'Try the Arcade!', 'Built in Dubai'];
  try {
    if (!existsSync('data/site.json')) return fallback;
    const site = JSON.parse(readFileSync('data/site.json', 'utf8'));
    return Array.isArray(site.bubbles) && site.bubbles.length ? site.bubbles.slice(0, 6) : fallback;
  } catch { return fallback; }
}

themed('valley-hero', render);
for (const t of ['day', 'night']) {
  const n = readFileSync(`assets/valley-hero-${t}.svg`).length;
  console.log(`valley-hero-${t}.svg ${(n / 1024).toFixed(1)} KB`);
}
console.log(`island.json ${(readFileSync('data/island.json').length / 1024).toFixed(1)} KB, ${groups.size} groups`);

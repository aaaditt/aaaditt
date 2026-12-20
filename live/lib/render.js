// The live sky strip: a 1000x180 panorama of the valley whose sky follows the real
// sun over Dubai. Pure: data in, SVG string out. Tokens mirror scripts/valley/theme.mjs.
import { pixelText, textWidth, pixelPath } from './pixel.js';
import { sunPosition, moonPosition, skyPhase, dubaiClock } from './astro.js';

export const W = 1000, H = 180;
const HORIZON = 132;   // sea-level line the sun sets behind

// Panel tokens, as in theme.mjs (DAY / NIGHT) — the GitHub light/dark theme, not the sky.
const PANEL = {
  day: { panel: '#fffcf4', ink: '#17202b', soft: '#485465', edge: '#27374d', shadow: 'rgba(23,32,43,.35)', accent: '#a8432f' },
  night: { panel: '#0d1322', ink: '#f4f1e8', soft: 'rgba(244,241,232,.76)', edge: 'rgba(244,241,232,.55)', shadow: 'rgba(0,0,0,.55)', accent: '#ffc56b' },
};
const RUST = '#c8553d';
const MONO = `font-family:'Geist Mono',ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace`;
const REDUCED = '@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}';

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- colour ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Sky keyframes by solar altitude: [alt, zenith, middle, horizon].
const SKY = [
  [-90, '#070b1a', '#0d1328', '#141b38'],
  [-18, '#0b1024', '#121a36', '#1a2140'],
  [-12, '#101736', '#1d2350', '#2e2f62'],
  [-6, '#1d2a5c', '#46407a', '#a65f7e'],
  [-2, '#2b4884', '#7d6a9e', '#f08a5d'],
  [2, '#4475b8', '#d79a86', '#ffad5a'],
  [8, '#5a9ddc', '#a8c9e6', '#ffd29a'],
  [20, '#5fb4ee', '#a9dcf7', '#eef0dc'],
  [90, '#3f9fe6', '#9bd3f6', '#e4f1ea'],
];
function skyAt(alt, rising) {
  let i = 0;
  while (i < SKY.length - 2 && alt > SKY[i + 1][0]) i++;
  const [a0, ...c0] = SKY[i], [a1, ...c1] = SKY[i + 1];
  const t = clamp01((alt - a0) / (a1 - a0));
  let cols = c0.map((c, k) => mix(c, c1[k], t));
  // dawn is a little cooler and pinker than dusk
  if (rising && alt > -10 && alt < 10) cols = cols.map((c, k) => mix(c, ['#4a5f9e', '#b48ab8', '#ffb3a0'][k], 0.18));
  return cols;
}

function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Azimuth -> x across the panorama (we face south: east on the left, west on the right). */
const azX = az => 30 + (Math.max(55, Math.min(305, az)) - 55) / 250 * (W - 60);
const SKYLINE = 104;   // where the far hills meet the sky: the sun sets behind them
const altY = alt => SKYLINE - Math.max(-10, alt) / 90 * (SKYLINE - 20);

/** A pixel disc (r in cells), optionally with a moon's terminator. */
function disc(cx, cy, r, px, litFn) {
  let lit = '', dark = '';
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (i * i + j * j > r * r + r * 0.6) continue;
    const x = cx + i * px - px / 2, y = cy + j * px - px / 2;
    const cell = `M${x.toFixed(1)} ${y.toFixed(1)}h${px}v${px}h${-px}z`;
    if (!litFn || litFn(i / (r + 0.5), j / (r + 0.5))) lit += cell; else dark += cell;
  }
  return { lit, dark };
}

// ---------- landscape ----------
/** Stepped hill silhouette: column heights from layered hashes, 10px columns. */
function ridge(seed, base, amp, step = 10, row = 4) {
  let d = `M0 ${H}`, prev = null;
  for (let x = 0; x <= W; x += step) {
    const u = x / W;
    const h = base + amp * (0.55 * Math.sin(u * 6.1 + seed) + 0.3 * Math.sin(u * 13.7 + seed * 2.3) + 0.15 * ((hash(`${seed}:${x}`) % 100) / 100 - 0.5));
    const y = Math.round((H - h) / row) * row;
    if (prev !== y) d += `L${x} ${prev ?? y}L${x} ${y}`;
    prev = y;
  }
  return d + `L${W} ${prev}L${W} ${H}z`;
}

function house(x, y, wall, roof, win, lit, k) {
  // a voxel cottage in side view: wall, stepped roof, two windows, a door
  let s = `<path fill="${wall}" d="M${x} ${y - 18}h28v18h-28z"/>`;
  s += `<path fill="${roof}" d="M${x - 3} ${y - 22}h34v4h-34zM${x + 1} ${y - 26}h26v4h-26zM${x + 6} ${y - 30}h16v4h-16z"/>`;
  s += `<path fill="${win}"${lit ? ` class="win w${k % 3}"` : ''} d="M${x + 4} ${y - 14}h6v6h-6zM${x + 18} ${y - 14}h6v6h-6z"/>`;
  s += `<path fill="${mix(roof, '#000000', 0.35)}" d="M${x + 11} ${y - 8}h6v8h-6z"/>`;
  return s;
}
function tree(x, y, leaf, trunk) {
  return `<path fill="${trunk}" d="M${x + 6} ${y - 10}h4v10h-4z"/><path fill="${leaf}" d="M${x} ${y - 22}h16v12h-16zM${x + 3} ${y - 27}h10v5h-10z"/>`;
}

// ---------- main render ----------
export function renderSky({ ms, theme, nowLine, push, status }) {
  const sun = sunPosition(ms), moon = moonPosition(ms);
  const phase = skyPhase(sun);
  const rising = sun.az < 180;
  const [zen, mid, hor] = skyAt(sun.alt, rising);
  const P = PANEL[theme] ?? PANEL.day;
  const day = smooth(-10, 8, sun.alt);                  // 0 night .. 1 full day
  const warm = Math.exp(-(((sun.alt - 1) / 7) ** 2));  // golden light near the horizon
  const lightsOn = sun.alt < -2;
  const L = c => mix(mix(c, '#0e1530', (1 - day) * 0.62), '#ff9a50', warm * 0.22);

  let o = `<defs>`
    + `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${zen}"/><stop offset=".55" stop-color="${mid}"/><stop offset=".8" stop-color="${hor}"/></linearGradient>`
    + `<radialGradient id="sg"><stop offset="0" stop-color="#fff3c4" stop-opacity=".9"/><stop offset=".3" stop-color="${sun.alt < 8 ? '#ffb347' : '#fff3c4'}" stop-opacity=".35"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="mg"><stop offset="0" stop-color="#dfe6ff" stop-opacity=".45"/><stop offset="1" stop-color="#dfe6ff" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="lg"><stop offset="0" stop-color="#ffc56b" stop-opacity=".8"/><stop offset="1" stop-color="#ffc56b" stop-opacity="0"/></radialGradient>`
    + `<clipPath id="c"><rect width="${W}" height="${H}" rx="14"/></clipPath></defs>`
    + `<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="url(#s)"/>`;

  // stars, fading in through twilight
  const starA = 1 - smooth(-14, -5, sun.alt);
  if (starA > 0.02) {
    let st = '';
    for (let i = 0; i < 70; i++) {
      const h = hash(`st${i}`), x = h % W, y = (h >>> 10) % 118, r = (h >>> 20) % 4 === 0 ? 2 : 1.3;
      st += `<rect class="tw t${i % 3}" x="${x}" y="${y}" width="${r}" height="${r}"/>`;
    }
    o += `<g fill="#f4f1e8" opacity="${starA.toFixed(2)}">${st}</g>`;
  }

  // moon (with its real phase), when it is up
  if (moon.alt > -4) {
    const mx = azX(moon.az), my = altY(moon.alt), waxing = moon.phase < 180;
    const c = Math.cos(moon.phase * Math.PI / 180);
    const d = disc(mx, my, 6, 2.5, (u, v) => {
      const w = Math.sqrt(Math.max(0, 1 - v * v)), t = c * w;
      return waxing ? u > t : -u > t;
    });
    const dayFade = 0.55 + 0.45 * (1 - day);
    o += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="34" fill="url(#mg)" opacity="${(1 - day).toFixed(2)}"/>`
      + `<g opacity="${dayFade.toFixed(2)}"><path fill="${day > 0.5 ? '#ffffff' : '#334066'}" fill-opacity="${day > 0.5 ? 0.25 : 0.8}" d="${d.dark}"/><path fill="#f4f1e8" d="${d.lit}"/></g>`;
  }

  // sun
  if (sun.alt > -4) {
    const sx = azX(sun.az), sy = altY(sun.alt);
    const core = sun.alt < 4 ? '#ff7a3d' : sun.alt < 12 ? '#ffb347' : '#fff1b8';
    const d = disc(sx, sy, 6, 3);
    o += `<circle class="sun" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="70" fill="url(#sg)"/><path fill="${core}" d="${d.lit}"/>`;
  }

  // clouds by day, drifting
  if (day > 0.3) {
    const cl = (x, y, k) => `<path class="cl c${k}" fill="${mix('#ffffff', hor, 0.25 + warm * 0.4)}" fill-opacity="${(0.8 * day).toFixed(2)}" d="M${x} ${y + 10}h70v10h-70zM${x + 10} ${y}h40v10h-40zM${x + 46} ${y + 5}h16v6h-16z"/>`;
    o += cl(120, 26, 0) + cl(600, 14, 1) + cl(840, 48, 2);
  }

  // far hills (hazy), near hills (grass voxels), sea strip, ground
  o += `<path fill="${mix(L('#7d819a'), hor, 0.5)}" d="${ridge(1.3, 78, 34, 20, 6)}"/>`;
  o += `<path fill="${mix(L('#6f8a8e'), hor, 0.3)}" d="${ridge(2.9, 62, 24, 16, 6)}"/>`;
  o += `<path fill="${mix(L('#5a7f4a'), hor, 0.15)}" d="${ridge(4.1, 44, 18, 12)}"/>`;
  o += `<path fill="${L('#4f9fd8')}" d="M0 ${HORIZON + 14}h${W}v${H - HORIZON - 14}h-${W}z"/>`;
  o += `<path fill="${L('#7ab852')}" d="${ridge(7.7, 26, 10, 8)}"/>`;
  o += `<path fill="${L('#8a6748')}" d="M0 ${H - 10}h${W}v10h-${W}z"/>`;

  // the valley's cottages and trees along the ridge
  const groundY = x => { const m = ridge(7.7, 26, 10, 8).match(new RegExp(`L${Math.floor(x / 8) * 8} (\\d+)`)); return m ? +m[1] : H - 26; };
  const wall = L('#efe3c8'), roof = L(RUST), leaf = L('#4f9a4d'), trunk = L('#6f4e37');
  const win = lightsOn ? '#ffc070' : L('#9fd3e6');
  let town = '', glow = '';
  [64, 196, 752, 884].forEach((x, k) => {
    const y = groundY(x);
    town += house(x, y, wall, roof, win, lightsOn, k);
    if (lightsOn) glow += `<circle cx="${x + 14}" cy="${y - 10}" r="26" fill="url(#lg)" opacity=".45"/>`;
  });
  [22, 112, 160, 250, 730, 820, 940, 968].forEach(x => { town += tree(x, groundY(x), leaf, trunk); });
  // lantern posts
  [138, 860].forEach(x => {
    const y = groundY(x);
    town += `<path fill="${L('#5e4630')}" d="M${x} ${y - 18}h3v18h-3z"/><path fill="${lightsOn ? '#ffd889' : L('#f6d27c')}" d="M${x - 3} ${y - 25}h9v7h-9z"/><path fill="${L('#27374d')}" d="M${x - 4} ${y - 27}h11v2h-11z"/>`;
    if (lightsOn) glow += `<circle class="lamp" cx="${x + 1.5}" cy="${y - 21}" r="20" fill="url(#lg)"/>`;
  });
  o += glow + town;

  // ---------- the dialog panel ----------
  const pw = 420, ph = 70, px = Math.round((W - pw) / 2), py = 98;
  o += `<rect x="${px + 5}" y="${py + 5}" width="${pw}" height="${ph}" rx="6" fill="${P.shadow}"/>`
    + `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="${P.panel}" stroke="${P.edge}" stroke-width="2.5"/>`;
  const clock = `DUBAI ${dubaiClock(ms)}`;
  o += `<path fill="${P.ink}" d="${pixelText(clock, px + 16, py + 12, 3)}"/>`;
  const cw = textWidth(clock, 3);
  o += `<path fill="${P.accent}" d="${pixelText(phase, px + 16 + cw + 14, py + 19, 2)}"/>`;
  if (status) {
    const sw = textWidth(status, 1) + 16;
    o += `<rect x="${px + pw - sw - 12}" y="${py + 11}" width="${sw}" height="15" rx="3" fill="${RUST}"/>`
      + `<path class="rec" fill="#fffcf4" d="${pixelText(status, px + pw - sw - 4, py + 15, 1)}"/>`;
  }
  const line = (y, label, text) =>
    `<text x="${px + 16}" y="${y}" style="${MONO};font-size:13px" fill="${P.soft}">${esc(label)}<tspan fill="${P.ink}">${esc(text)}</tspan></text>`;
  o += line(py + 48, 'now  ', clip(nowLine, 50));
  o += line(py + 64, 'push ', clip(push, 50));
  o += `</g>`;

  const css = `.tw{animation:tw 3.4s ease-in-out infinite}.t1{animation-delay:1.2s}.t2{animation-delay:2.3s}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}
.cl{animation:cl 60s linear infinite alternate}.c1{animation-duration:80s}.c2{animation-duration:70s}
@keyframes cl{from{transform:translateX(0)}to{transform:translateX(70px)}}
.sun{transform-box:fill-box;transform-origin:center;animation:sun 5s ease-in-out infinite}
@keyframes sun{0%,100%{opacity:.85;transform:scale(1)}50%{opacity:1;transform:scale(1.06)}}
.lamp{transform-box:fill-box;transform-origin:center;animation:lamp 2.6s ease-in-out infinite}
@keyframes lamp{0%,100%{opacity:.8}50%{opacity:1}}
.rec{animation:rec 1.6s steps(1,end) infinite}@keyframes rec{0%{opacity:1}50%{opacity:.35}}
${REDUCED}`;
  const title = `Live sky over Dubai at ${dubaiClock(ms)} (${phase.toLowerCase()})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>${css}</style>${o}</svg>`;
}

const clip = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

/** Used when anything at all goes wrong: still a valid, on-brand image. */
export function fallbackSky(ms = Date.now(), theme = 'night') {
  const P = PANEL[theme] ?? PANEL.night;
  let clock = '--:--';
  try { clock = dubaiClock(ms); } catch { /* keep dashes */ }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sky over Dubai"><title>Sky over Dubai</title>`
    + `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1328"/><stop offset="1" stop-color="#2e2f62"/></linearGradient></defs>`
    + `<rect width="${W}" height="${H}" rx="14" fill="url(#s)"/>`
    + `<path fill="#3c6838" d="M0 150h1000v30h-1000z"/>`
    + `<rect x="276" y="62" width="448" height="56" rx="6" fill="${P.panel}" stroke="${P.edge}" stroke-width="2.5"/>`
    + `<path fill="${P.ink}" d="${pixelText(`DUBAI ${clock}`, 292, 80, 3)}"/>`
    + `</svg>`;
}

export { pixelPath };

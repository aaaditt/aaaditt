#!/usr/bin/env node
// Case-file headers for the six flagship projects: assets/case-<slug>-{day,night}.svg.
// A portfolio dialog panel: eyebrow, pixel title, pitch, stack chips, a looping pixel
// glyph for the project, and metric tiles whose digits roll like an odometer, once, then hold.
// Reads data/projects.json (v2: flagships[]); falls back to a built-in copy so it always runs.
import { readFileSync, existsSync } from 'node:fs';
import { themed, svg, DIALOG, esc, SANS as SANS_, MONO as MONO_, pixelPath } from './valley/theme.mjs';
import { pixelText, textWidth, glyph } from './valley/font.mjs';

// The shared font stacks quote family names with "; inside style="…" attributes they must be '.
const SANS = SANS_.replace(/"/g, "'");
const MONO = MONO_.replace(/"/g, "'");

// ---------- data ----------
// Same shape as data/projects.json v2 `flagships[]`. Facts from the portfolio's projects.ts.
const FALLBACK = [
  { slug: 'groundtruth', name: 'GroundTruth', year: 2026, context: null,
    pitch: "Reads the day of the week, and the days that break a city's rhythm, from seismic noise alone.",
    stack: ['Python', 'Machine learning', 'Signal processing', 'JavaScript'],
    metrics: [
      { value: '94.9', unit: '%', label: 'median balanced accuracy, weekday vs weekend, 149 cities' },
      { value: '96', unit: '%', label: 'the exact weekday, across 33 cities' },
      { value: '83', unit: '%', label: 'on cities the model never saw' }] },
  { slug: 'ghost-fleet', name: 'Ghost Fleet', year: 2026, context: 'Nova 2026 · reached the national Grand Finale',
    pitch: 'Finds ships in satellite radar and screens the sanctioned shadow-fleet tankers among them.',
    stack: ['Python', 'Machine learning', 'Maps', 'Data visualisation'],
    metrics: [
      { value: '0.991', unit: 'PR-AUC', label: 'on 147 unseen radar scenes' },
      { value: '0.974', unit: 'PR-AUC', label: 'on the independent xView3 set' },
      { value: '87', unit: '%', label: 'of radar matches agree with Global Fishing Watch' },
      { value: '300', unit: 'tankers', label: 'of the shadow fleet screened on the map' }] },
  { slug: 'baseera', name: 'Baseera', year: 2026, context: 'Hack After Hours 2026 · ACM-W BPDC',
    pitch: 'A smart-glasses guide for blind, low-vision and wheelchair users that routes by least resistance.',
    stack: ['TypeScript', 'Maps', 'LLMs', 'Accessibility'],
    metrics: [{ value: '24', unit: '/24', label: 'demo legs: on-device matches the server' }] },
  { slug: 'ship-chartering', name: 'AI Ship Chartering', year: 2025, context: 'BITS Pilani research project · Reliance case study',
    pitch: 'A modular AI platform that matches vessels, predicts freight rates and negotiates charters.',
    stack: ['Python', 'LSTM / ARIMA', 'Reinforcement learning', 'LLMs'],
    metrics: [
      { value: '30', unit: 'min', label: 'or less per fixture, down from 4 to 6 hours' },
      { value: '80', unit: '%', label: 'smaller chartering teams, projected' },
      { value: '6', unit: 'modules', label: 'from matching to compliance' }] },
  { slug: 'meccha-campus', name: 'Meccha Campus', year: 2026, context: 'ACM BPDC · 6–7 October 2026',
    pitch: 'The viral Meccha Chameleon idea, played on our own campus: paint yourself into 360° photos and hide.',
    stack: ['React 19', 'Node.js', 'PostgreSQL', 'Three.js'],
    metrics: [
      { value: '193', unit: 'students', label: 'made a character and hid on campus' },
      { value: '11251', display: '11,251', unit: 'found', label: 'characters found across 683 hunts' },
      { value: '7', unit: 'spots', label: 'real campus spots, shot in 360° on an Insta360' },
      { value: '22', unit: 'players', label: 'came back for 10 or more hunts' }] },
  { slug: 'demotape', name: 'demotape', year: 2026, context: null,
    pitch: 'Feature demo videos written as code: Playwright performs the flow, the pipeline cuts, captions and posts it.',
    stack: ['TypeScript', 'Playwright', 'Remotion', 'FFmpeg'],
    metrics: [{ value: '1', unit: 'command', label: 'short script in, captioned demo out' }] },
];

function load() {
  try {
    if (existsSync('data/projects.json')) {
      const j = JSON.parse(readFileSync('data/projects.json', 'utf8'));
      if (Array.isArray(j.flagships) && j.flagships.length) return j.flagships;
    }
  } catch (e) { console.warn('[casefiles] data/projects.json unreadable, using fallback:', e.message); }
  return FALLBACK;
}

// ---------- measuring ----------
const sansW = (s, size) => [...String(s)].length * size * 0.55;
const monoW = (s, size, ls = 0) => [...String(s)].length * (size * 0.6 + ls);

/** Greedy wrap at an estimated width; the last line gets an ellipsis if text is left over. */
function wrap(text, maxW, size, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  let i = 0;
  for (; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (sansW(next, size) > maxW && cur) {
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines) break;
    } else cur = next;
  }
  if (lines.length < maxLines && cur) { lines.push(cur); i = words.length; }
  if (i < words.length) {
    let last = lines[maxLines - 1];
    while (sansW(`${last}…`, size) > maxW && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
    lines[maxLines - 1] = `${last.replace(/[,.;:]$/, '')}…`;
  }
  return lines;
}

// ---------- screen palette (the glyph windows) ----------
// The exhibit "screen" stays navy in both themes so the little pixel animations read as lit.
const SCR = { bg: '#1a2540', grid: 'rgba(244,239,226,.10)', cream: '#f4efe2', teal: '#9fd3e6', green: '#86c25a' };

// ---------- the odometer ----------
const ROLL = 10; // one full turn of 0–9 before the target, so every digit visibly travels
const pitchOf = px => 10 * px; // digit cell (7px tall) + 3px gap, in pixel units

/** A digit strip: 0–9 twice, as one path, starting at y0. */
function stripPath(x, y0, px) {
  let d = '';
  for (let k = 0; k < 2 * ROLL; k++) d += pixelPath(glyph(String(k % 10)), px, x, y0 + k * pitchOf(px));
  return d;
}

/**
 * The settled value as pixels. Digits become clipped strips that roll to their target;
 * everything else (".", ",", "%", "/24", "x") pops in once the digits land.
 */
function odometer(T, id, str, x, y, px, delay, used) {
  let out = '';
  let cx = x;
  let n = 0;
  const chars = [...str];
  const digits = chars.filter(c => /\d/.test(c)).length;
  for (const ch of chars) {
    const w = glyph(ch)[0].length * px;
    if (/\d/.test(ch)) {
      const d = +ch;
      used.add(`${px}-${d}`);
      const cid = `${id}c${n}`;
      const dur = 1.3 + (digits - n) * 0.22;           // left digits settle last-but-one, right digits spin longest
      const del = delay + n * 0.09;
      const final = -(ROLL + d) * pitchOf(px);
      out += `<clipPath id="${cid}"><rect x="${cx - 1}" y="${y - px}" width="${w + 2}" height="${9 * px}"/></clipPath>`
        + `<g clip-path="url(#${cid})"><path class="r${px}-${d}" transform="translate(0 ${final})" style="animation-duration:${dur.toFixed(2)}s;animation-delay:${del.toFixed(2)}s" fill="${T.panelAccent}" d="${stripPath(cx, y, px)}"/></g>`;
      n++;
    } else {
      out += `<path class="pop" style="animation-delay:${(delay + 1.2).toFixed(2)}s" fill="${T.panelAccent}" d="${pixelPath(glyph(ch), px, cx, y)}"/>`;
    }
    cx += w + px;
  }
  return { svg: out, width: cx - px - x };
}

// ---------- glyph windows: one looping pixel picture per project ----------
const GW = 136, GH = 120;

function waveRows(seed) {
  // a seismogram: quiet weekend stretch, busy weekday bursts; drawn as 2px pixel columns
  const cols = GW / 2;
  let d = '';
  let prev = 30;
  for (let c = 0; c < cols; c++) {
    const day = Math.floor(c / (cols / 7));              // seven "days" across one tile
    const busy = day < 5 ? 1 : 0.25;
    const env = 0.35 + 0.65 * Math.abs(Math.sin((c % (cols / 7)) / (cols / 7) * Math.PI));
    const a = busy * env * 11;
    const y = Math.round(28 + Math.sin(c * 1.1 + seed) * a * (0.6 + 0.4 * Math.sin(c * 0.37)));
    const top = Math.min(prev, y), bot = Math.max(prev, y);
    d += `M${c * 2} ${top * 2}h2v${(bot - top + 1) * 2}h-2z`;
    prev = y;
  }
  return d;
}

const ART = {
  groundtruth: () => {
    const trace = waveRows(1.3);
    return {
      css: `.gt-scroll{animation:gtscroll 5s linear infinite}@keyframes gtscroll{to{transform:translateX(-${GW}px)}}`
        + `.gt-pen{animation:gtpen .5s steps(2,end) infinite alternate}@keyframes gtpen{to{transform:translateY(-6px)}}`,
      body: (T) => {
        let grid = '';
        for (let x = 0; x <= GW; x += 17) grid += `M${x} 8h1v${GH - 30}h-1z`;
        // day ticks under the drum: M T W T F S S
        const days = 'MTWTFSS';
        let ticks = '';
        for (let i = 0; i < 7; i++) ticks += pixelText(days[i], 10 + i * (GW - 20) / 7 + 3, GH - 16, 1);
        return `<path fill="${SCR.grid}" d="${grid}"/>`
          + `<g transform="translate(0 0)"><g class="gt-scroll" style="transform-box:view-box"><path fill="${T.amber}" d="${trace}"/><path fill="${T.amber}" transform="translate(${GW} 0)" d="${trace}"/></g></g>`
          + `<path fill="${SCR.cream}" opacity=".7" d="${ticks}"/>`
          + `<rect x="0" y="${GH - 22}" width="${GW}" height="2" fill="${SCR.grid}"/>`
          + `<g class="gt-pen"><rect x="104" y="52" width="26" height="4" fill="${SCR.cream}"/><rect x="100" y="50" width="6" height="8" fill="${T.accent}"/></g>`;
      },
    };
  },
  'ghost-fleet': () => ({
    css: `.gf-sweep{animation:gfsweep 3.2s linear infinite}@keyframes gfsweep{to{transform:rotate(360deg)}}`
      + `.gf-blip{animation:gfblip 3.2s linear infinite;opacity:0}@keyframes gfblip{0%,100%{opacity:0}4%{opacity:1}40%{opacity:.15}}`,
    body: (T) => {
      const cx = 68, cy = 54, r = 44;
      const ring = (rr) => `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="${SCR.teal}" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 4"/>`;
      // a 50° wedge, pointing up, inside a transparent full-radius square so fill-box centre = radar centre
      const a = 50 * Math.PI / 180;
      const wedge = `M${cx} ${cy}L${cx} ${cy - r}A${r} ${r} 0 0 1 ${(cx + r * Math.sin(a)).toFixed(1)} ${(cy - r * Math.cos(a)).toFixed(1)}z`;
      const blips = [[90, 30, 0.45], [44, 72, 1.6], [96, 70, 2.3], [52, 26, 2.85]].map(([x, y, t]) =>
        `<rect class="gf-blip" style="animation-delay:${t}s" x="${x - 3}" y="${y - 3}" width="6" height="6" fill="${T.amber}"/>`).join('');
      const tanker = pixelPath([
        '..........##....',
        '..........###...',
        '################',
        '.##############.',
        '..############..',
      ], 3, 44, GH - 18);
      return ring(r) + ring(r * 0.62) + ring(r * 0.25)
        + `<path d="M${cx - r} ${cy}h${2 * r}M${cx} ${cy - r}v${2 * r}" stroke="${SCR.teal}" stroke-opacity=".25" stroke-width="1"/>`
        + `<g class="gf-sweep"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="none"/><path d="${wedge}" fill="${SCR.teal}" opacity=".32"/><rect x="${cx - 1}" y="${cy - r}" width="2" height="${r}" fill="${SCR.teal}"/></g>`
        + blips
        + `<rect x="0" y="${GH - 6}" width="${GW}" height="6" fill="${T.waterDeep}"/>`
        + `<path fill="${T.accent}" d="${tanker}"/>`;
    },
  }),
  baseera: () => ({
    css: `.bs-glint{animation:bsglint 4s ease-in-out infinite;opacity:0}@keyframes bsglint{0%{transform:translateX(-40px);opacity:0}10%{opacity:.8}35%{transform:translateX(120px);opacity:0}100%{transform:translateX(120px);opacity:0}}`
      + `.bs-step{animation:bsstep 3s steps(1,end) infinite;opacity:.18}@keyframes bsstep{0%{opacity:.18}8%,60%{opacity:1}70%,100%{opacity:.18}}`,
    body: (T) => {
      const u = 4;
      const glasses = pixelPath([
        '##.............................##',
        '##.............................##',
        '#############.......#############',
        '#...........#.......#...........#',
        '#...........#########...........#',
        '#...........#.......#...........#',
        '#...........#.......#...........#',
        '#...........#.......#...........#',
        '.#.........#.........#.........#.',
        '..#########...........#########..',
      ], u, 2, 6);
      const lens = (x) => `<rect x="${x}" y="${6 + 3 * u}" width="${11 * u}" height="${6 * u}" fill="${SCR.teal}" opacity=".22"/>`;
      // HUD arrow inside the right lens
      const arrow = pixelPath(['..#..', '.###.', '#####', '..#..', '..#..'], 3, 2 + 23 * u, 6 + 3.6 * u);
      // the route of least resistance: a path of steps curving round an obstacle
      const route = [[16, 104], [30, 98], [44, 94], [56, 86], [70, 82], [84, 86], [98, 92], [112, 96], [124, 90]];
      const steps = route.map(([x, y], i) =>
        `<rect class="bs-step" style="animation-delay:${(i * 0.18).toFixed(2)}s" x="${x - 3}" y="${y - 3}" width="6" height="6" fill="${T.amber}"/>`).join('');
      const kerb = `<rect x="62" y="96" width="16" height="10" fill="${T.accent}"/><rect x="62" y="96" width="16" height="3" fill="${SCR.cream}" opacity=".5"/>`;
      return lens(2 + u) + lens(2 + 21 * u)
        + `<path fill="${T.amber}" d="${arrow}"/>`
        + `<path fill="${SCR.cream}" d="${glasses}"/>`
        + `<g class="bs-glint"><path d="M10 14h8l-10 30h-8z" fill="#fff" opacity=".7"/></g>`
        + kerb + steps;
    },
  }),
  'ship-chartering': () => ({
    css: `.sc-bob{animation:scbob 2.4s ease-in-out infinite alternate}@keyframes scbob{from{transform:translateY(-2px) rotate(-1.5deg)}to{transform:translateY(2px) rotate(1.5deg)}}`
      + `.sc-wave{animation:scwave 2.4s linear infinite}@keyframes scwave{to{transform:translateX(-24px)}}`,
    body: (T) => {
      const u = 4;
      const hull = pixelPath([
        '############################',
        '.##########################.',
        '..########################..',
        '...######################...',
      ], u, 12, 76);
      const bridge = pixelPath(['####', '####', '#..#', '####', '####', '####'], u, 96, 52);
      const cont = (x, y, c) => `<rect x="${x}" y="${y}" width="${3 * u}" height="${2 * u}" fill="${c}"/><rect x="${x}" y="${y}" width="${3 * u}" height="2" fill="#fff" opacity=".25"/>`;
      const stack = [[24, 68, T.amber], [36, 68, SCR.teal], [48, 68, T.accent], [60, 68, SCR.cream], [72, 68, T.amber],
        [30, 60, T.accent], [42, 60, T.amber], [54, 60, SCR.teal], [66, 60, T.accent],
        [48, 52, SCR.cream]].map(([x, y, c]) => cont(x, y, c)).join('');
      let waves = '';
      for (let x = -24; x < GW + 24; x += 24) waves += `M${x} 96h12v4h-12zM${x + 12} 100h12v4h-12z`;
      let waves2 = '';
      for (let x = -24; x < GW + 24; x += 24) waves2 += `M${x + 6} 108h12v4h-12z`;
      return `<rect x="0" y="94" width="${GW}" height="${GH - 94}" fill="${T.waterDeep}"/>`
        + `<g class="sc-bob"><path fill="${SCR.cream}" d="${bridge}"/><rect x="108" y="40" width="4" height="12" fill="${T.accent}"/>${stack}<path fill="${T.accent}" d="${hull}"/><rect x="12" y="88" width="${28 * u}" height="2" fill="#fff" opacity=".35"/></g>`
        + `<g class="sc-wave"><path fill="${SCR.teal}" opacity=".55" d="${waves}"/><path fill="${SCR.teal}" opacity=".3" d="${waves2}"/></g>`;
    },
  }),
  'meccha-campus': () => ({
    css: `.mc-look{animation:mclook 4.8s steps(1,end) infinite}@keyframes mclook{0%,100%{transform:translateX(0)}20%{transform:translateX(-12px)}45%{transform:translateX(12px)}70%{transform:translate(4px,-4px)}}`
      + `.mc-ring{animation:mcring 9s linear infinite}@keyframes mcring{to{transform:rotate(360deg)}}`
      + `.mc-hide{animation:mchide 4.8s steps(1,end) infinite;opacity:0}@keyframes mchide{0%,40%{opacity:0}45%,62%{opacity:1}64%,100%{opacity:0}}`,
    body: (T) => {
      const u = 4;
      const eye = pixelPath([
        '.........#########.........',
        '.....####.........####.....',
        '...##.................##...',
        '.##.....................##.',
        '#.........................#',
        '.##.....................##.',
        '...##.................##...',
        '.....####.........####.....',
        '.........#########.........',
      ], u, 14, 42);
      const iris = `<g class="mc-look"><rect x="56" y="48" width="24" height="24" fill="${SCR.green}"/><rect x="62" y="54" width="12" height="12" fill="${SCR.bg}"/><rect x="64" y="54" width="4" height="4" fill="#fff"/></g>`;
      const ring = `<g class="mc-ring"><circle cx="68" cy="60" r="54" fill="none" stroke="${T.amber}" stroke-width="3" stroke-dasharray="6 10"/></g>`;
      // a painted character, half hidden at the edge, caught for a moment
      const ch = pixelPath(['.##.', '####', '.##.', '####', '#..#'], 3, 113, 89);
      return ring
        + `<path fill="${SCR.cream}" opacity=".14" d="M22 60L68 44L114 60L68 76z"/>`
        + iris
        + `<path fill="${SCR.cream}" d="${eye}"/>`
        + `<path fill="${T.amber}" d="${pixelText('360', 6, 6, 2)}"/>`
        + `<g class="mc-hide"><path fill="${T.accent}" d="${ch}"/><rect x="106" y="82" width="26" height="26" fill="none" stroke="${T.accent}" stroke-width="2"/></g>`;
    },
  }),
  demotape: () => ({
    css: `.dt-film{animation:dtfilm 3s linear infinite}@keyframes dtfilm{to{transform:translateX(-44px)}}`
      + `.dt-rec{animation:dtrec 1.2s steps(1,end) infinite}@keyframes dtrec{50%{opacity:0}}`
      + `.dt-ring{animation:dtring 1.5s ease-out infinite;opacity:0}@keyframes dtring{0%{transform:scale(.3);opacity:1}100%{transform:scale(1.4);opacity:0}}`,
    body: (T) => {
      const y = 32, h = 58;
      let holes = '', frames = '';
      for (let x = -44; x < GW + 88; x += 44) {
        for (let k = 0; k < 4; k++) holes += `M${x + 4 + k * 11} ${y + 4}h6v5h-6zM${x + 4 + k * 11} ${y + h - 9}h6v5h-6z`;
        frames += `M${x + 4} ${y + 13}h38v32h-38z`;
      }
      const play = pixelPath(['#.....', '###...', '#####.', '######', '#####.', '###...', '#.....'], 3, 60, 50);
      return `<g class="dt-film"><rect x="-44" y="${y}" width="${GW + 132}" height="${h}" fill="#0b0f1c"/><path fill="${SCR.cream}" opacity=".85" d="${holes}"/><path fill="${SCR.teal}" opacity=".22" d="${frames}"/></g>`
        + `<rect x="54" y="44" width="30" height="32" fill="${SCR.bg}" opacity=".7"/>`
        + `<path fill="${T.amber}" d="${play}"/>`
        + `<g class="dt-ring"><circle cx="104" cy="66" r="10" fill="none" stroke="${T.amber}" stroke-width="2"/></g><rect x="102" y="64" width="4" height="4" fill="${T.amber}"/>`
        + `<rect class="dt-rec" x="8" y="10" width="8" height="8" fill="${T.accent}"/><path fill="${SCR.cream}" d="${pixelText('REC', 22, 11, 1)}"/>`
        + `<path fill="${SCR.cream}" opacity=".7" d="${pixelText('PR #', 96, 104, 1)}"/><rect x="${96 + textWidth('PR #', 1) + 3}" y="104" width="10" height="7" fill="${T.accent}"/>`;
    },
  }),
};

// ---------- one case file ----------
const W = 1000;
const PAD = 38;                       // content inset from the panel's outer edge (x=10)
const GLYPH_X = W - PAD - 6 - GW, GLYPH_Y = 34;
const TEXT_MAX = GLYPH_X - 24 - PAD;  // room for the title/pitch beside the glyph window

function casefile(T, p, index) {
  const art = (ART[p.slug] ?? ART.demotape)();
  const used = new Set();
  const no = String(index + 1).padStart(2, '0');
  const eyebrow = [`CASE FILE ${no}`, p.year, p.context].filter(Boolean).join('  ·  ').toUpperCase();
  const name = String(p.name).replace(/\s*\(.*\)\s*$/, '');           // the Arabic gloss can't be set in pixels
  const metrics = (p.metrics ?? []).slice(0, 4);

  // title: biggest pixel size that fits
  let tpx = 5;
  while (tpx > 3 && textWidth(name, tpx) > TEXT_MAX) tpx--;
  const pitchLines = wrap(p.pitch ?? '', TEXT_MAX, 15, 2);

  // vertical rhythm
  const yEyebrow = 46;
  const yTitle = 60;
  const yPitch = yTitle + 7 * tpx + 30;
  const yChips = yPitch + (pitchLines.length - 1) * 21 + 16;
  const yTiles = Math.max(yChips + 40, GLYPH_Y + GH + 40);
  const n = Math.max(1, metrics.length);
  const gap = 14;
  const innerW = W - 2 * PAD - 6;
  const tileW = (innerW - gap * (n - 1)) / n;
  const labels = metrics.map(m => wrap(m.label ?? '', tileW - 28, 12.5, 3));
  const tileH = 84 + 16 * Math.max(1, ...labels.map(l => l.length));
  const H = yTiles + tileH + 36;

  let body = DIALOG(T, 10, 10, W - 26, H - 26);
  // a thin rust rule at the panel's head, like the portfolio's case cards
  body += `<rect x="12" y="12" width="${W - 30}" height="5" rx="2" fill="${T.accent}" opacity=".9"/>`;

  // eyebrow
  let eb = eyebrow;
  while (monoW(eb, 12, 1.4) > TEXT_MAX && eb.length > 10) eb = `${eb.slice(0, -2).trimEnd()}…`;
  body += `<text class="fade" x="${PAD + 2}" y="${yEyebrow}" style="${MONO};font-size:12px;font-weight:700;letter-spacing:1.4px" fill="${T.panelAccent}">${esc(eb)}</text>`;

  // pixel title, letter by letter
  let cx = PAD + 2;
  [...name.toUpperCase()].forEach((ch, i) => {
    const w = glyph(ch)[0].length * tpx;
    if (ch !== ' ') body += `<path class="pop" style="animation-delay:${(0.15 + i * 0.045).toFixed(2)}s" fill="${T.panelInk}" d="${pixelPath(glyph(ch), tpx, cx, yTitle)}"/>`;
    cx += w + tpx;
  });
  // a blinking pixel caret after the title
  body += `<rect class="caret" x="${cx + tpx}" y="${yTitle}" width="${tpx * 2}" height="${7 * tpx}" fill="${T.accent}"/>`;

  // pitch
  body += `<text class="fade" style="animation-delay:.6s;${SANS};font-size:15px" fill="${T.panelSoft}">`
    + pitchLines.map((l, i) => `<tspan x="${PAD + 2}" y="${yPitch + i * 21}">${esc(l)}</tspan>`).join('') + '</text>';

  // stack chips
  let chx = PAD + 2;
  (p.stack ?? []).forEach((s, i) => {
    const w = Math.round(monoW(s, 11, 0.4) + 18);
    if (chx + w > PAD + TEXT_MAX) return;
    body += `<g class="fade" style="animation-delay:${(0.8 + i * 0.07).toFixed(2)}s"><rect x="${chx}" y="${yChips}" width="${w}" height="22" rx="3" fill="${T.panelLine}" stroke="${T.edge}" stroke-opacity=".55" stroke-width="1.2"/>`
      + `<text x="${chx + w / 2}" y="${yChips + 15}" text-anchor="middle" style="${MONO};font-size:11px;letter-spacing:.4px" fill="${T.panelInk}">${esc(s)}</text></g>`;
    chx += w + 8;
  });

  // glyph window
  body += `<rect x="${GLYPH_X + 4}" y="${GLYPH_Y + 4}" width="${GW + 4}" height="${GH + 4}" fill="${T.shadow}"/>`
    + `<rect x="${GLYPH_X - 2}" y="${GLYPH_Y - 2}" width="${GW + 4}" height="${GH + 4}" fill="${T.edge}"/>`
    + `<clipPath id="gw"><rect x="${GLYPH_X}" y="${GLYPH_Y}" width="${GW}" height="${GH}"/></clipPath>`
    + `<g clip-path="url(#gw)"><rect x="${GLYPH_X}" y="${GLYPH_Y}" width="${GW}" height="${GH}" fill="${SCR.bg}"/>`
    + `<g transform="translate(${GLYPH_X} ${GLYPH_Y})">${art.body(T)}</g>`
    + `<path fill="#000" opacity=".12" d="${Array.from({ length: GH / 4 }, (_, i) => `M${GLYPH_X} ${GLYPH_Y + i * 4 + 3}h${GW}v1h-${GW}z`).join('')}"/></g>`;

  // ▼ demo below
  const dbY = GLYPH_Y + GH + 14;
  const label = 'DEMO BELOW';
  const lw = textWidth(label, 2);
  const lx = GLYPH_X + GW - lw - 18;
  body += `<path fill="${T.panelAccent}" d="${pixelText(label, lx, dbY, 2)}"/>`
    + `<path class="bob" fill="${T.panelAccent}" d="${pixelPath(['#######', '.#####.', '..###..', '...#...'], 2, GLYPH_X + GW - 12, dbY + 3)}"/>`;

  // metric tiles
  metrics.forEach((m, i) => {
    const tx = PAD + 2 + i * (tileW + gap);
    const ty = yTiles;
    const delay = 0.9 + i * 0.25;
    const shown = String(m.display ?? m.value);
    const unit = String(m.unit ?? '');
    const inline = /^(%|x|×|\/\d+)$/i.test(unit);         // short units are set in the big pixels
    const big = inline ? shown + (unit.toLowerCase() === 'x' ? '×' : unit) : shown;
    const unitTxt = inline ? '' : unit.toUpperCase();
    // pick the biggest value size that leaves room for the word unit
    let vpx = n <= 2 ? 6 : 5;
    const fit = px => textWidth(big, px) + (unitTxt ? 10 + monoW(unitTxt, 12, 1) : 0) <= tileW - 30;
    while (vpx > 3 && !fit(vpx)) vpx--;
    const vy = ty + 18 + Math.max(0, 5 - vpx) * 7;
    const clip = `tc${i}`;
    body += `<g class="rise" style="animation-delay:${(0.7 + i * 0.12).toFixed(2)}s">`
      + `<rect x="${tx + 3}" y="${ty + 3}" width="${tileW}" height="${tileH}" fill="${T.shadow}" opacity=".55"/>`
      + `<rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}" fill="${T.panel}" stroke="${T.edge}" stroke-width="2"/>`
      + `<rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}" fill="${T.panelLine}" opacity=".6"/>`;
    const od = odometer(T, `m${i}`, big, tx + 14, vy, vpx, delay, used);
    body += od.svg;
    if (unitTxt) body += `<text class="pop" style="animation-delay:${(delay + 1.3).toFixed(2)}s;${MONO};font-size:12px;font-weight:700;letter-spacing:1px" x="${tx + 14 + od.width + 10}" y="${vy + 7 * vpx}" fill="${T.panelSoft}">${esc(unitTxt)}</text>`;
    const lines = labels[i];
    body += `<text style="${SANS};font-size:12.5px" fill="${T.panelInk}">`
      + lines.map((l, k) => `<tspan x="${tx + 14}" y="${vy + 7 * vpx + 20 + k * 16}">${esc(l)}</tspan>`).join('') + '</text>';
    // idle glint, clipped to the tile
    body += `<clipPath id="${clip}"><rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}"/></clipPath>`
      + `<g clip-path="url(#${clip})"><path class="glint" style="animation-delay:${(4 + i * 0.35).toFixed(2)}s" d="M${tx - 40} ${ty}h18l-30 ${tileH}h-18z" fill="${T.name === 'day' ? '#fff' : T.amber}" opacity="0"/></g>`;
    body += '</g>';
  });

  // keyframes for the digits actually used
  let rolls = '';
  for (const key of used) {
    const [px, d] = key.split('-').map(Number);
    rolls += `.r${px}-${d}{animation:r${px}-${d} 1.6s cubic-bezier(.12,.75,.2,1) both}@keyframes r${px}-${d}{from{transform:translateY(0)}to{transform:translateY(${-(ROLL + d) * pitchOf(px)}px)}}`;
  }

  const css = 'path,rect,g,text{transform-box:fill-box;transform-origin:center}'
    + '.pop{animation:pop .4s steps(3,end) both}@keyframes pop{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}'
    + '.fade{animation:fade .7s ease-out both}@keyframes fade{from{opacity:0}to{opacity:1}}'
    + '.rise{animation:rise .7s cubic-bezier(.2,.8,.2,1) both}@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'
    + '.caret{animation:caret 1.1s steps(1,end) infinite}@keyframes caret{50%{opacity:0}}'
    + '.bob{animation:bob 1.2s steps(2,end) infinite alternate}@keyframes bob{to{transform:translateY(3px)}}'
    + '.glint{animation:glint 8s ease-in-out infinite}@keyframes glint{0%{transform:translateX(0);opacity:0}3%{opacity:.35}16%{transform:translateX(' + Math.round(tileW + 80) + 'px);opacity:0}100%{transform:translateX(' + Math.round(tileW + 80) + 'px);opacity:0}}'
    + rolls + art.css;

  return svg(W, H, body, { css, title: `Case file ${no}: ${name}. ${p.pitch ?? ''}` });
}

// Each strip's transform attribute holds the settled offset. The CSS animation (which overrides the
// attribute while it runs, and holds its end state) rolls from "0" up to the same offset, so with
// reduced motion the attribute alone still shows the right number.

const flagships = load();
const names = flagships.map((p, i) => themed(`case-${p.slug}`, T => casefile(T, p, i)));
console.log(`[casefiles] wrote ${names.length * 2} files: ${names.join(', ')}`);

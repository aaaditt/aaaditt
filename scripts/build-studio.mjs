#!/usr/bin/env node
// The Design Studio: a shelf of framed pixel "posters", one per design/side project.
//   assets/studio-{day,night}.svg          1000-wide strip, all frames, dropping onto two shelves
//   assets/studio-<slug>-{day,night}.svg   one 320x200 frame each, so the README can link them one by one
// Reads data/projects.json `studio[]`; falls back to a built-in copy so it always runs.
import { readFileSync, existsSync } from 'node:fs';
import { themed, svg, DIALOG, esc, SANS as SANS_, MONO as MONO_, pixelPath } from './valley/theme.mjs';
import { pixelText } from './valley/font.mjs';

// The shared stacks quote family names with "; inside style="…" attributes they must be '.
const SANS = SANS_.replace(/"/g, "'");
const MONO = MONO_.replace(/"/g, "'");

const FALLBACK = [
  { slug: 'posters', name: 'IEEE BPDC posters', link: 'https://aaditchandra.com/design/posters', line: 'A year of club events, one poster at a time', tag: 'graphic design' },
  { slug: 'jacket-studio', name: 'Jacket Studio', link: 'https://github.com/aaaditt/3d-editor', line: 'Draw flat print panels, see them live on a 3D jacket', tag: 'tool · three.js' },
  { slug: 'minecraft-blueprint', name: 'Minecraft Blueprint', link: 'https://github.com/aaaditt/minecraft-schematic-maker', line: 'Photo of a building in, 578-block Minecraft build out', tag: 'claude vision' },
  { slug: 'trip-planner', name: 'Trip Planner', link: 'https://github.com/aaaditt/georgia-trip', line: 'Everyone votes on places; a calendar turns them into days', tag: 'web app' },
  { slug: 'caldr', name: 'Caldr', link: 'https://caldr-eight.vercel.app', line: 'Launch site and design system for an AI calendar', tag: 'web design' },
  { slug: 'mirage', name: 'Mirage', link: 'https://thinkai-mirage.vercel.app', line: "Dubai's April 2024 storm, replayed hour by hour", tag: 'imagine cup prelim' },
];

function load() {
  try {
    if (existsSync('data/projects.json')) {
      const j = JSON.parse(readFileSync('data/projects.json', 'utf8'));
      if (Array.isArray(j.studio) && j.studio.length) return j.studio;
    }
  } catch (e) { console.warn('[studio] data/projects.json unreadable, using fallback:', e.message); }
  return FALLBACK;
}

const sansW = (s, size) => [...String(s)].length * size * 0.52;  // measured: system sans averages ~0.48em
const monoW = (s, size, ls = 0) => [...String(s)].length * (size * 0.6 + ls);

function wrap(text, maxW, size, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '', i = 0;
  for (; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (sansW(next, size) > maxW && cur) {
      lines.push(cur); cur = words[i];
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
const fitText = (s, maxW, size) => {
  let t = String(s);
  while (sansW(t, size) > maxW && t.length > 3) t = `${t.slice(0, -2).trimEnd()}…`;
  return t;
};

// ---------- the pictures: 16x10 pixel motifs, coloured from each project's own palette ----------
// Letters a–d pick a colour; "." is the poster's ground. Colours follow the portfolio's
// project `colours` where it has them (src/content/projects.ts).
const MOTIF = {
  posters: { bg: '#14213d', c: { a: '#f4efe2', b: '#f2a33a', c: '#c8553d', d: '#9fd3e6' }, rows: [
    '................',
    '.aaaa...........',
    '.abba..cccc.....',
    '.aaaa..cddc.....',
    '.abba..cccc.aaaa',
    '.aaaa..cddc.abba',
    '.a..a..cccc.aaaa',
    '.aaaa..c..c.abba',
    '.......cccc.a..a',
    '............aaaa'] },
  'jacket-studio': { bg: '#1b2745', c: { a: '#f2f0ea', b: '#e8562a', c: '#9fd3e6', d: '#e8562a' }, rows: [
    '....aa....aa....',
    '...aaab..baaa...',
    '..aaaaabbaaaaa..',
    '.aaaaaabbaaaaaa.',
    '.aa.aaabbaaa.aa.',
    '.aa.aaabbaaa.aa.',
    '.dd.aaabbaaa.dd.',
    '....aaabbaaa....',
    '....aaabbaaa....',
    '....cccccccc....'] },
  'minecraft-blueprint': { bg: '#12131f', c: { a: '#3ddc84', b: '#a0703c', c: '#7a5530', d: '#2fae67' }, rows: [
    '......aaaa......',
    '....adaaaaaa....',
    '..aaaaaaadaaaa..',
    '..bbbbbbcccccc..',
    '..bbbbbbcccccc..',
    '..bbbbbbcccccc..',
    '..bbbbbbcccccc..',
    '....bbbbcccc....',
    '......bbcc......',
    '................'] },
  cairn: { bg: '#20263a', c: { a: '#a39382', b: '#7d819a', c: '#86c25a', d: '#ffb347' }, rows: [
    '.............d..',
    '.......aa.......',
    '......bbbb...d..',
    '.....aaaaaa.....',
    '....bbbbbbbb....',
    '...aaaaaaaaaa...',
    '..bbbbbbbbbbbb..',
    '..c..c....c..c..',
    '.cccccccccccccc.',
    '................'] },
  tollgate: { bg: '#141826', c: { a: '#d9dde6', b: '#c8553d', c: '#f4efe2', d: '#86c25a' }, rows: [
    '.dd.............',
    '.aa.............',
    '.aabbccbbccbbccb',
    '.aa.............',
    '.aa.............',
    '.aa.............',
    '.aa.............',
    '.aa.............',
    'aaaa............',
    'cccccccccccccccc'] },
  'gpu-series': { bg: '#0f1115', c: { a: '#c9b27a', b: '#2a2f3a', c: '#76b900', d: '#ffb347' }, rows: [
    '..a.a.a.a.a.a...',
    '.bbbbbbbbbbbbb..',
    'abbbbbbbbbbbcba.',
    '.bbbbbbbbbbccb..',
    'abbbbbbbbbcccba.',
    '.bbbbbbbcccccb..',
    'abbbbbcccccccba.',
    '.bbbcccccccccb..',
    '..a.a.a.a.a.a...',
    '................'] },
  mirage: { bg: '#10141c', c: { a: '#d9dde6', b: '#4fc3f7', c: '#ff6b6b', d: '#4f9fd8' }, rows: [
    '....aaaa........',
    '..aaaaaaaaa.....',
    '.aaaaaaaaaaaa...',
    '..b..b..b..b....',
    '.b..b..b..b..b..',
    '......c.........',
    '..c...c...c..c..',
    '.ccc.ccc.ccc.cc.',
    '.ccc.ccc.ccc.cc.',
    'dddddddddddddddd'] },
  caldr: { bg: '#f7f7fb', c: { a: '#7c5cff', b: '#c9ccd8', c: '#22d3ee', d: '#7c5cff' }, rows: [
    '.aaaaaaaaaaaaaa.',
    '.aaaaaaaaaaaaaa.',
    '................',
    '.b.b.b.b.b.b.b..',
    '................',
    '.b.b.cccc.b.b...',
    '................',
    '.b.b.b.b.ddd.b..',
    '................',
    '.b.b.b.b.b.b.b..'] },
  'trip-planner': { bg: '#8e2350', c: { a: '#f4efe8', b: '#c98a4b', c: '#f2a33a', d: '#f4efe8' }, rows: [
    '................',
    '..a.........c...',
    '.aaa.......ccc..',
    '..a....b....c...',
    '..d...bbb...d...',
    '...d...b...d....',
    '....d.....d.....',
    '.....ddddd......',
    '................',
    '................'] },
};

function hashMotif(slug) {
  let h = 2166136261;
  for (const ch of slug) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rows = [];
  for (let r = 0; r < 10; r++) {
    let row = '';
    for (let c = 0; c < 8; c++) row += ((h >>> ((r * 8 + c) % 31)) & 1) ? 'abc'[(r + c) % 3] : '.';
    rows.push(row + [...row].reverse().join(''));
  }
  return { bg: '#27374d', c: { a: '#f4efe2', b: '#c8553d', c: '#ffb347', d: '#9fd3e6' }, rows };
}

/** The motif as one path per colour, scaled to fill (aw x ah) at (x, y), centred, pixel-snapped. */
function art(slug, x, y, aw, ah, reserveTop = 0) {
  const m = MOTIF[slug] ?? hashMotif(slug);
  const cols = m.rows[0].length, rows = m.rows.length;
  const u = Math.floor(Math.min((aw - 16) / cols, (ah - 10 - reserveTop) / rows));
  const ox = Math.round(x + (aw - cols * u) / 2), oy = Math.round(y + reserveTop + (ah - reserveTop - rows * u) / 2);
  let out = `<rect x="${x}" y="${y}" width="${aw}" height="${ah}" fill="${m.bg}"/>`;
  for (const k of 'abcd') {
    const sub = m.rows.map(r => r.replace(new RegExp(`[^${k}]`, 'g'), '.').replace(new RegExp(k, 'g'), '#'));
    const d = pixelPath(sub, u, ox, oy);
    if (d) out += `<path fill="${m.c[k]}" d="${d}"/>`;
  }
  // a faint dither so it reads as print, not a flat UI tile
  let dots = '';
  for (let yy = y + 3; yy < y + ah; yy += 6) for (let xx = x + ((yy / 6) % 2 ? 3 : 0); xx < x + aw; xx += 6) dots += `M${xx} ${yy}h1v1h-1z`;
  out += `<path fill="#fff" opacity=".07" d="${dots}"/>`;
  return out;
}

/**
 * One framed poster. Sizes scale with `s` (1 = the strip's small frame).
 * Returns the frame's markup with its top-left at (x, y).
 */
function frame(T, it, x, y, w, h, s, i, clipId) {
  const pad = Math.round(7 * s);
  const artH = Math.round(h * 0.52);
  const nameSize = 14 * s, lineSize = Math.max(12, 12 * s), tagSize = Math.max(11, 10.5 * s);
  const tx = x + pad + 2;
  const textW = w - 2 * pad - 4;
  let out = `<rect x="${x + 4}" y="${y + 4}" width="${w}" height="${h}" fill="${T.shadow}"/>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${T.panel}" stroke="${T.edge}" stroke-width="2.5"/>`;
  out += `<clipPath id="${clipId}"><rect x="${x + pad}" y="${y + pad}" width="${w - 2 * pad}" height="${artH}"/></clipPath>`
    + `<g clip-path="url(#${clipId})">${art(it.slug, x + pad, y + pad, w - 2 * pad, artH, it.tag ? Math.round(tagSize + 10) : 0)}`
    + `<path class="glint" style="animation-delay:${(3.5 + i * 0.5).toFixed(2)}s" d="M${x + pad - 50} ${y + pad}h22l-36 ${artH}h-22z" fill="#fff" opacity="0"/></g>`
    + `<rect x="${x + pad}" y="${y + pad}" width="${w - 2 * pad}" height="${artH}" fill="none" stroke="${T.edge}" stroke-width="1.5"/>`;
  // a pin at the top, like a poster on the studio wall
  out += `<rect x="${x + w / 2 - 4 * s}" y="${y - 3 * s}" width="${8 * s}" height="${8 * s}" fill="${T.accent}" stroke="${T.edge}" stroke-width="1.5"/>`;
  let ty = y + pad + artH + Math.round(19 * s);
  out += `<text x="${tx}" y="${ty}" style="${SANS};font-size:${nameSize}px;font-weight:700" fill="${T.panelInk}">${esc(fitText(it.name, textW, nameSize * 1.02))}</text>`;
  const lines = wrap(it.line ?? '', textW, lineSize, 2);
  ty += Math.round(17 * s);
  out += `<text style="${SANS};font-size:${lineSize}px" fill="${T.panelSoft}">`
    + lines.map((l, k) => `<tspan x="${tx}" y="${ty + k * Math.round(lineSize * 1.3)}">${esc(l)}</tspan>`).join('') + '</text>';
  if (it.tag) {
    // the tag rides on the picture's corner, like a sticker on the print
    let tag = String(it.tag).toUpperCase();
    while (monoW(tag, tagSize, 0.6) > w - 2 * pad - 24 && tag.length > 4) tag = `${tag.slice(0, -2)}…`;
    const tw = Math.round(monoW(tag, tagSize, 0.6) + 12), th = Math.round(tagSize + 8);
    const sx = x + pad + 5, sy = y + pad + 5;
    out += `<rect x="${sx}" y="${sy}" width="${tw}" height="${th}" fill="${T.panel}" stroke="${T.edge}" stroke-width="1.5"/>`
      + `<text x="${sx + 6}" y="${sy + tagSize + 2}" style="${MONO};font-size:${tagSize}px;font-weight:700;letter-spacing:.6px" fill="${T.panelAccent}">${esc(tag)}</text>`;
  }
  return out;
}

const CSS_BASE = 'g,path,rect{transform-box:fill-box;transform-origin:center}'
  + '.drop{animation:drop .9s cubic-bezier(.3,1.4,.5,1) both}@keyframes drop{0%{opacity:0;transform:translateY(-36px) rotate(-5deg)}55%{opacity:1;transform:translateY(4px) rotate(1.5deg)}80%{transform:translateY(-1px) rotate(-.5deg)}100%{opacity:1;transform:none}}'
  + '.fade{animation:fade .7s ease-out both}@keyframes fade{from{opacity:0}to{opacity:1}}'
  + '.glint{animation:glint 9s ease-in-out infinite}@keyframes glint{0%{transform:translateX(0);opacity:0}3%{opacity:.3}14%{transform:translateX(360px);opacity:0}100%{transform:translateX(360px);opacity:0}}';

// ---------- the strip ----------
function strip(T, items) {
  const W = 1000, PAD = 38;
  const cols = 4;
  const rowsN = Math.ceil(items.length / cols);
  const gap = 20;
  const fw = (W - 2 * PAD - 6 - gap * (cols - 1)) / cols;
  const fh = 156;
  const top = 100;
  const rowStep = fh + 34;
  const H = top + rowsN * rowStep + 18;

  let body = DIALOG(T, 10, 10, W - 26, H - 26)
    + `<rect x="12" y="12" width="${W - 30}" height="5" rx="2" fill="${T.accent}" opacity=".9"/>`;
  body += `<text class="fade" x="${PAD + 2}" y="44" style="${MONO};font-size:12px;font-weight:700;letter-spacing:1.4px" fill="${T.panelAccent}">02  ·  POSTERS, TOOLS AND INTERFACES</text>`;
  body += `<path class="fade" style="animation-delay:.15s" fill="${T.panelInk}" d="${pixelText('DESIGN STUDIO', PAD + 2, 56, 4)}"/>`;
  const note = 'Each frame opens on its own, just below.';
  body += `<text class="fade" style="animation-delay:.4s;${SANS};font-size:13px" x="${W - PAD - 6}" y="80" text-anchor="end" fill="${T.panelSoft}">${esc(note)}</text>`;

  for (let r = 0; r < rowsN; r++) {
    const sy = top + r * rowStep + fh + 10;
    // the shelf plank, in the valley's wood
    body += `<rect x="${PAD - 6}" y="${sy}" width="${W - 2 * PAD + 6}" height="7" fill="${T.dirt}"/><rect x="${PAD - 6}" y="${sy}" width="${W - 2 * PAD + 6}" height="2" fill="#fff" opacity=".18"/>`
      + `<rect x="${PAD + 10}" y="${sy + 7}" width="6" height="10" fill="${T.dirt}" opacity=".7"/><rect x="${W - PAD - 22}" y="${sy + 7}" width="6" height="10" fill="${T.dirt}" opacity=".7"/>`;
  }
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = Math.round(PAD + 2 + c * (fw + gap)), y = top + r * rowStep;
    body += `<g class="drop" style="animation-delay:${(0.35 + i * 0.13).toFixed(2)}s">${frame(T, it, x, y, Math.round(fw), fh, 1, i, `f${i}`)}</g>`;
  });
  return svg(W, H, body, { css: CSS_BASE, title: `Design Studio: ${items.map(i => i.name).join(', ')}` });
}

// ---------- one frame on its own ----------
function single(T, it, i) {
  const W = 320, H = 200;
  const body = `<g class="drop">${frame(T, it, 6, 8, W - 16, H - 18, 1.12, i, 'f')}</g>`;
  return svg(W, H, body, { css: CSS_BASE, title: `${it.name}: ${it.line ?? ''}` });
}

const items = load().slice(0, 8);
themed('studio', T => strip(T, items));
items.forEach((it, i) => themed(`studio-${it.slug}`, T => single(T, it, i)));
console.log(`[studio] wrote studio + ${items.length} frames: ${items.map(i => i.slug).join(', ')}`);

#!/usr/bin/env node
// The Trophy Tent: credential plaques hung one by one on the left, and on the right the trail of
// roles and leadership, climbed by a small walker from the oldest step to the newest.
//   assets/tent-{day,night}.svg
// Reads data/story.json `tent.credentials` and `tent.trail`; falls back to a built-in copy.
import { readFileSync, existsSync } from 'node:fs';
import { themed, svg, DIALOG, esc, SANS as SANS_, MONO as MONO_, pixelPath } from './valley/theme.mjs';
import { pixelText, textWidth } from './valley/font.mjs';

// The shared stacks quote family names with "; inside style="…" attributes they must be '.
const SANS = SANS_.replace(/"/g, "'");
const MONO = MONO_.replace(/"/g, "'");

// Same shape as data/story.json `tent`. Facts from the portfolio's about.ts / projects.ts and Atlas roles.
const FALLBACK = {
  credentials: [
    { name: 'Google AI Professional Certificate (7 courses)', issuer: 'Google, on Coursera', year: 2026 },
    { name: 'Foundations of User Experience (UX) Design', issuer: 'Google, on Coursera', year: 2026 },
    { name: 'AI Fluency for Students', issuer: 'Anthropic', year: 2026 },
    { name: 'Introduction to Networking', issuer: 'NVIDIA, on Coursera', year: 2026 },
    { name: 'Prompt Engineering for ChatGPT', issuer: 'Vanderbilt University, on Coursera', year: 2025 },
    { name: 'Introduction to Front-End Development', issuer: 'Meta, on Coursera', year: 2025 },
    { name: 'State-Level Badminton Player, Maharashtra', issuer: 'Maharashtra', year: 2019 },
    { name: 'Inter-University Badminton Medals', issuer: 'BITS Pilani Dubai', year: 2024 },
  ],
  trail: [
    { when: '2019', what: 'State-level badminton player, Maharashtra', where: 'School team' },
    { when: '2025', what: 'Led a team of eight; first author of the ship-chartering AI paper', where: 'BITS Pilani Dubai' },
    { when: '2025–2026', what: 'Professional Assistant, Engineering Graphics lab: 30+ students weekly', where: 'BITS Pilani Dubai' },
    { when: '2024–now', what: 'Creative Executive & Designer', where: 'IEEE BPDC · BITS Sports Festival' },
    { when: 'Sep 2026–now', what: 'Technical Executive', where: 'ACM BPDC' },
    { when: 'Nov 2026–now', what: 'Freelance data scientist', where: 'CSP Solutions' },
  ],
};

function load() {
  try {
    if (existsSync('data/story.json')) {
      const t = JSON.parse(readFileSync('data/story.json', 'utf8')).tent ?? {};
      return {
        credentials: Array.isArray(t.credentials) && t.credentials.length ? t.credentials : FALLBACK.credentials,
        trail: Array.isArray(t.trail) && t.trail.length ? t.trail : FALLBACK.trail,
      };
    }
  } catch (e) { console.warn('[tent] data/story.json unreadable, using fallback:', e.message); }
  return FALLBACK;
}

const sansW = (s, size) => [...String(s)].length * size * 0.5;   // measured: system sans averages ~0.48em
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
const fitMono = (s, maxW, size, ls) => {
  let t = String(s);
  while (monoW(t, size, ls) > maxW && t.length > 3) t = `${t.slice(0, -2).trimEnd()}…`;
  return t;
};

// ---------- plaques ----------
/** "Vanderbilt University, on Coursera" -> "VU"; "NVIDIA, on Coursera" -> "NV"; "Google" -> "G". */
function initials(issuer) {
  const head = String(issuer).split(',')[0].trim();
  const words = head.split(/\s+/).filter(w => /^[A-Z]/.test(w));
  if (words.length === 1 && /^[A-Z]{3,}$/.test(words[0])) return words[0].slice(0, 2);
  return words.slice(0, 2).map(w => w[0]).join('') || head.slice(0, 1).toUpperCase();
}
const SHUTTLE = ['..#.#..', '.#.#.#.', '.#####.', '..###..', '..###..', '...#...', '..###..'];

function plaque(T, c, x, y, w, h, i) {
  const sport = /badminton/i.test(c.name);
  const tones = [T.accent, T.navy, T.waterDeep, '#3d7f26', '#8a6748'];
  const tone = sport ? T.amber : tones[[...initials(c.issuer)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % tones.length];
  const bx = x + 9, by = y + (h - 44) / 2, bs = 44;
  let out = `<rect x="${x + 3}" y="${y + 3}" width="${w}" height="${h}" fill="${T.shadow}" opacity=".6"/>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${T.panel}" stroke="${T.edge}" stroke-width="2"/>`
    + `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" fill="none" stroke="${T.amber}" stroke-opacity=".75" stroke-width="1.5"/>`
    // the issuer badge: a pixel tile with its initials (a shuttlecock for badminton)
    + `<rect x="${bx}" y="${by}" width="${bs}" height="${bs}" fill="${tone}"/><rect x="${bx}" y="${by}" width="${bs}" height="3" fill="#fff" opacity=".25"/><rect x="${bx}" y="${by + bs - 3}" width="${bs}" height="3" fill="#000" opacity=".2"/>`;
  if (sport) {
    out += `<path fill="${T.navy}" d="${pixelPath(SHUTTLE, 4, bx + (bs - 28) / 2, by + (bs - 28) / 2)}"/>`;
  } else {
    const ini = initials(c.issuer);
    const px = textWidth(ini, 4) <= bs - 10 ? 4 : 3;
    out += `<path fill="#f4efe2" d="${pixelText(ini, bx + bs / 2, by + (bs - 7 * px) / 2, px, 'middle')}"/>`;
  }
  const tx = bx + bs + 10, tw = x + w - tx - 8;
  const lines = wrap(c.name, tw, 12.5, 3);
  out += `<text style="${SANS};font-size:12.5px;font-weight:700" fill="${T.panelInk}">`
    + lines.map((l, k) => `<tspan x="${tx}" y="${y + 20 + k * 15}">${esc(l)}</tspan>`).join('') + '</text>';
  const meta = `${c.year ?? ''}  ·  ${String(c.issuer).split(',')[0].toUpperCase()}`;
  out += `<text x="${tx}" y="${y + h - 9}" style="${MONO};font-size:11px;font-weight:700;letter-spacing:.5px" fill="${T.panelAccent}">${esc(fitMono(meta, tw, 11, 0.5))}</text>`;
  return out;
}

// ---------- the tent ----------
function tent(T, data) {
  const W = 1000, PAD = 38;
  const creds = data.credentials.slice(0, 8);
  const trail = data.trail.slice(0, 9);

  // left: plaques, two columns
  const LX = PAD + 2, LW = 456;
  const pw = (LW - 14) / 2, ph = 74;
  let pg = 12;
  const top = 118;

  // right: the trail, newest at the top
  const RX = LX + LW + 34;
  const nodeX = RX + 8;
  const textX = nodeX + 22, textW = W - PAD - 6 - textX;
  const rows = [...trail].reverse().map(t => ({ ...t, lines: wrap(t.what, textW, 13, 2) }));
  const rowH = r => 18 + r.lines.length * 17 + 9;
  let ry = top;
  const placed = rows.map(r => { const y = ry; ry += rowH(r); return { ...r, y }; });
  const trailBottom = ry - 9;

  const credRows = Math.ceil(creds.length / 2);
  // spread the plaque rows to the trail's height, within reason, so the wall doesn't end early
  if (credRows > 1) pg = Math.max(12, Math.min(28, (trailBottom - top - credRows * ph) / (credRows - 1)));
  const credBottom = top + credRows * (ph + pg) - pg;
  const H = Math.max(trailBottom, credBottom) + 40;

  let body = DIALOG(T, 10, 10, W - 26, H - 26)
    + `<rect x="12" y="12" width="${W - 30}" height="5" rx="2" fill="${T.accent}" opacity=".9"/>`;

  // header: a tent glyph beside the pixel title
  const tentGlyph = pixelPath([
    '.....#.....',
    '....###....',
    '...##.##...',
    '..##...##..',
    '.##..#..##.',
    '##..###..##',
    '#..#####..#',
  ], 3, LX, 58);
  body += `<text class="fade" x="${LX}" y="44" style="${MONO};font-size:12px;font-weight:700;letter-spacing:1.4px" fill="${T.panelAccent}">05  ·  CREDENTIALS AND THE ROAD SO FAR</text>`
    + `<path class="fade" fill="${T.accent}" d="${tentGlyph}"/>`
    + `<path class="fade" style="animation-delay:.15s" fill="${T.panelInk}" d="${pixelText('TROPHY TENT', LX + 44, 56, 4)}"/>`;
  body += `<text class="fade" style="animation-delay:.3s;${MONO};font-size:11px;font-weight:700;letter-spacing:1.4px" x="${textX}" y="102" fill="${T.panelSoft}">THE TRAIL  ▲  NEWEST AT THE TOP</text>`;
  body += `<text class="fade" style="animation-delay:.3s;${MONO};font-size:11px;font-weight:700;letter-spacing:1.4px" x="${LX}" y="102" fill="${T.panelSoft}">ON THE WALL</text>`;
  // a divider between wall and trail, like a tent pole
  body += `<rect x="${LX + LW + 16}" y="${top - 8}" width="3" height="${H - top - 22}" fill="${T.panelLine}"/>`;

  creds.forEach((c, i) => {
    const x = LX + (i % 2) * (pw + 14), y = top + Math.floor(i / 2) * (ph + pg);
    body += `<g class="hang" style="animation-delay:${(0.4 + i * 0.22).toFixed(2)}s">${plaque(T, c, Math.round(x), y, Math.round(pw), ph, i)}</g>`;
  });

  // the trail itself: a sandy path of pixel steps between the nodes
  const nodeY = r => r.y + 5;
  const y0 = nodeY(placed[0]), y1 = nodeY(placed.at(-1));
  let steps = '';
  for (let y = y0 + 8; y < y1; y += 8) steps += `M${nodeX - 3 + ((y / 8) % 2 ? 2 : -2)} ${y}h6v4h-6z`;
  body += `<path fill="${T.path[0]}" d="${steps}"/>`;

  const n = placed.length;
  placed.forEach((r, i) => {
    const ny = nodeY(r);
    const order = n - 1 - i;                        // oldest lights first, as the walker climbs
    const newest = i === 0;
    body += `<g class="pop" style="animation-delay:${(0.5 + order * 0.35).toFixed(2)}s">`
      + `<rect x="${nodeX - 7}" y="${ny - 7}" width="14" height="14" fill="${newest ? T.amber : T.panel}" stroke="${T.edge}" stroke-width="2"/>`
      + `<text x="${textX}" y="${r.y + 9}" style="${MONO};font-size:11px;font-weight:700;letter-spacing:.5px"><tspan fill="${T.panelAccent}">${esc(String(r.when).toUpperCase())}</tspan><tspan fill="${T.panelSoft}">${esc(fitMono(`  ·  ${String(r.where ?? '').toUpperCase()}`, textW - monoW(String(r.when), 11, 0.5), 11, 0.5))}</tspan></text>`
      + `<text style="${SANS};font-size:13px" fill="${T.panelInk}">`
      + r.lines.map((l, k) => `<tspan x="${textX}" y="${r.y + 27 + k * 17}">${esc(l)}</tspan>`).join('') + '</text>'
      + '</g>';
  });

  // the walker: sits at the top node; the animation starts it at the bottom and climbs node by node
  const hiker = pixelPath(['.##.', '.##.', '####', '#.##', '.##.', '#..#'], 3, nodeX - 6, nodeY(placed[0]) - 9 - 18 + 9);
  const span = nodeY(placed.at(-1)) - nodeY(placed[0]);
  let kf = '';
  const climb = 0.82;                                // share of the cycle spent climbing
  for (let k = 0; k < n; k++) {
    const node = placed[n - 1 - k];                  // from the bottom
    const dy = nodeY(node) - nodeY(placed[0]);
    const t0 = (k / n) * climb * 100, t1 = t0 + (climb * 100 / n) * 0.55;
    kf += `${t0.toFixed(1)}%{transform:translate(-14px,${dy}px)}${t1.toFixed(1)}%{transform:translate(-14px,${dy}px)}`;
  }
  const css = 'g,path,rect,text{transform-box:fill-box;transform-origin:center}'
    + '.fade{animation:fade .7s ease-out both}@keyframes fade{from{opacity:0}to{opacity:1}}'
    + '.pop{animation:pop .45s steps(3,end) both}@keyframes pop{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}'
    + '.hang{animation:hang 1s cubic-bezier(.3,1.5,.5,1) both}@keyframes hang{0%{opacity:0;transform:translateY(-22px) rotate(-6deg)}50%{opacity:1;transform:translateY(2px) rotate(2deg)}75%{transform:rotate(-1deg)}100%{opacity:1;transform:none}}'
    + `.walk{animation:walk ${(n * 1.1 + 2).toFixed(1)}s linear infinite}@keyframes walk{0%{transform:translate(-14px,${span}px)}${kf}${(climb * 100).toFixed(1)}%,100%{transform:translate(-14px,0)}}`
    + '.bounce{animation:bounce .35s steps(1,end) infinite alternate}@keyframes bounce{to{transform:translateY(-2px)}}';
  body += `<g class="walk" transform="translate(-14 0)"><g class="bounce"><path fill="${T.accent}" d="${hiker}"/></g></g>`;

  return svg(W, H, body, { css, title: `Trophy Tent: ${creds.length} credentials and a trail of ${trail.length} roles` });
}

themed('tent', T => tent(T, load()));
console.log('[tent] wrote tent-day.svg, tent-night.svg');

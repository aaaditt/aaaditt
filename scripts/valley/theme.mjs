// The Valley: the one place the look of this profile is defined.
// Tokens are lifted from the portfolio (aadit-portfolio/src/app/globals.css,
// src/world/world.ts, src/world/daylight.ts) so the README and aaditchandra.com read as one brand.
// Every builder renders twice through `themed()` — a DAY sheet for GitHub's light
// theme and a NIGHT sheet for dark — and the README swaps them with <picture>.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SHARED = {
  accent: '#c8553d',   // rust
  amber: '#ffb347',
  navy: '#27374d',
  window: '#ffc070',   // warm window light at night
  // ground tops / bodies from world.ts
  grass: ['#86c25a', '#7ab852', '#92cc64', '#80bd56'],
  sand: ['#e3d2a0', '#dccb97'],
  path: ['#c7a878', '#bf9f70', '#cdb083'],
  stone: ['#a39382', '#978877', '#9c8c7b'],
  snow: ['#f4f6f5', '#eceff0'],
  bed: ['#c9bb8c', '#bfb183'],
  dirt: '#8a6748',
  highRock: '#7d819a',
  water: '#4f9fd8',
  waterDeep: '#3b84c0',
};

export const DAY = {
  ...SHARED,
  name: 'day',
  skyTop: '#5fb4ee', skyMid: '#a9dcf7', haze: '#eef0dc',
  ink: '#17202b', inkSoft: '#3c4857',
  panel: '#fffcf4', panelInk: '#17202b', panelSoft: '#485465',
  panelLine: 'rgba(23,32,43,.14)', panelAccent: '#a8432f',
  bubble: '#ffffff', bubbleInk: '#17202b',
  edge: '#27374d', shadow: 'rgba(23,32,43,.35)',
  glow: '#ffb347',
  // a sequential ramp for magnitudes (empty -> hottest): grass greens
  heat: ['#e6e4d2', '#bfe09a', '#92cc64', '#5fa83c', '#3d7f26'],
  // categorical slots (language bars etc.), fixed order, mid-lightness so each reads on cream (workshop)
  cat: ['#c8553d', '#2a8f84', '#d18a1e', '#3b78b8', '#8a5aa0', '#5a9a3a'],
};

export const NIGHT = {
  ...SHARED,
  name: 'night',
  skyTop: '#0d1328', skyMid: '#1a2140', haze: '#1a2140',
  ink: '#f4f1e8', inkSoft: 'rgba(244,241,232,.76)',
  panel: '#0d1322', panelInk: '#f4f1e8', panelSoft: 'rgba(244,241,232,.76)',
  panelLine: 'rgba(255,255,255,.16)', panelAccent: '#ffc56b',
  bubble: '#1d2640', bubbleInk: '#f4f1e8',
  edge: 'rgba(244,241,232,.55)', shadow: 'rgba(0,0,0,.55)',
  glow: '#ffc56b',
  grass: ['#3f6b3a', '#38633a', '#467442', '#3c6838'],
  water: '#22406b', waterDeep: '#1a3257',
  heat: ['#1d2640', '#5a4a2a', '#9a6a2a', '#e0952f', '#ffc56b'],  // lanterns lighting up
  cat: ['#e8735a', '#3fbfae', '#ffb347', '#6aa8e8', '#b48ad6', '#86c25a'],  // same slots, lifted for navy (workshop)
};

export const THEMES = [DAY, NIGHT];

// ---------- type ----------
// GitHub renders SVG inside <img>: no external fonts load. Pixel display text is drawn
// as <rect> pixels (see pixelText). Body text falls back to system UI / mono stacks.
export const SANS = `font-family:'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif`;
export const MONO = `font-family:'Geist Mono',ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace`;

export const esc = s => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- pixel lettering ----------
// Seven-pixel capitals from the portfolio (src/ui/pixelArt.tsx), extended to a full
// A–Z 0–9 set in the same 2px-stroke style by font.mjs. Import { glyph } from './font.mjs'.

/** Rows of "#"/"." -> one <path> of unit squares (crisp, tiny). */
export function pixelPath(rows, size = 1, x0 = 0, y0 = 0) {
  let d = '';
  rows.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (row[c] !== '#') { c++; continue; }
      let e = c;
      while (e < row.length && row[e] === '#') e++;
      d += `M${x0 + c * size} ${y0 + r * size}h${(e - c) * size}v${size}h${-(e - c) * size}z`;
      c = e;
    }
  });
  return d;
}

// ---------- isometric projection ----------
// Classic 2:1 dimetric. World x to the right-down, z to the left-down, y up.
// One block is `s` px wide on screen.
export const iso = (x, y, z, s = 12) => ({
  X: (x - z) * s,
  Y: (x + z) * s / 2 - y * s,
});

/** Shade a hex colour: f<1 darker, f>1 lighter. */
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = i => Math.max(0, Math.min(255, Math.round(((n >> i) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** The three visible faces of a unit block at (x,y,z), three-step lit like the portfolio's voxels. */
export function voxelFaces(x, y, z, top, side = top, s = 12) {
  const p = (a, b, c) => { const q = iso(a, b, c, s); return `${q.X.toFixed(1)},${q.Y.toFixed(1)}`; };
  return {
    top: `${p(x, y + 1, z)} ${p(x + 1, y + 1, z)} ${p(x + 1, y + 1, z + 1)} ${p(x, y + 1, z + 1)}`,
    left: `${p(x, y + 1, z + 1)} ${p(x + 1, y + 1, z + 1)} ${p(x + 1, y, z + 1)} ${p(x, y, z + 1)}`,
    right: `${p(x + 1, y + 1, z)} ${p(x + 1, y + 1, z + 1)} ${p(x + 1, y, z + 1)} ${p(x + 1, y, z)}`,
    colors: { top, left: shade(side, 0.78), right: shade(side, 0.62) },
  };
}

/**
 * Faces of an axis-aligned box (w along x, h up, d along z) as polygon point strings,
 * lit like voxelFaces. Draw order: top, left (z+d face), right (x+w face). (workshop)
 */
export function isoBox(x, y, z, w, h, d, s = 12) {
  const p = (a, b, c) => { const q = iso(a, b, c, s); return `${q.X.toFixed(1)},${q.Y.toFixed(1)}`; };
  return {
    top: `${p(x, y + h, z)} ${p(x + w, y + h, z)} ${p(x + w, y + h, z + d)} ${p(x, y + h, z + d)}`,
    left: `${p(x, y + h, z + d)} ${p(x + w, y + h, z + d)} ${p(x + w, y, z + d)} ${p(x, y, z + d)}`,
    right: `${p(x + w, y + h, z)} ${p(x + w, y + h, z + d)} ${p(x + w, y, z + d)} ${p(x + w, y, z)}`,
  };
}

// ---------- shared furniture ----------

/** The portfolio's dialog box: cream/ink panel, hard edge, offset shadow. */
export const DIALOG = (T, x, y, w, h, { r = 6, off = 5 } = {}) =>
  `<rect x="${x + off}" y="${y + off}" width="${w}" height="${h}" rx="${r}" fill="${T.shadow}"/>`
+ `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${T.panel}" stroke="${T.edge}" stroke-width="2.5"/>`;

/** Reduced-motion override every animated SVG must include. */
export const REDUCED = `@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}`;

/** A standard SVG shell. `css` goes into <style>; always appends REDUCED. */
export const svg = (W, H, body, { css = '', title = '' } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"${title ? ` aria-label="${esc(title)}"` : ''}>`
+ (title ? `<title>${esc(title)}</title>` : '')
+ `<style>${css}${REDUCED}</style>${body}</svg>`;

/**
 * Render a themed asset twice: assets/<name>-day.svg and assets/<name>-night.svg.
 * `render(T)` returns the full SVG string for theme T.
 */
export function themed(name, render) {
  for (const T of THEMES) {
    const out = `assets/${name}-${T.name}.svg`;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, render(T));
  }
  return name;
}

// ---------- time ----------
export const stamp = (tzOffset = 4) => {
  const t = new Date(Date.now() + tzOffset * 3600e3);
  const p = n => String(n).padStart(2, '0');
  return {
    date: t.toISOString().slice(0, 10),
    hhmm: `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`,
  };
};

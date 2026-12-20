#!/usr/bin/env node
// Renders assets/pulse-{day,night}.svg: commit rhythm and recent activity, in the valley's
// dialog boxes. Left: the 24 hours (Dubai time) as stacked pixel blocks under a day/night sky,
// the best 4-hour window bracketed in rust. Right: last push / this week / peak window, and a
// NOW box from data/now.json (the one hand-written signal, so it is never stale by accident).
//
//   GITHUB_TOKEN=$(gh auth token) GH_LOGIN=aaaditt node scripts/build-pulse.mjs
//   node scripts/build-pulse.mjs --mock
import { themed, svg, shade, stamp } from './valley/theme.mjs';
import { events, analyse, nowJson, TZ, TZ_LABEL, LOGIN } from './valley/gh.mjs';
import { pix, mono, tabPanel } from './valley/workshop.mjs';

const W = 1000, H = 300;
const a = analyse(await events());
const NOW = nowJson();
const pad2 = n => String(n).padStart(2, '0');

function render(T) {
  const night = T.name === 'night';
  const now = stamp(TZ);
  let body = '';

  // ---------- left: the day in blocks ----------
  const LX = 8, LY = 20, LW = 478, LH = 262;
  body += tabPanel(T, LX, LY, LW, LH, 'WHEN I SHIP');
  const CX = LX + 26, CW = 16, CG = 1.5, BASE = LY + 206, MAXB = 11, BLK = 11;   // 24 columns, up to 11 blocks
  const max = Math.max(1, ...a.hours);
  // sky: night hours shaded, day hours lit
  for (let h = 0; h < 24; h++) {
    const x = CX + h * (CW + CG);
    const day = h >= 6 && h < 18;
    body += `<rect x="${x}" y="${LY + 40}" width="${CW + CG}" height="${BASE - LY - 40}" fill="${day ? (night ? '#1a2342' : '#eaf5fb') : (night ? '#0a0f1c' : '#e4e3ea')}"/>`;
  }
  // sun over noon, moon over midnight
  body += `<path d="M${CX + 12 * (CW + CG) - 5} ${LY + 48}h10v2h2v2h2v6h-2v2h-2v2h-10v-2h-2v-2h-2v-6h2v-2h2z" fill="#ffd36e"/>`;
  body += `<path d="M${CX + 2} ${LY + 48}h8v2h2v2h-4v2h-2v4h2v2h4v2h-2v2h-8v-2h-2v-2h-2v-8h2v-2h2z" fill="${night ? '#f6e7c1' : '#8d93a8'}"/>`;
  // ground line
  body += `<rect x="${CX - 4}" y="${BASE}" width="${24 * (CW + CG) + 6}" height="4" fill="${night ? T.grass[0] : T.grass[1]}"/>`;
  body += `<rect x="${CX - 4}" y="${BASE + 4}" width="${24 * (CW + CG) + 6}" height="6" fill="${night ? '#3a2e26' : T.dirt}"/>`;
  const inPeak = h => ((h - a.peak[0] + 24) % 24) < 4;
  for (let h = 0; h < 24; h++) {
    const v = a.hours[h];
    const n = v ? Math.max(1, Math.round((v / max) * MAXB)) : 0;
    const x = CX + h * (CW + CG);
    const lv = v === 0 ? 0 : v / max > 0.75 ? 4 : v / max > 0.5 ? 3 : v / max > 0.25 ? 2 : 1;
    const c = night ? T.heat[lv] : T.heat[lv];
    let d = '', lip = '';
    for (let k = 0; k < n; k++) {
      const y = BASE - (k + 1) * BLK;
      d += `M${x + 1} ${y + 1}h${CW - 2}v${BLK - 2}h${-(CW - 2)}z`;
      lip += `M${x + 1} ${y + 1}h${CW - 2}v2h${-(CW - 2)}z`;
    }
    if (n) body += `<g class="col" style="animation-delay:${(0.3 + h * 0.03).toFixed(2)}s"><path d="${d}" fill="${c}"/><path d="${lip}" fill="${shade(c, 1.15)}"/></g>`;
    if (h % 6 === 0) body += mono(pad2(h), x + CW / 2, BASE + 28, 11, T.panelSoft, { anchor: 'middle' });
  }
  // the peak window, bracketed
  const px0 = CX + a.peak[0] * (CW + CG), pw = 4 * (CW + CG) - CG;
  // bracket under the four peak hours (wraps past midnight onto the left edge)
  let br = '';
  for (let k = 0; k < 4; k++) {
    const h = (a.peak[0] + k) % 24, x = CX + h * (CW + CG);
    br += `M${x} ${BASE + 16}h${CW + (k < 3 && h < 23 ? CG : 0)}v2h${-(CW + (k < 3 && h < 23 ? CG : 0))}z`;
    if (k === 0 || h === 0) br += `M${x} ${BASE + 12}h2v4h-2z`;
    if (k === 3 || h === 23) br += `M${x + CW - 2} ${BASE + 12}h2v4h-2z`;
  }
  body += `<path d="${br}" fill="${T.accent}"/>`;
  body += mono(`peak ${pad2(a.peak[0])}–${pad2(a.peak[1])} · ${TZ_LABEL}`, LX + LW - 22, LY + 30, 11, T.panelSoft, { anchor: 'end' });
  body += mono(`${a.total} recent pushes, hour by hour`, LX + 22, LY + 30, 11, T.panelSoft);

  // ---------- right top: the numbers ----------
  const RX = 512, RY = 20, RW = 476, RH = 112;
  body += tabPanel(T, RX, RY, RW, RH, 'PULSE');
  const status = (NOW.status || 'ON AIR').toUpperCase();
  body += `<rect class="lamp" x="${RX + RW - 92}" y="${RY + 12}" width="8" height="8" fill="${T.accent}"/>`;
  body += pix(status, RX + RW - 78, RY + 13, 1, T.panelAccent);
  const cut = s => (s.length > 14 ? s.slice(0, 13) + '…' : s);
  const cols = [
    ['LAST PUSH', a.lastRepo ? cut(a.lastRepo) : '—', a.lastAgo || 'no recent pushes'],
    ['THIS WEEK', `${a.weekCommits} commits`, a.weekRepos ? `across ${a.weekRepos} repo${a.weekRepos > 1 ? 's' : ''}` : 'quiet week'],
    ['PEAK WINDOW', `${pad2(a.peak[0])}–${pad2(a.peak[1])}`, 'gst'],
  ];
  cols.forEach(([lb, v, sub], i) => {
    const x = RX + 22 + i * 152;
    body += `<g class="up" style="animation-delay:${(0.4 + i * 0.1).toFixed(2)}s">`
      + pix(lb, x, RY + 36, 1, T.panelSoft)
      + mono(v, x, RY + 70, 17, i === 2 ? T.panelAccent : T.panelInk, { weight: 600 })
      + mono(sub, x, RY + 90, 11, T.panelSoft) + `</g>`;
  });

  // ---------- right bottom: NOW ----------
  const NX = 512, NY = 156, NW = 476, NH = 126;
  body += tabPanel(T, NX, NY, NW, NH, 'NOW');
  const rows = [
    NOW.building && ['building', NOW.building],
    NOW.learning && ['learning', NOW.learning],
    NOW.open_to && ['open to', NOW.open_to],
  ].filter(Boolean).slice(0, 3);
  // the value column is ~340px: shrink long lines to 11px, then trim
  const ROOM = NW - 118 - 18;
  const fitSize = v => Math.max(11, Math.min(13, Math.floor(ROOM / (v.length * 0.61))));
  const fit = v => (v.length * 0.61 * 11 > ROOM ? v.slice(0, Math.floor(ROOM / (0.61 * 11)) - 1) + '\u2026' : v);
  rows.forEach(([k, v], i) => {
    const y = NY + 38 + i * 28;
    body += `<g class="up" style="animation-delay:${(0.8 + i * 0.12).toFixed(2)}s">`
      + pix('▶', NX + 22, y - 9, 1.5, T.accent)
      + mono(k, NX + 36, y, 13, T.panelSoft)
      + mono(fit(v), NX + 118, y, fitSize(v), T.panelInk) + `</g>`;
  });
  // a blinking caret on the last line, like the portfolio's dialogue box
  body += `<rect class="caret" x="${NX + NW - 26}" y="${NY + NH - 22}" width="8" height="8" fill="${T.panelAccent}"/>`;
  body += mono(`synced ${now.hhmm} gst`, NX + NW - 36, NY + NH - 13, 11, T.panelSoft, { anchor: 'end' });

  const css = `
.col{transform-box:fill-box;transform-origin:center bottom;animation:grow .55s cubic-bezier(.3,1.5,.5,1) both}
@keyframes grow{from{opacity:0;transform:scaleY(0)}}
.up{animation:up .5s cubic-bezier(.3,1.3,.5,1) both}
@keyframes up{from{opacity:0;transform:translateY(8px)}}
.lamp{animation:bl 1.6s steps(1,end) infinite}
@keyframes bl{0%,55%{opacity:1}55.01%,100%{opacity:.2}}
.caret{transform-box:fill-box;transform-origin:center;animation:hop 1s ease-in-out infinite}
@keyframes hop{50%{transform:translateY(3px)}}`;
  const label = `Commit rhythm for ${LOGIN}: peak window ${pad2(a.peak[0])} to ${pad2(a.peak[1])} ${TZ_LABEL}; last push ${a.lastAgo || 'unknown'}; ${a.weekCommits} commits this week.`;
  return svg(W, H, body, { css, title: label });
}

themed('pulse', render);
console.log('wrote assets/pulse-day.svg, assets/pulse-night.svg');

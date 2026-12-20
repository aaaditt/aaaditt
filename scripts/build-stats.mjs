#!/usr/bin/env node
// Renders assets/stats-{day,night}.svg: the telemetry card, reskinned into the valley.
// A dialog panel of odometer numbers (contributions, streaks, repos, stars, languages)
// over a chunky voxel bar of top languages by bytes across public, non-fork repos.
// (The contribution heatmap moved to the city: build-city.mjs.)
//
//   GITHUB_TOKEN=$(gh auth token) GH_LOGIN=aaaditt node scripts/build-stats.mjs
//   node scripts/build-stats.mjs --mock
import { themed, svg, shade, stamp } from './valley/theme.mjs';
import { contributions, streaks, TZ, LOGIN } from './valley/gh.mjs';
import { pix, mono, tabPanel, digitDefs, odometer, ODO_CSS, fmt } from './valley/workshop.mjs';

const W = 1000, H = 270;
const X0 = 8, Y0 = 20, PW = W - 22, PH = H - 36;
const IN = 40, IW = W - IN * 2;

const data = await contributions();
const { cur, best } = streaks(data.days);

function render(T) {
  const night = T.name === 'night';
  const t = stamp(TZ);
  let body = tabPanel(T, X0, Y0, PW, PH, 'TELEMETRY');
  body += mono(`${LOGIN} · synced ${t.date} ${t.hhmm} gst`, W - IN, Y0 + 22, 11, T.panelSoft, { anchor: 'end' });

  // ---------- numbers ----------
  const tiles = [
    [fmt(data.total), 'contributions · 1y', true],
    [String(cur), 'current streak'],
    [String(best), 'longest streak'],
    [String(data.repos), 'public repos'],
    [String(data.stars ?? 0), 'stars earned'],
    [String(data.langs.length), 'languages'],
  ];
  const TWD = IW / tiles.length;
  tiles.forEach(([v, lb, hot], i) => {
    const x = IN + i * TWD;
    if (i) body += `<path d="${Array.from({ length: 9 }, (_, k) => `M${(x - 16).toFixed(0)} ${54 + k * 7}h2v3h-2z`).join('')}" fill="${T.panelLine}"/>`;
    body += odometer(v, x, 56, 4, hot ? T.panelAccent : T.panelInk, { delay: 0.3 + i * 0.12 }).svg;
    body += mono(lb.toUpperCase(), x, 108, 11, T.panelSoft, { ls: 1.2 });
  });

  // ---------- languages ----------
  const LY = 136;
  body += `<rect x="${IN}" y="${LY}" width="${IW}" height="2" fill="${T.panelLine}"/>`;
  body += pix('LANGUAGES BY BYTES', IN, LY + 20, 2, T.panelInk);
  const langTotal = data.langs.reduce((s, l) => s + l.size, 0) || 1;
  const langs = data.langs.slice(0, 6);
  const shown = langs.reduce((s, l) => s + l.size, 0);
  const otherPct = Math.max(0, 100 - (shown / langTotal) * 100);
  if (otherPct > 0.5) body += mono(`+${otherPct.toFixed(0)}% other`, W - IN, LY + 32, 11, T.panelSoft, { anchor: 'end' });

  const BY = LY + 46, BH = 22, DEPTH = 6;
  let acc = 0, bar = '';
  langs.forEach((l, i) => {
    const w = (l.size / langTotal) * IW, x = IN + acc; acc += w;
    const c = T.cat[i % T.cat.length];
    const ww = Math.max(1, w - 3);
    // a voxel brick: lit top lip, face, darker base, so the bar reads as blocks in the valley
    bar += `<g class="seg" style="animation-delay:${(0.6 + i * 0.12).toFixed(2)}s">`
      + `<rect x="${x.toFixed(1)}" y="${BY}" width="${ww.toFixed(1)}" height="${BH}" fill="${c}"/>`
      + `<rect x="${x.toFixed(1)}" y="${BY}" width="${ww.toFixed(1)}" height="4" fill="${shade(c, 1.18)}"/>`
      + `<rect x="${x.toFixed(1)}" y="${BY + BH}" width="${ww.toFixed(1)}" height="${DEPTH}" fill="${shade(c, 0.66)}"/></g>`;
  });
  bar += `<rect x="${(IN + acc).toFixed(1)}" y="${BY}" width="${Math.max(0, IW - acc).toFixed(1)}" height="${BH + DEPTH}" fill="${T.panelLine}"/>`;
  body += bar;

  // legend: square chip, name, pct
  let lx = IN;
  const LG = BY + BH + DEPTH + 26;
  langs.forEach((l, i) => {
    const pct = ((l.size / langTotal) * 100).toFixed(1) + '%';
    body += `<g class="lg" style="animation-delay:${(0.9 + i * 0.07).toFixed(2)}s">`
      + `<rect x="${lx}" y="${LG - 10}" width="11" height="11" fill="${T.cat[i % T.cat.length]}" stroke="${T.edge}" stroke-width="1.5"/>`
      + mono(l.name, lx + 18, LG, 13, T.panelInk)
      + mono(pct, lx + 18 + (l.name.length + 1) * 7.9, LG, 13, T.panelSoft)
      + `</g>`;
    lx += 18 + (l.name.length + 1 + pct.length) * 7.9 + 22;
  });

  const css = `
.seg{transform-box:fill-box;transform-origin:left center;animation:wipe .7s cubic-bezier(.2,.85,.25,1) both}
@keyframes wipe{from{transform:scaleX(0)}}
.lg{animation:up .5s cubic-bezier(.3,1.3,.5,1) both}
@keyframes up{from{opacity:0;transform:translateY(8px)}}
${ODO_CSS}`;
  const label = `GitHub telemetry for ${LOGIN}: ${data.total} contributions in the last year, current streak ${cur} days, longest ${best}, ${data.repos} public repos, ${data.stars ?? 0} stars, top languages ${langs.map(l => l.name).join(', ')}.`;
  return svg(W, H, `<defs>${digitDefs(4)}</defs>${body}`, { css, title: label });
}

themed('stats', render);
console.log('wrote assets/stats-day.svg, assets/stats-night.svg');

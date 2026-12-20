#!/usr/bin/env node
// Renders assets/seasons-{day,night}.svg: the contribution year as twelve monthly tiles.
// Each tile is a tiny isometric valley in that month's Dubai season (mild green winter,
// a short flowering spring, hazy sand-coloured summer, a warm autumn). Every day of the
// month is a plot; a day with commits grows a block, coloured by the heat ramp. A pixel
// sun (moon at night) travels across all twelve and lights the tile beneath it.
//
//   GITHUB_TOKEN=$(gh auth token) GH_LOGIN=aaaditt node scripts/build-seasons.mjs
//   node scripts/build-seasons.mjs --mock
import { themed, svg, isoBox, shade } from './valley/theme.mjs';
import { contributions, months, quantile, levelOf, rng, LOGIN } from './valley/gh.mjs';
import { pix, mono, fmt } from './valley/workshop.mjs';

const W = 1000, H = 262;
const PAD = 22, N = 12, GAP = 8;
const TW = (W - PAD * 2 - GAP * (N - 1)) / N;      // ≈ 73
const TY = 98, TH = 104;                            // tile box
const S = 5.2;                                      // px per block in the vignettes
const GX = 5, GZ = 7;                               // 35 plots: enough for any month
const CYCLE = 24;                                   // seconds for the sun to cross the year

const data = await contributions();
const ms = months(data.days);
const scale = quantile(data.days, 0.9);

// month (1-12) -> season, as the Gulf has them
const seasonOf = m => (m === 12 || m <= 2 ? 'winter' : m <= 4 ? 'spring' : m <= 9 ? 'summer' : 'autumn');

const SEASONS = {
  day: {
    winter: { sky: ['#8fcbef', '#d7eef8'], ground: '#86c25a', alt: '#7ab852', side: '#8a6748' },
    spring: { sky: ['#9fd6f4', '#e9f5df'], ground: '#92cc64', alt: '#86c25a', side: '#8a6748' },
    summer: { sky: ['#e9c98a', '#f7ead0'], ground: '#e3d2a0', alt: '#dccb97', side: '#b08a5c' },
    autumn: { sky: ['#a9d3e6', '#f2e6c8'], ground: '#c9bb8c', alt: '#a9bf6e', side: '#8a6748' },
  },
  night: {
    winter: { sky: ['#0d1328', '#1d2a4a'], ground: '#2f5232', alt: '#2a4a2e', side: '#3a2e26' },
    spring: { sky: ['#0f1530', '#22284a'], ground: '#34593a', alt: '#2f5232', side: '#3a2e26' },
    summer: { sky: ['#1a1630', '#3a2a3a'], ground: '#5a5040', alt: '#544a3a', side: '#3a3026' },
    autumn: { sky: ['#121630', '#2c2840'], ground: '#46503a', alt: '#3e4836', side: '#3a2e26' },
  },
};

function render(T) {
  const night = T.name === 'night';
  const R = rng(3);
  let defs = '', tiles = '', css = '';

  // ---------- header ----------
  let head = pix('THE YEAR IN SEASONS', PAD, 20, 3, T.ink);
  head += mono('a tile per month, a block for every day with commits · under each: contributions · active days', PAD, 62, 12, night ? T.inkSoft : T.panelSoft);
  head += mono(`${fmt(ms.reduce((s, m) => s + m.total, 0))} contributions`, W - PAD, 34, 13, T.ink, { anchor: 'end', weight: 600 });
  head += mono(`${ms[0]?.label ?? ''} ${ms[0]?.year ?? ''} – ${ms.at(-1)?.label ?? ''} ${ms.at(-1)?.year ?? ''}`, W - PAD, 52, 12, night ? T.inkSoft : T.panelSoft, { anchor: 'end' });

  ms.forEach((mo, i) => {
    const x0 = PAD + i * (TW + GAP);
    const se = seasonOf(mo.month);
    const P = SEASONS[T.name][se];
    const id = `s${i}`;
    defs += `<linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky[0]}"/><stop offset="1" stop-color="${P.sky[1]}"/></linearGradient>`
      + `<clipPath id="c${id}"><rect x="${x0.toFixed(1)}" y="${TY}" width="${TW.toFixed(1)}" height="${TH}" rx="5"/></clipPath>`;

    // the island: world origin so its 12-block-wide diamond centres in the tile
    const ox = x0 + TW / 2 - ((GX - GZ) / 2) * S, oy = TY + 46;
    const pts = s => s.split(' ').map(p => { const [a, b] = p.split(',').map(Number); return `${(a + ox).toFixed(1)},${(b + oy).toFixed(1)}`; }).join(' ');
    const poly = (f, c) => `<polygon points="${pts(f)}" fill="${c}"/>`;

    let scene = `<rect x="${x0.toFixed(1)}" y="${TY}" width="${TW.toFixed(1)}" height="${TH}" fill="url(#g${id})"/>`;
    // season furniture behind the island
    if (se === 'summer') scene += `<rect class="haze" x="${x0.toFixed(1)}" y="${TY + 22}" width="${TW.toFixed(1)}" height="26" fill="${night ? '#ff9a5a' : '#fff4d6'}" style="animation-delay:${(i * 0.4).toFixed(1)}s"/>`;
    if (se === 'winter' && !night) scene += `<path d="M${(x0 + 10).toFixed(0)} ${TY + 18}h8v-3h5v-3h8v3h4v3h4v4h-29z" fill="#fff" opacity=".9"/>`;
    if (night) {
      let st = '';
      for (let k = 0; k < (se === 'summer' ? 3 : 7); k++) st += `M${(x0 + 4 + R() * (TW - 8)).toFixed(0)} ${(TY + 4 + R() * 26).toFixed(0)}h1.5v1.5h-1.5z`;
      scene += `<path d="${st}" fill="#f4f1e8" opacity=".7"/>`;
    }

    // slab
    const slab = isoBox(0, -1, 0, GX, 1, GZ, S);
    scene += poly(slab.left, shade(P.side, 0.95)) + poly(slab.right, shade(P.side, 0.78)) + poly(slab.top, P.ground);

    // plots: day k of the month at (k % GX, k / GX); the island is GX wide, GZ deep
    const first = new Date(Date.UTC(mo.year, mo.month - 1, 1)).getUTCDay();
    let blocks = '';
    // days in reading order on the island, the 1st at the back corner
    const cells = mo.days.map((d, j) => ({ d, x: j % GX, z: Math.floor(j / GX) }));
    let tilesD = '';
    for (const { d, x, z } of cells) {
      const c = d.count;
      const inset = 0.12;
      const flat = isoBox(x + inset, 0, z + inset, 1 - 2 * inset, 0.02, 1 - 2 * inset, S).top;
      tilesD += `<polygon points="${pts(flat)}" fill="${c > 0 ? shade(T.heat[1], night ? 0.7 : 1) : (x + z) % 2 ? P.alt : shade(P.ground, 1.06)}"/>`;
      if (se === 'spring' && c === 0 && R() < 0.5) {
        // a flower on a quiet day
        const f = isoBox(x + 0.4, 0, z + 0.4, 0.2, 0.2, 0.2, S).top;
        tilesD += `<polygon points="${pts(f)}" fill="${R() < 0.5 ? '#f2a0b8' : '#ffd36e'}"/>`;
      }
    }
    // blocks, back to front so nearer ones overlap farther ones
    cells.sort((a, b) => (a.x + a.z) - (b.x + b.z) || a.x - b.x);
    for (const { d, x, z } of cells) {
      if (d.count <= 0) continue;
      const lv = levelOf(d.count, scale);
      const h = 0.7 + lv * 0.55;
      const b = isoBox(x + 0.16, 0, z + 0.16, 0.68, h, 0.68, S);
      const body = night ? '#2a3450' : T.heat[lv];
      const roof = night ? T.heat[lv] : shade(T.heat[lv], 1.12);
      blocks += poly(b.left, shade(body, 0.86)) + poly(b.right, shade(body, 0.7)) + poly(b.top, roof);
      if (night && lv >= 2) {
        // one lit window on the front face
        const wv = isoBox(x + 0.36, h * 0.35, z + 0.84, 0.22, h * 0.3, 0.001, S).left;
        blocks += poly(wv, lv >= 3 ? T.window : shade(T.heat[lv], 1.3));
      }
    }
    scene += tilesD + `<g class="grow" style="animation-delay:${(0.35 + i * 0.08).toFixed(2)}s">${blocks}</g>`;
    // the light that passes over as the sun does
    scene += `<rect class="lit" x="${x0.toFixed(1)}" y="${TY}" width="${TW.toFixed(1)}" height="${TH}" fill="${night ? '#ffc56b' : '#fff6d8'}" style="animation-delay:${(i * CYCLE / N - 1).toFixed(2)}s"/>`;

    tiles += `<g class="tile" style="animation-delay:${(0.1 + i * 0.06).toFixed(2)}s">`
      + `<rect x="${(x0 + 3).toFixed(1)}" y="${TY + 3}" width="${TW.toFixed(1)}" height="${TH}" rx="5" fill="${T.shadow}"/>`
      + `<g clip-path="url(#c${id})">${scene}</g>`
      + `<rect x="${x0.toFixed(1)}" y="${TY}" width="${TW.toFixed(1)}" height="${TH}" rx="5" fill="none" stroke="${T.edge}" stroke-width="2"/>`
      + pix(mo.label, x0 + TW / 2, TY + TH + 12, 2, i === N - 1 ? T.accent : T.ink, 'middle')
      + mono(`${fmt(mo.total)} · ${mo.active}d`, (x0 + TW / 2).toFixed(1), TY + TH + 44, 11, night ? T.inkSoft : T.panelSoft, { anchor: 'middle' })
      + `</g>`;
  });

  // ---------- the sun (or moon) crossing the year ----------
  const firstX = PAD + TW / 2, lastX = PAD + (N - 1) * (TW + GAP) + TW / 2;
  const body = night
    ? `<path d="M5 0h8v2h3v3h2v8h-2v3h-3v2h-8v-2h-3v-3h-2v-8h2v-3h3z" fill="#f6e7c1"/><path d="M6 5h4v4h-4zM12 11h3v3h-3z" fill="#e0cc9c"/>`
    : `<path d="M5 0h8v2h3v3h2v8h-2v3h-3v2h-8v-2h-3v-3h-2v-8h2v-3h3z" fill="#ffd36e"/><path d="M5 4h5v2h-5zM3 6h2v4h-2z" fill="#fff2c4"/>`
      + `<path class="rays" d="M8 -6h2v4h-2zM8 20h2v4h-2zM-6 8h4v2h-4zM20 8h4v2h-4z" fill="#ffb347"/>`;
  const sun = `<g transform="translate(${(firstX - 9).toFixed(1)} 70)"><g class="sunx"><g class="suny">${body}</g></g></g>`;
  // a dotted pixel path the sun follows
  let track = '';
  for (let x = firstX; x <= lastX; x += 10) {
    const t = (x - firstX) / (lastX - firstX);
    const y = 79 + 10 * (1 - Math.sin(Math.PI * t));
    track += `M${x.toFixed(0)} ${y.toFixed(0)}h2v2h-2z`;
  }
  const dist = lastX - firstX;

  css = `
.tile{transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.3,1.4,.5,1) both}
@keyframes pop{from{opacity:0;transform:translateY(14px) scale(.92)}}
.grow{transform-box:fill-box;transform-origin:center bottom;animation:grow .6s cubic-bezier(.3,1.5,.5,1) both}
@keyframes grow{from{opacity:0;transform:scaleY(.2)}}
.haze{animation:haze 3.4s ease-in-out infinite alternate;opacity:.35}
@keyframes haze{from{opacity:.15;transform:translateY(2px)}to{opacity:.5;transform:translateY(-2px)}}
.lit{opacity:0;animation:lit ${CYCLE}s linear infinite}
@keyframes lit{0%{opacity:0}4%{opacity:${night ? '.16' : '.32'}}8.3%{opacity:0}100%{opacity:0}}
.sunx{animation:sx ${CYCLE}s linear infinite}
@keyframes sx{from{transform:translateX(0)}to{transform:translateX(${dist.toFixed(0)}px)}}
.suny{animation:sy ${CYCLE}s linear infinite}
@keyframes sy{0%,100%{transform:translateY(10px)}12.5%,87.5%{transform:translateY(6.2px)}25%,75%{transform:translateY(2.9px)}37.5%,62.5%{transform:translateY(.8px)}50%{transform:translateY(0)}}
.rays{transform-box:fill-box;transform-origin:center;animation:rays 1.6s steps(2,end) infinite}
@keyframes rays{50%{opacity:.35}}`;

  const label = `${LOGIN}'s contributions, month by month: ` + ms.map(m => `${m.label} ${m.total}`).join(', ');
  return svg(W, H, `<defs>${defs}</defs>${head}<path d="${track}" fill="${night ? T.inkSoft : T.panelSoft}" opacity=".45"/>${tiles}${sun}`, { css, title: label });
}

themed('seasons', render);
console.log('wrote assets/seasons-day.svg, assets/seasons-night.svg');

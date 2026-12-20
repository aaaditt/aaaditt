#!/usr/bin/env node
// Renders assets/city-{day,night}.svg: the last 52 weeks of contributions as an isometric
// voxel city. 52 columns (weeks) x 7 rows (Sun..Sat) of plots on stepped terraces; each day
// with commits gets a tower whose height is log-scaled to its count and whose colour is the
// heat ramp. Day: green valley terraces. Night: a dark town whose windows light up amber.
//
//   GITHUB_TOKEN=$(gh auth token) GH_LOGIN=aaaditt node scripts/build-city.mjs
//   node scripts/build-city.mjs --mock
import { themed, svg, isoBox, iso, shade, esc, stamp } from './valley/theme.mjs';
import { contributions, streaks, busiest, quantile, levelOf, rng, MON, TZ, LOGIN } from './valley/gh.mjs';
import { pix, mono, tabPanel, digitDefs, odometer, ODO_CSS, fmt } from './valley/workshop.mjs';

const W = 1000, H = 460;
const S = 12;                         // px per block
const OX = 238, OY = 80;              // screen position of world origin
const NX = 52, NZ = 7;
const HMAX = 5.0;                    // tallest tower, in blocks
const STEP = 0.2;                     // terrace step between weekday rows
const base = z => (NZ - 1 - z) * STEP;  // back rows (Sunday) sit highest

const data = await contributions();

// the last 52 weeks, Sunday-first; pad the (partial) current week so every column has 7 rows
const weeks = data.weeks.slice(-NX).map(w => {
  const col = new Array(7).fill(null);
  for (const d of w) col[new Date(d.date + 'T00:00:00Z').getUTCDay()] = d;
  return col;
});
const shown = weeks.flat().filter(Boolean);
const { cur, best } = streaks(data.days);
const top = busiest(shown);
const scale = quantile(shown, 0.9);
const cap = Math.max(4, quantile(shown, 0.97));
const heightOf = c => 0.55 + (HMAX - 0.55) * Math.min(1, Math.log1p(c) / Math.log1p(cap));

const P = (x, y, z) => { const q = iso(x, y, z, S); return [OX + q.X, OY + q.Y]; };
const pt = (x, y, z) => P(x, y, z).map(v => v.toFixed(1)).join(',');
const poly = (pts, fill, extra = '') => `<polygon points="${pts}" fill="${fill}"${extra}/>`;
// iso polygon in world coords → translated point string
const shift = s => s.split(' ').map(p => { const [a, b] = p.split(',').map(Number); return `${(a + OX).toFixed(1)},${(b + OY).toFixed(1)}`; }).join(' ');
const box = (x, y, z, w, h, d) => { const f = isoBox(x, y, z, w, h, d, S); return { top: shift(f.top), left: shift(f.left), right: shift(f.right) }; };
// a parallelogram on a face, as path data
const quad = (a, b, c, d) => `M${P(...a).map(v => v.toFixed(1)).join(' ')}L${P(...b).map(v => v.toFixed(1)).join(' ')}L${P(...c).map(v => v.toFixed(1)).join(' ')}L${P(...d).map(v => v.toFixed(1)).join(' ')}Z`;

function render(T) {
  const night = T.name === 'night';
  const R = rng(9);
  const groundTop = night ? '#2c4a33' : T.grass[0];
  const dirt = night ? '#3a2e26' : T.dirt;
  const wallNight = '#2a3450';

  // ---------- sky ----------
  let sky = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0" stop-color="${T.skyTop}"/><stop offset=".62" stop-color="${T.skyMid}"/><stop offset="1" stop-color="${T.haze}"/></linearGradient>`
    + `<clipPath id="frame"><rect x="4" y="4" width="${W - 14}" height="${H - 14}" rx="8"/></clipPath>`
    + digitDefs(3) + `</defs>`;
  sky += `<rect x="9" y="9" width="${W - 14}" height="${H - 14}" rx="8" fill="${T.shadow}"/>`;
  sky += `<rect x="4" y="4" width="${W - 14}" height="${H - 14}" rx="8" fill="url(#sky)"/>`;

  let deco = '';
  if (night) {
    // stars, some twinkling
    let st = '', tw = '';
    for (let i = 0; i < 70; i++) {
      const x = 20 + R() * 950, y = 14 + R() * 250;
      // keep the city's own footprint clear-ish: stars only above the back edge
      if (y > 40 + (x - OX) * 0.5 && x > OX) continue;
      const s = R() < 0.2 ? 2 : 1.4;
      (R() < 0.3 ? (tw += `M${x.toFixed(0)} ${y.toFixed(0)}h${s}v${s}h-${s}z`) : (st += `M${x.toFixed(0)} ${y.toFixed(0)}h${s}v${s}h-${s}z`));
    }
    deco += `<path d="${st}" fill="#f4f1e8" opacity=".55"/><path class="twinkle" d="${tw}" fill="#ffe2a8"/>`;
    // pixel moon
    deco += `<g transform="translate(930 30)"><path d="M6 0h12v3h6v3h3v6h3v12h-3v6h-3v3h-6v3h-12v-3h-6v-3h-3v-6h-3v-12h3v-6h3v-3h6z" fill="#f6e7c1"/>`
      + `<path d="M8 9h6v6h-6zM18 20h5v5h-5zM9 25h3v3h-3z" fill="#e0cc9c"/></g>`;
    // a drone drifting over the town, its lamp blinking
    deco += `<g class="drift" style="animation-duration:38s"><g transform="translate(0 64)">`
      + `<path d="M0 6h22v4h-22zM3 3h4v3h-4zM15 3h4v3h-4zM-3 1h10v2h-10zM15 1h10v2h-10zM8 10h6v3h-6z" fill="#5d6b8a"/>`
      + `<rect class="blink" x="9" y="13" width="4" height="3" fill="${T.amber}"/></g></g>`;
  } else {
    // pixel sun + clouds drifting
    deco += `<g transform="translate(928 26)"><path d="M9 0h18v3h6v6h3v18h-3v6h-6v3h-18v-3h-6v-6h-3v-18h3v-6h6z" fill="#ffd36e"/>`
      + `<path d="M9 6h9v3h-9zM6 9h3v6h-3z" fill="#fff2c4"/></g>`;
    const cloud = (x, y, s) => `M${x} ${y + 4 * s}h${4 * s}v${-2 * s}h${3 * s}v${-2 * s}h${6 * s}v${2 * s}h${3 * s}v${2 * s}h${3 * s}v${4 * s}h${-19 * s}z`;
    deco += `<g class="drift" style="animation-duration:46s"><path d="${cloud(0, 40, 3)}" fill="#ffffff" opacity=".92"/></g>`;
    deco += `<g class="drift" style="animation-duration:70s;animation-delay:-30s"><path d="${cloud(0, 92, 2)}" fill="#ffffff" opacity=".8"/></g>`;
  }

  // ---------- terraces: one slab per weekday row, back to front ----------
  let ground = '';
  for (let z = 0; z < NZ; z++) {
    const b = box(-0.3, -1.1, z, NX + 0.6, base(z) + 1.1, 1);
    ground += poly(b.left, shade(dirt, 0.92)) + poly(b.right, shade(dirt, 0.75)) + poly(b.top, groundTop);
  }
  // a grassy lip on the front riser so the terraces read as turf over soil
  const lip = box(-0.3, -0.32, NZ - 1, NX + 0.6, 0.32, 1);
  ground += poly(lip.left, shade(groundTop, 0.82));

  // plot tiles (one merged path per colour), with a little turf variation between them
  const tileBy = new Map();
  const addTile = (col, d) => tileBy.set(col, (tileBy.get(col) || '') + d);
  weeks.forEach((col, x) => col.forEach((d, z) => {
    const y = base(z) + 0.001;
    const inset = 0.1;
    const fill = d ? (d.count > 0 ? shade(T.heat[Math.max(1, levelOf(d.count, scale))], night ? 0.55 : 0.9) : T.heat[0]) : (night ? '#24304a' : shade(T.heat[0], 1.02));
    addTile(fill, quad([x + inset, y, z + inset], [x + 1 - inset, y, z + inset], [x + 1 - inset, y, z + 1 - inset], [x + inset, y, z + 1 - inset]));
  }));
  for (const [col, d] of tileBy) ground += `<path d="${d}" fill="${col}"${night ? '' : ' opacity=".95"'}/>`;

  // ---------- towers, one group per week so they rise in week by week ----------
  let city = '';
  let flag = '';
  weeks.forEach((col, x) => {
    let g = '';
    col.forEach((d, z) => {
      if (!d || d.count <= 0) return;
      const lv = levelOf(d.count, scale);
      const h = heightOf(d.count);
      const fw = 0.68, fx = x + (1 - fw) / 2, fz = z + (1 - fw) / 2, y0 = base(z);
      const b = box(fx, y0, fz, fw, h, fw);
      const body = night ? wallNight : T.heat[lv];
      const roof = night ? shade(T.heat[lv], 0.95) : shade(T.heat[lv], 1.12);
      g += poly(b.left, shade(body, 0.86)) + poly(b.right, shade(body, 0.7)) + poly(b.top, roof);
      // windows: two columns per face, a floor every 0.6 blocks
      let lit = '', dark = '';
      const litP = night ? [0, 0.35, 0.55, 0.8, 1][lv] : 1;
      for (let f = 0.28; f + 0.24 < h - 0.12; f += 0.6) {
        for (const u of [0.13, 0.41]) {
          const a = y0 + f, c = a + 0.24;
          const wl = quad([fx + u, c, fz + fw], [fx + u + 0.14, c, fz + fw], [fx + u + 0.14, a, fz + fw], [fx + u, a, fz + fw]);
          const wr = quad([fx + fw, c, fz + u], [fx + fw, c, fz + u + 0.14], [fx + fw, a, fz + u + 0.14], [fx + fw, a, fz + u]);
          for (const wd of [wl, wr]) (R() < litP ? (lit += wd) : (dark += wd));
        }
      }
      if (night) {
        if (dark) g += `<path d="${dark}" fill="#1a2238"/>`;
        if (lit) g += `<path${R() < 0.12 ? ` class="flicker" style="animation-delay:${(R() * 6).toFixed(1)}s"` : ''} d="${lit}" fill="${lv >= 3 ? T.window : shade(T.heat[lv], 1.25)}"/>`;
      } else if (lit) {
        g += `<path d="${lit}" fill="${T.panel}" opacity=".5"/>`;
      }
      if (top && d.date === top.date) {
        const [px, py] = P(fx + fw / 2, y0 + h, fz + fw / 2);
        flag += `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)})">`
          + `<rect x="-1" y="-30" width="2" height="30" fill="${night ? '#f4f1e8' : T.navy}"/>`
          + `<path class="wave" d="M1 -30h14v3h3v3h-3v3h-14z" fill="${T.accent}"/>`
          + `<rect x="-2.5" y="-33" width="5" height="4" fill="${T.amber}"/></g>`;
      }
    });
    if (g) city += `<g class="wk" style="animation-delay:${(0.25 + x * 0.045).toFixed(3)}s">${g}${flag}</g>`;
    flag = '';
  });

  // ---------- labels along the terraces ----------
  let labels = '';
  let lastM = -1;
  weeks.forEach((col, x) => {
    const first = col.find(Boolean);
    if (!first) return;
    const m = Number(first.date.slice(5, 7)) - 1;
    if (m !== lastM && x > 0) {
      const [lx, ly] = P(x + 0.2, -1.1, NZ + 0.25);
      labels += mono(MON[m], (lx - 6).toFixed(0), (ly + 10).toFixed(0), 11, night ? T.inkSoft : T.panelSoft, { ls: 1 });
    }
    lastM = m;
  });
  for (const [z, lb] of [[1, 'MON'], [3, 'WED'], [5, 'FRI']]) {
    const [lx, ly] = P(-0.3, base(z) - 0.2, z + 0.5);
    labels += mono(lb, (lx - 8).toFixed(0), (ly + 4).toFixed(0), 11, night ? T.inkSoft : T.panelSoft, { anchor: 'end', ls: 1 });
  }

  // ---------- title (upper right) ----------
  const tx = 966;
  let title = pix('CONTRIBUTION CITY', tx - 52, 28, 3, night ? T.ink : T.ink, 'end');
  title += mono(`last 52 weeks · one tower per day · synced ${stamp(TZ).date}`, tx - 52, 66, 12, night ? T.inkSoft : T.panelSoft, { anchor: 'end' });

  // ---------- legend dialog (lower left) ----------
  const LX = 26, LY = 262, LW = 300, LH = 172;
  let legend = tabPanel(T, LX, LY, LW, LH, 'CITY HALL');
  const fmtDay = d => (d ? `${MON[Number(d.date.slice(5, 7)) - 1]} ${Number(d.date.slice(8, 10))}` : '-');
  const cells = [
    [fmt(data.total), 'contributions, 1y'],
    [String(best), 'longest streak, days'],
    [String(cur), 'current streak, days'],
    [String(top?.count ?? 0), `busiest day · ${fmtDay(top)}`],
  ];
  cells.forEach(([v, lb], i) => {
    const cx = LX + 20 + (i % 2) * 142, cy = LY + 26 + Math.floor(i / 2) * 58;
    const o = odometer(v, cx, cy, 3, i === 0 ? T.panelAccent : T.panelInk, { delay: 0.5 + i * 0.25 });
    legend += o.svg + mono(lb, cx, cy + 38, 11, T.panelSoft);
  });
  // heat key: five tiny cubes, less → more
  const ky = LY + LH - 22;
  legend += mono('less', LX + 20, ky + 4, 11, T.panelSoft);
  T.heat.forEach((c, i) => {
    const kx = LX + 64 + i * 22;
    const col = i === 0 ? (night ? '#24304a' : c) : night ? T.heat[i] : c;
    legend += `<rect x="${kx}" y="${ky - 7}" width="14" height="14" rx="2" fill="${col}" stroke="${T.panelLine}"/>`;
  });
  legend += mono('more', LX + 64 + 5 * 22 + 2, ky + 4, 11, T.panelSoft);

  const css = `
.wk{transform-box:fill-box;transform-origin:center bottom;animation:rise .7s cubic-bezier(.3,1.5,.5,1) both}
@keyframes rise{0%{opacity:0;transform:translateY(22px) scaleY(.4)}60%{opacity:1}100%{opacity:1;transform:none}}
.drift{animation:drift 46s linear infinite}
@keyframes drift{from{transform:translateX(-140px)}to{transform:translateX(1100px)}}
.wave{transform-box:fill-box;transform-origin:left center;animation:wave 1.1s ease-in-out infinite alternate}
@keyframes wave{from{transform:scaleX(1)}to{transform:scaleX(.72)}}
.twinkle{animation:tw 3.2s steps(2,end) infinite}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}
.blink{animation:tw 1.2s steps(1,end) infinite}
.flicker{animation:fl 7s steps(1,end) infinite}
@keyframes fl{0%,86%,100%{opacity:1}88%{opacity:.35}91%{opacity:1}93%{opacity:.5}}
.legend{transform-box:fill-box;animation:pop .5s cubic-bezier(.3,1.3,.5,1) .2s both}
@keyframes pop{from{opacity:0;transform:translateY(12px)}}
${ODO_CSS}`;

  const label = `Contribution city for ${LOGIN}: ${data.total} contributions in the last year, longest streak ${best} days, current streak ${cur} days, busiest day ${top ? `${top.date} with ${top.count}` : 'none'}.`;
  return svg(W, H,
    sky + `<g clip-path="url(#frame)">${deco}${ground}${labels}${city}</g>`
    + title + `<g class="legend">${legend}</g>`,
    { css, title: label });
}

themed('city', render);
console.log('wrote assets/city-day.svg, assets/city-night.svg');

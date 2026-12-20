// Wooden voxel signposts that link to each README section, and the grass-strip divider.
//   node scripts/build-signposts.mjs
// -> assets/sign-<id>-{day,night}.svg (190x130), assets/divider-{day,night}.svg (1000x24)
import { themed, svg, shade } from './valley/theme.mjs';
import { pixelText, textWidth } from './valley/font.mjs';
import { K, hash } from './valley/world.mjs';

export const SIGNS = [
  { id: 'code', n: '01', label: 'CODE LAB' },
  { id: 'studio', n: '02', label: 'DESIGN STUDIO' },
  { id: 'arcade', n: '03', label: 'ARCADE' },
  { id: 'workshop', n: '04', label: 'WORKSHOP' },
  { id: 'tent', n: '05', label: 'TROPHY TENT' },
  { id: 'machine', n: '06', label: 'MACHINE' },
];

const SW = 190, SH = 130;

function sign(T, { n, label }, k) {
  const night = T.name === 'night';
  const wood = night ? '#6b5238' : K.wood;
  const woodD = night ? '#4a3826' : K.woodD;
  const woodL = night ? '#7d6244' : '#a5835e';
  const ink = night ? T.window : '#f6ecd2';
  const grass = night ? T.grass : ['#86c25a', '#7ab852', '#92cc64', '#80bd56'];
  const out = [];

  // Ground: a little iso grass block the post stands in.
  const gx = SW / 2, gy = 112;
  out.push(`<path fill="${grass[0]}" d="M${gx - 34} ${gy}l34 -9l34 9l-34 9z"/>`);
  out.push(`<path fill="${shade(night ? '#4a3826' : K.soil, 1)}" d="M${gx - 34} ${gy}l34 9v8l-34 -9z"/><path fill="${shade(night ? '#4a3826' : K.soil, 0.8)}" d="M${gx} ${gy + 9}l34 -9v8l-34 9z"/>`);
  out.push(`<path fill="${grass[2]}" d="M${gx - 34} ${gy}l34 9v3l-34 -9zM${gx} ${gy + 9}l34 -9v3l-34 9z"/>`);
  // tufts and a flower
  out.push(`<path class="tuft" fill="${grass[3]}" d="M${gx - 22} ${gy - 1}h2v-5h2v5h2v-3h2v3h-8zM${gx + 18} ${gy + 1}h2v-4h2v4h2v-6h2v6h-8z"/>`);
  out.push(`<path fill="${[K.coral, K.yellow, K.pink, K.white, K.orange][k % 5]}" d="M${gx + 6} ${gy + 2}h4v4h-4z"/><path fill="${K.leafD}" d="M${gx + 7} ${gy + 6}h2v3h-2z"/>`);

  // Post: a voxel column (front + side face).
  out.push(`<path fill="${woodD}" d="M${gx - 5} 52h8v${gy - 48}h-8z"/><path fill="${shade(woodD, 0.75)}" d="M${gx + 3} 52l3 -2v${gy - 48}l-3 2z"/>`);

  // Board, swaying gently from the post top.
  const tw = textWidth(label, 2);
  const bw = Math.max(tw + 22, 110), bh = 44, bx = gx - bw / 2, by = 12;
  let board = '';
  // depth: top and right faces
  board += `<path fill="${woodL}" d="M${bx} ${by}l5 -4h${bw}l-5 4z"/>`;
  board += `<path fill="${shade(wood, 0.62)}" d="M${bx + bw} ${by}l5 -4v${bh}l-5 4z"/>`;
  // front face with planks
  board += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${wood}"/>`;
  board += `<path fill="${woodD}" d="M${bx} ${by + 14}h${bw}v2h${-bw}zM${bx} ${by + 29}h${bw}v2h${-bw}z" opacity=".55"/>`;
  // nails
  board += `<path fill="${shade(woodD, 0.7)}" d="M${bx + 4} ${by + 4}h3v3h-3zM${bx + bw - 7} ${by + 4}h3v3h-3zM${bx + 4} ${by + bh - 7}h3v3h-3zM${bx + bw - 7} ${by + bh - 7}h3v3h-3z"/>`;
  // label with a hard pixel shadow
  const ty = by + 15;
  board += `<path fill="${shade(woodD, 0.6)}" d="${pixelText(label, gx + 2, ty + 2, 2, 'middle')}"/>`;
  board += `<path${night ? ' class="lit"' : ''} fill="${ink}" d="${pixelText(label, gx, ty, 2, 'middle')}"/>`;
  // section number tag hanging off the left corner
  board += `<rect x="${bx - 6}" y="${by + bh - 8}" width="26" height="16" fill="${T.accent}"/><path fill="#fff" d="${pixelText(n, bx + 7, by + bh - 4, 1, 'middle')}"/>`;
  // glint sweeping across
  board += `<clipPath id="b${k}"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}"/></clipPath><g clip-path="url(#b${k})"><path class="glint" fill="#fff" opacity="0" d="M${bx - 30} ${by + bh}l20 ${-bh}h10l-20 ${bh}z"/></g>`;
  out.push(`<g class="sway">${board}</g>`);
  if (night) out.push(`<circle class="halo" cx="${gx}" cy="${by + bh / 2}" r="${bw / 2 + 10}" fill="url(#glow)"/>`);

  const css = [
    `.sway{transform-box:view-box;transform-origin:${gx}px 54px;animation:sway 5s ease-in-out ${(-k * 0.9).toFixed(1)}s infinite}`,
    `@keyframes sway{0%,100%{transform:rotate(-1.2deg)}50%{transform:rotate(1.2deg)}}`,
    `.glint{transform-box:view-box;animation:glint 6s ease-in-out ${(1 + k * 0.7).toFixed(1)}s infinite}`,
    `@keyframes glint{0%{transform:none;opacity:0}5%{opacity:.35}22%{transform:translateX(${bw + 60}px);opacity:.35}23%,100%{opacity:0}}`,
    `.tuft{transform-box:fill-box;transform-origin:50% 100%;animation:tuft 3.4s ease-in-out infinite}@keyframes tuft{50%{transform:skewX(-8deg)}}`,
    night ? `.lit{animation:lit 3s ease-in-out infinite}@keyframes lit{50%{opacity:.8}}.halo{animation:lit 3s ease-in-out infinite}` : '',
  ].join('');
  const defs = night ? `<defs><radialGradient id="glow"><stop offset="0" stop-color="${T.window}" stop-opacity=".16"/><stop offset="1" stop-color="${T.window}" stop-opacity="0"/></radialGradient></defs>` : '';
  return svg(SW, SH, defs + out.join(''), { css, title: `${n} ${label}` });
}

SIGNS.forEach((s, k) => themed(`sign-${s.id}`, T => sign(T, s, k)));

// ---------- divider: a pixel grass strip with a low fence ----------
function divider(T) {
  const night = T.name === 'night';
  const W = 1000, H = 24, px = 3;
  const grass = night ? T.grass : ['#86c25a', '#7ab852', '#92cc64', '#80bd56'];
  const soil = night ? '#3a2c20' : '#8a6748';
  const soilD = night ? '#2c2118' : '#6d4c35';
  const g = grass.map(() => '');
  let blades = '', fence = '', flowers = '';
  for (let x = 0; x < W; x += px) {
    const k = Math.floor(hash(x, 3, 41) * 4);
    const top = 12 + Math.floor(hash(x, 4, 41) * 2) * px;
    g[k] += `M${x} ${top}h${px}v${18 - top}h${-px}z`;
    if (hash(x, 5, 41) < 0.18) blades += `M${x} ${top - px}h${px}v${px}h${-px}z`;
    if (hash(x, 6, 41) < 0.012) flowers += `<path fill="${[K.coral, K.yellow, K.pink, K.white][Math.floor(hash(x, 7, 41) * 4)]}" d="M${x} ${top - 2 * px}h${px}v${px}h${-px}z"/>`;
  }
  // fence: a post every 125px, a rail between
  for (let x = 30; x < W; x += 125) fence += `M${x} 2h5v14h-5z`;
  const rail = `M0 6h${W}v3h${-W}z`;
  const body = `<path fill="${night ? '#5a4530' : K.wood}" d="${rail}" opacity=".9"/><path fill="${night ? '#4a3826' : K.woodD}" d="${fence}"/>`
    + g.map((d, k) => `<path fill="${grass[k]}" d="${d}"/>`).join('')
    + `<path class="bl" fill="${grass[2]}" d="${blades}"/>` + flowers
    + `<rect y="18" width="${W}" height="3" fill="${soil}"/><rect y="21" width="${W}" height="3" fill="${soilD}"/>`;
  const css = `.bl{animation:bl 4s ease-in-out infinite}@keyframes bl{50%{opacity:.55}}`;
  return svg(W, H, body, { css, title: 'divider' });
}
themed('divider', divider);

for (const f of [...SIGNS.map(s => `sign-${s.id}`), 'divider']) console.log(`${f}-{day,night}.svg`);

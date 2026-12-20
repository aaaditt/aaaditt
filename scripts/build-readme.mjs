#!/usr/bin/env node
// Writes README.md from scratch, from data/*.json and whatever is on disk in assets/.
//
// The README is generated rather than hand-edited, so every image
// URL can carry a hash of the file it points at. GitHub proxies images through Camo
// and caches them hard. A URL that changes only when the bytes change gets past
// that cache without churning the README for nothing.
//
// Every visual asset exists twice (day / night). <picture> picks the one that
// matches the visitor's GitHub theme, the same way the portfolio switches between
// day and night.
//
// Env:
//   GH_LOGIN   profile owner (default: data/projects.json owner)
//   ASSET_REF  branch the raw asset URLs point at (default: main). Set to a
//              preview branch to render a full preview before touching main.
//   LIVE_URL   base URL of the live sky endpoint (optional; the section is skipped without it)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = (f, d = {}) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
const P = read('data/projects.json');
const SITE = read('data/site.json');
const STORY = read('data/story.json');
const NOW = read('data/now.json');
const MEDIA = read('media/manifest.json', read('data/media.json'));

const OWNER = process.env.GH_LOGIN || P.owner || 'aaaditt';
const REF = process.env.ASSET_REF || 'main';
const RAW = `https://raw.githubusercontent.com/${OWNER}/${OWNER}/${REF}`;
const REPO = `https://github.com/${OWNER}/${OWNER}`;
const LIVE = process.env.LIVE_URL || SITE.live_url || '';

const ver = f => (existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8) : '0');
const has = f => existsSync(f);
const url = f => `${RAW}/${f}?v=${ver(f)}`;
const q = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const sec = (k, fb) => (SITE.sections && SITE.sections[k]) || fb;

/** <picture> for a themed asset name (assets/<name>-day.svg / -night.svg). */
function pic(name, alt, { width = '100%', href, ext = 'svg' } = {}) {
  const day = `assets/${name}-day.${ext}`, night = `assets/${name}-night.${ext}`;
  if (!has(day) && !has(night)) return '';
  const d = has(day) ? day : night, n = has(night) ? night : day;
  const tag = [
    '<picture>',
    `<source media="(prefers-color-scheme: dark)" srcset="${url(n)}" />`,
    `<source media="(prefers-color-scheme: light)" srcset="${url(d)}" />`,
    `<img src="${url(d)}" width="${width}" alt="${q(alt)}" />`,
    '</picture>',
  ].join('');
  return href ? `<a href="${href}">${tag}</a>` : tag;
}

const img = (file, alt, { width = '100%', href } = {}) => {
  if (!has(file)) return '';
  const t = `<img src="${url(file)}" width="${width}" alt="${q(alt)}" />`;
  return href ? `<a href="${href}">${t}</a>` : t;
};

const divider = () => pic('divider', '') ? `\n<div align="center">${pic('divider', '')}</div>\n` : '\n';

const heading = (num, key, fbTitle, fbSub, anchor) => {
  const s = sec(key, { title: fbTitle, sub: fbSub });
  return [
    `<a id="${anchor}"></a>`,
    `### \`${num}\` &nbsp;${(s.title || fbTitle).toUpperCase()}`,
    '',
    s.sub ? `<sub><i>${s.sub}</i></sub>` : '',
    '',
  ].join('\n');
};

// ---------------------------------------------------------------- sections

function hero() {
  const chips = (P.contact || []).map(c => {
    const f = `assets/chip-${c.label.toLowerCase()}`;
    const themedChip = pic(`chip-${c.label.toLowerCase()}`, c.label.toLowerCase(), { width: '', href: c.url })
      .replace('width=""', 'height="34"');
    return themedChip || (has(`${f}.svg`) ? `<a href="${c.url}"><img src="${url(`${f}.svg`)}" height="34" alt="${q(c.label.toLowerCase())}" /></a>` : '');
  }).filter(Boolean).join('\n');
  const signs = [['code', 'code-lab'], ['studio', 'design-studio'], ['arcade', 'the-arcade'], ['workshop', 'the-workshop'], ['tent', 'trophy-tent'], ['machine', 'the-machine']]
    .map(([id, a]) => pic(`sign-${id}`, `${id} — jump to section`, { width: '16%', href: `#${a}` }))
    .filter(Boolean).join('');
  return [
    '<div align="center">',
    '',
    pic('valley-hero', `${SITE.name || 'AADIT'}: a voxel valley rises out of a lake, block by block. ${SITE.kicker || ''}`) ||
      img('assets/hero.svg', 'Aadit'),
    '',
    chips,
    '',
    signs,
    '',
    '</div>',
  ].join('\n');
}

function about() {
  const paras = STORY.about || [];
  if (!paras.length) return '';
  return ['', ...paras.flatMap(p => [p, ''])].join('\n');
}

function liveSky() {
  if (!LIVE) return '';
  const base = LIVE.replace(/\/$/, '');
  return [
    '<div align="center">',
    `<a href="https://aaditchandra.com"><picture>`
      + `<source media="(prefers-color-scheme: dark)" srcset="${base}/api/sky?theme=night" />`
      + `<source media="(prefers-color-scheme: light)" srcset="${base}/api/sky?theme=day" />`
      + `<img src="${base}/api/sky?theme=day" width="100%" alt="The sky over Dubai right now, the local time, and what I'm building" />`
      + `</picture></a>`,
    `<sub><i>${SITE.live_caption || 'this strip is drawn live — the sky is the real sky over dubai, right now.'}</i></sub>`,
    '</div>',
  ].join('\n');
}

function caseFile(f, i) {
  const m = (MEDIA[f.slug] || (MEDIA.items && MEDIA.items[f.slug]) || {});
  const link = f.live || (f.repo ? `https://github.com/${OWNER}/${f.repo}` : undefined);
  const out = [];
  out.push(`<a id="${f.slug}"></a>`);
  out.push('<div align="center">');
  out.push(pic(`case-${f.slug}`, `${f.name}: ${f.pitch || ''}`, { href: link }));
  const loop = `assets/loops/${f.slug}.webp`;
  if (has(loop)) out.push(img(loop, f.alt || `${f.name} in motion`, { href: link, width: '82%' }));
  out.push('</div>');
  out.push('');

  const links = [
    f.live && `<a href="${f.live}"><b>▶ live</b></a>`,
    f.watch && `<a href="${f.watch}"><b>full film</b></a>`,
    f.repo && `<a href="https://github.com/${OWNER}/${f.repo}"><b>source</b></a>`,
  ].filter(Boolean).join(' &nbsp;·&nbsp; ');

  const s = f.story || {};
  const body = [];
  const video = f.video || m.video;
  if (video) body.push('', video, '');
  if (s.problem) body.push(`**The problem.** ${s.problem}`, '');
  if (s.approach) body.push(`**What I built.** ${s.approach}`, '');
  if (s.failed) body.push(`**What failed first.** ${s.failed}`, '');
  if (s.result) body.push(`**What came of it.** ${s.result}`, '');
  if (f.role) body.push(`<sub><b>my part:</b> ${f.role}</sub>`, '');
  if (f.stack?.length) body.push(`<sub>${f.stack.map(x => `\`${x}\``).join(' ')}</sub>`, '');

  if (body.length) {
    out.push('<details>');
    out.push(`<summary><b>${video ? '▶ watch the demo' : 'open the case file'}</b> &nbsp;<sub>${f.name.toLowerCase()} · ${video ? 'video, story, what broke' : 'story, what broke, what came of it'}</sub></summary>`, '');
    out.push(...body);
    if (links) out.push(`<p align="right"><sub>${links}</sub></p>`);
    out.push('</details>');
  } else if (links) {
    out.push(`<p align="right"><sub>${links}</sub></p>`);
  }
  // the ghost fleet case file carries a real, pannable map
  if (f.slug === 'ghost-fleet' && has('data/ghost-fleet.geojson')) {
    out.push('', '<details>', '<summary><b>🗺 pan the map</b> &nbsp;<sub>tanker positions, interactive</sub></summary>', '',
      '```geojson', readFileSync('data/ghost-fleet.geojson', 'utf8').trim(), '```', '', '</details>');
  }
  out.push('');
  return out.join('\n');
}

function codeLab() {
  const list = P.flagships || [];
  if (!list.length) return '';
  return [heading('01', 'code', 'Code Lab', 'things that did not exist until they annoyed me enough. each one has a number attached.', 'code-lab'),
    ...list.map(caseFile)].join('\n');
}

function studio() {
  const items = P.studio || [];
  const shelf = pic('studio', `Design Studio: ${items.map(s => s.name).join(', ')}`, { href: 'https://aaditchandra.com' });
  const links = items.map(s => `<a href="${s.link}">${s.name}</a>`).join(' &nbsp;·&nbsp; ');
  const body = `<div align="center">${shelf}\n\n<sub>${links}</sub>\n</div>`;
  return [heading('02', 'studio', 'Design Studio', 'the side of me that cares how it feels.', 'design-studio'), body, ''].join('\n');
}

function arcade() {
  const types = ['grass', 'water', 'stone', 'wood', 'lantern', 'flower'];
  const btns = types.map(t => {
    const issue = `${REPO}/issues/new?title=${encodeURIComponent(`valley|place|${t}`)}&body=${encodeURIComponent('Just press "Create" — your block lands in the valley in about a minute, and your name goes on the board.')}`;
    return pic(`block-${t}`, `place a ${t} block`, { width: '15%', href: issue });
  }).filter(Boolean).join('');
  const a = STORY.arcade || {};
  const parts = [heading('03', 'arcade', 'The Arcade', 'the only part of this page you get to build.', 'the-arcade')];
  if (btns) {
    parts.push(`**Grow the valley.** ${a.intro || 'Pick a block. GitHub opens an issue for you, you press create, and a robot I wrote places it on the shared island below and puts your name on the board.'}`, '');
    parts.push('<div align="center">', '', btns, '', pic('plot', 'The island everyone has built so far'), '', '</div>', '');
    if (a.rules) parts.push(...[].concat(a.rules).map(r => `<sub>· ${r}</sub><br/>`), '');
  }
  if (has('assets/island.stl')) {
    parts.push('<details>', '<summary><b>⟳ spin the valley</b> &nbsp;<sub>the portfolio\'s island as a real 3D model. drag it.</sub></summary>', '',
      '```stl', readFileSync('assets/island.stl', 'latin1').startsWith('solid') ? readFileSync('assets/island.stl', 'utf8').trim() : '', '```', '', '</details>', '');
  }
  return parts.join('\n');
}

function workshop() {
  const parts = [heading('04', 'workshop', 'The Workshop', 'proof of work — rebuilt twice a day by a robot i wrote.', 'the-workshop'), '<div align="center">', ''];
  // screen readers cannot see inside an SVG shown as <img>, so lift each card's own <title> into its alt
  const titled = (n, fb) => { const f = `assets/${n}-day.svg`; const m = has(f) && /<title>([^<]+)<\/title>/.exec(readFileSync(f, 'utf8')); return m ? m[1] : fb; };
  for (const [n, alt] of [['city', 'A year of contributions as an isometric voxel town; every tower is a day'],
    ['stats', 'GitHub statistics'], ['pulse', 'Commit rhythm and what I am doing now'], ['seasons', 'The year as twelve seasons']]) {
    const p = pic(n, titled(n, alt));
    if (p) parts.push(p, '');
  }
  parts.push('<picture>',
    `<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/${OWNER}/${OWNER}/output/snake.svg" />`,
    `<source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/${OWNER}/${OWNER}/output/snake-light.svg" />`,
    `<img alt="A snake eating the year's contributions" src="https://raw.githubusercontent.com/${OWNER}/${OWNER}/output/snake-light.svg" width="100%" />`,
    '</picture>', '', '</div>', '');
  return parts.join('\n');
}

function tent() {
  const p = pic('tent', 'Certificates and the trail so far');
  if (!p) return '';
  const creds = (STORY.tent?.credentials || []).filter(c => c.url);
  const list = creds.length
    ? `\n<details>\n<summary><sub>verify the certificates</sub></summary>\n\n${creds.map(c => `- [${c.name}](${c.url}) <sub>· ${c.issuer}${c.year ? ` · ${c.year}` : ''}</sub>`).join('\n')}\n\n</details>\n`
    : '';
  return [heading('05', 'tent', 'Trophy Tent', 'paper, plaques, and the trail that got me here.', 'trophy-tent'), `<div align="center">${p}</div>`, list].join('\n');
}

function machine() {
  const intro = STORY.machine?.intro || 'Nothing on this page is a badge service. Every image is drawn by a script in this repo, from my own data, on a schedule, and committed back here by a robot.';
  return [
    heading('06', 'machine', 'The Machine', 'director\'s commentary — how this page builds itself.', 'the-machine'),
    '<details>',
    '<summary><sub><b>open the machine room</b></sub></summary>',
    '',
    `<sub>${intro}</sub>`,
    '',
    '```mermaid',
    "%%{init: {'theme':'base','themeVariables':{'primaryColor':'#fffcf4','primaryTextColor':'#17202b','primaryBorderColor':'#27374d','lineColor':'#c8553d','secondaryColor':'#eef0dc','tertiaryColor':'#eef0dc','fontFamily':'monospace'}}}%%",
    'flowchart LR',
    '  A[data/*.json<br/>what I say] --> C',
    '  B[GitHub API<br/>what I did] --> C',
    '  T[portfolio terrain<br/>ported voxel world] --> C',
    '  C[scripts/*.mjs<br/>zero-dependency builders] --> D[assets/*-day.svg<br/>assets/*-night.svg]',
    '  D --> E[README<br/>hash-stamped]',
    '  V[you, via an issue] --> G[valley.yml] --> H[data/plot.json] --> C',
    '  S[the sun over Dubai] --> L[live/api/sky<br/>Vercel function] --> E',
    '```',
    '',
    '- **`scripts/valley/theme.mjs`** — the whole look in one file, lifted from the portfolio\'s own tokens. Every builder renders twice through `themed()`: a day sheet for GitHub light, a night sheet for dark.',
    '- **`scripts/valley/world.mjs`** — the portfolio\'s terrain generator, ported. The island in the hero, the 3D model and the arcade all grow from the same heightmap.',
    '- **`scripts/build-city.mjs`** — a year of contributions as a voxel town; every tower is a day.',
    '- **`.github/workflows/valley.yml`** — the arcade. Your issue title is checked against one strict pattern and nothing else in it is ever read.',
    '- **`live/`** — a Vercel function that works out where the sun is over Dubai and paints that sky.',
    '- **`scripts/build-readme.mjs`** — writes this file and stamps every image URL with a hash of its bytes, so GitHub\'s image cache can never show you last week.',
    '',
    '</details>',
    '',
  ].join('\n');
}

function footer() {
  return [
    '<div align="center">',
    '',
    pic('divider', ''),
    '',
    `<sub>${SITE.footer || 'build things that feel as good as they work'} &nbsp;·&nbsp; ${SITE.location || 'dubai'} 🇦🇪 &nbsp;·&nbsp; <a href="https://aaditchandra.com">walk the full valley →</a></sub>`,
    '',
    '</div>',
    '',
  ].join('\n');
}

const md = [
  '<!-- generated by scripts/build-readme.mjs — edit data/*.json, not this file -->',
  hero(),
  about(),
  liveSky(),
  divider(),
  codeLab(),
  divider(),
  studio(),
  divider(),
  arcade(),
  divider(),
  workshop(),
  divider(),
  tent(),
  divider(),
  machine(),
  footer(),
].filter(Boolean).join('\n');

writeFileSync('README.md', md.replace(/\n{3,}/g, '\n\n'));
const n = (P.flagships || []).length;
console.log(`README written — ${n} case files, asset ref "${REF}"${LIVE ? ', live sky on' : ''}`);

#!/usr/bin/env node
// The gate before anything ships. Fails the build when:
//  - an asset is over budget (GitHub's image proxy refuses big files; big pages crawl)
//  - an SVG is not well-formed, or uses things GitHub's <img> sandbox will not run
//  - an animated SVG forgets the reduced-motion escape hatch
//  - the README is too big to render
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const KB = 1024, MB = KB * KB;
const BUDGET = { svg: 400 * KB, hero: 600 * KB, webp: 3 * MB, gif: 3 * MB, jpg: 300 * KB, png: 1 * MB, stl: 5 * MB };
const errors = [], rows = [];

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

// A tiny well-formedness check: balanced tags, no stray '<' — enough to catch broken builders.
function wellFormed(src) {
  const stack = [];
  const body = src.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, '<style/>');
  const re = /<\/?([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let m, last = 0;
  while ((m = re.exec(body))) {
    const between = body.slice(last, m.index);
    if (between.includes('<')) return `stray "<" near: ${between.slice(between.indexOf('<'), between.indexOf('<') + 40)}`;
    last = re.lastIndex;
    const [tag, name, , self] = m;
    if (tag.startsWith('</')) {
      if (stack.pop() !== name) return `mismatched </${name}>`;
    } else if (!self && !tag.startsWith('<?')) stack.push(name);
  }
  if (body.slice(last).includes('<')) return 'stray "<" at end';
  return stack.length ? `unclosed <${stack.at(-1)}>` : null;
}

for (const f of walk('assets')) {
  const ext = f.split('.').pop().toLowerCase();
  const size = statSync(f).size;
  const cap = /valley-hero/.test(f) ? BUDGET.hero : BUDGET[ext];
  rows.push([f, size]);
  if (cap && size > cap) errors.push(`${f}: ${(size / KB).toFixed(0)} KB > budget ${(cap / KB).toFixed(0)} KB`);
  if (ext === 'svg') {
    const src = readFileSync(f, 'utf8');
    const bad = wellFormed(src);
    if (bad) errors.push(`${f}: not well-formed — ${bad}`);
    if (/<script/i.test(src)) errors.push(`${f}: has <script> (GitHub will not run it)`);
    if (/(?:href|src)\s*=\s*"https?:/i.test(src) || /@import|url\(\s*['"]?https?:/i.test(src))
      errors.push(`${f}: references an external resource (blocked inside <img>)`);
    if (/@keyframes|<animate/i.test(src) && !/prefers-reduced-motion/.test(src))
      errors.push(`${f}: animates but has no prefers-reduced-motion override`);
  }
}

if (existsSync('README.md')) {
  const size = statSync('README.md').size;
  rows.push(['README.md', size]);
  if (size > 400 * KB) errors.push(`README.md is ${(size / KB).toFixed(0)} KB — keep it under 400 KB so GitHub renders it`);
}

const total = rows.reduce((s, [, n]) => s + n, 0);
console.log(`checked ${rows.length} files, ${(total / MB).toFixed(1)} MB total`);
if (process.argv.includes('--list'))
  for (const [f, n] of rows.sort((a, b) => b[1] - a[1])) console.log(`${(n / KB).toFixed(0).padStart(7)} KB  ${f}`);
if (errors.length) {
  console.error(`\n${errors.length} problem${errors.length > 1 ? 's' : ''}:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('all assets within budget and well-formed');

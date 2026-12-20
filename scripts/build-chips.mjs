#!/usr/bin/env node
// Contact chips: little pixel-game buttons, one per link in data/projects.json `contact`.
// Each is its own image so each can be its own link.
import { readFileSync } from 'node:fs';
import { themed, svg, pixelPath } from './valley/theme.mjs';
import { pixelText, textWidth } from './valley/font.mjs';

const { contact = [] } = JSON.parse(readFileSync('data/projects.json', 'utf8'));

// 9x9 icons in the portfolio's coarse pixel style (src/ui/pixelArt.tsx ICON_ROWS)
const ICON = {
  portfolio: ['....#....', '...###...', '..##.##..', '.##...##.', '##.....##', '.#.....#.', '.#.##..#.', '.#.##..#.', '.#######.'],
  linkedin: ['#########', '#.......#', '#.#.###.#', '#.......#', '#.#.#.#.#', '#.#.##..#', '#.#.#.#.#', '#.......#', '#########'],
  email: ['.........', '#########', '##.....##', '#.#...#.#', '#..#.#..#', '#...#...#', '#.......#', '#########', '.........'],
  orcid: ['...###...', '.##...##.', '#..#....#', '#.....#.#', '#..#.#..#', '#..#..#.#', '#..#....#', '.##...##.', '...###...'],
  github: ['..#####..', '.#######.', '##.###.##', '#########', '#########', '#########', '.#######.', '..##.##..', '..##.##..'],
};

const PX = 2, H = 40;
for (const c of contact) {
  const key = c.label.toLowerCase();
  const label = c.label.toUpperCase();
  const tw = textWidth(label, PX);
  const W = 16 + 18 + 10 + tw + 18;
  themed(`chip-${key}`, T => svg(W + 4, H + 4, `
  <g class="chip">
    <rect x="4" y="4" width="${W}" height="${H}" rx="5" fill="${T.shadow}"/>
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="5" fill="${T.panel}" stroke="${T.edge}" stroke-width="2"/>
    <path d="${pixelPath(ICON[key] || ICON.portfolio, PX, 16, (H - 18) / 2)}" fill="${T.accent}"/>
    <path d="${pixelText(label, 16 + 18 + 10, (H - 14) / 2, PX)}" fill="${T.panelInk}"/>
    <clipPath id="cl"><rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="4"/></clipPath>
    <g clip-path="url(#cl)"><rect class="glint" x="-30" y="2" width="14" height="${H - 4}" fill="${T.name === 'day' ? '#ffffff' : '#ffc56b'}" opacity="0"/></g>
  </g>`, {
    title: c.label,
    css: `.glint{animation:glint 7s ${(contact.indexOf(c) * 0.6).toFixed(1)}s infinite}
      @keyframes glint{0%,80%{transform:translateX(0);opacity:0}84%{opacity:.35}96%{transform:translateX(${W + 40}px);opacity:0}100%{opacity:0}}`,
  }));
}
console.log(`chips: ${contact.map(c => c.label.toLowerCase()).join(', ')}`);

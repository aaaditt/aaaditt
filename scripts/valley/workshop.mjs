// Furniture shared by the workshop cards (city, seasons, stats, pulse):
// a tabbed dialog panel, pixel text, and an odometer that rolls pixel digits into place.
import { DIALOG, esc, MONO } from './theme.mjs';
import { glyph, pixelText, textWidth } from './font.mjs';

/** Pixel words as one <path>. */
export const pix = (str, x, y, px, fill, align = 'start', extra = '') =>
  `<path d="${pixelText(str, x, y, px, align)}" fill="${fill}"${extra}/>`;

/** Mono text. */
export const mono = (str, x, y, size, fill, { anchor = 'start', ls = 0, weight = 0, extra = '' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" style="${MONO.replace(/"/g, "'")}"`
  + `${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}${ls ? ` letter-spacing="${ls}"` : ''}${weight ? ` font-weight="${weight}"` : ''}${extra}>${esc(str)}</text>`;

/**
 * The portfolio's dialog box with its name tab over the top edge (Dialogue.module.css .name):
 * accent tab, panel-coloured capitals, hard edge.
 */
export function tabPanel(T, x, y, w, h, label, { px = 2, off = 5, r = 6 } = {}) {
  const tw = textWidth(label, px) + 16, th = 7 * px + 10;
  return DIALOG(T, x, y, w, h, { r, off })
    + `<rect x="${x + 14}" y="${y - th / 2}" width="${tw}" height="${th}" rx="3" fill="${T.panelAccent}" stroke="${T.edge}" stroke-width="2"/>`
    + pix(label, x + 22, y - th / 2 + 5, px, T.panel);
}

/** <defs> entries for odometer digits at a given pixel size (one shared copy per size). */
export function digitDefs(px) {
  let s = '';
  for (let d = 0; d <= 9; d++) s += `<path id="dg${px}-${d}" d="${pixelText(String(d), d === 1 ? px : 0, 0, px)}"/>`;   // '1' centred in a 5-wide cell
  return s;
}

let odoN = 0;
/**
 * An odometer: each digit is a strip 0-9 0-9 behind a window; it rolls once round and
 * lands on its digit. Base state (and reduced motion) is the landed number.
 * Needs digitDefs(px) in <defs> and ODO_CSS in <style>. Returns { svg, width }.
 */
export function odometer(value, x, y, px, fill, { delay = 0, dur = 1.6, align = 'start' } = {}) {
  const str = String(value);
  const LH = 9 * px;                        // 7 rows + 2 gap
  const cw = ch => (/\d/.test(ch) ? 5 : glyph(ch)[0].length) * px;   // every digit gets a 5-wide cell
  const width = [...str].reduce((w, ch) => w + cw(ch) + px, 0) - px;
  let cx = align === 'end' ? x - width : align === 'middle' ? x - width / 2 : x;
  const id = `odo${odoN++}`;
  let body = '', i = 0;
  for (const ch of str) {
    const gw = cw(ch);
    if (/\d/.test(ch)) {
      const d = Number(ch);
      let strip = '';
      for (let k = 0; k < 20; k++) strip += `<use href="#dg${px}-${k % 10}" y="${k * LH}"/>`;
      body += `<g transform="translate(${cx.toFixed(1)} ${y})"><g class="roll" style="transform:translateY(${-(10 + d) * LH}px);animation-delay:${(delay + i * 0.07).toFixed(2)}s;animation-duration:${(dur + i * 0.12).toFixed(2)}s">${strip}</g></g>`;
      i++;
    } else {
      body += `<path d="${pixelText(ch, cx, y, px)}"/>`;
    }
    cx += gw + px;
  }
  const x0 = align === 'end' ? x - width : align === 'middle' ? x - width / 2 : x;
  return {
    width,
    svg: `<clipPath id="${id}"><rect x="${x0 - 1}" y="${y - 1}" width="${width + 2}" height="${7 * px + 2}"/></clipPath>`
      + `<g clip-path="url(#${id})" fill="${fill}">${body}</g>`,
  };
}

export const ODO_CSS = `.roll{animation:roll 1.6s cubic-bezier(.2,.75,.25,1) .3s both}@keyframes roll{from{transform:translateY(0)}}`;

/** Thousands separators. */
export const fmt = n => Number(n).toLocaleString('en-US');

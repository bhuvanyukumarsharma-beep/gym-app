// Contrast check for the colour tokens in src/index.css, in both themes (WCAG 2.1: 4.5:1 for normal text, 3:1 for large text and icons).
// Run: node scripts/check-contrast.mjs        Exit code 1 when a pair fails.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
function tokens(selector) {
  const start = css.indexOf(selector);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)].map((m) => [m[1], m[2]]));
}
const light = tokens(':root {');
const dark = { ...light, ...tokens(":root[data-theme='dark']") };

const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const h = hex.replace('#', ''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground token, background token, minimum ratio, where it is used]
const NORMAL = 4.5;
const LARGE = 3;
const PAIRS = [
  ['ink', 'bg', NORMAL, 'body text on the page'], ['ink', 'surface', NORMAL, 'text on cards'], ['ink', 'raised', NORMAL, 'text on raised tiles'],
  ['muted', 'bg', NORMAL, 'secondary text on the page'], ['muted', 'surface', NORMAL, 'secondary text on cards'], ['muted', 'raised', NORMAL, 'secondary text on raised tiles'],
  ['on-btn', 'btn', NORMAL, 'primary buttons'],
  ['on-push', 'push', NORMAL, 'text on the Push colour'], ['on-pull', 'pull', NORMAL, 'text on the Pull colour'],
  ['on-legs', 'legs', NORMAL, 'text on the Legs colour'], ['on-core', 'core', NORMAL, 'text on the Other colour'],
  ['on-full', 'full', NORMAL, 'text on the calisthenics Full colour'], ['on-skill', 'skill', NORMAL, 'text on the calisthenics Skills colour'],
  ['full', 'bg', LARGE, 'Full colour as a mark on the page'], ['skill', 'bg', LARGE, 'Skills colour as a mark on the page'],
  ['on-pain', 'pain', NORMAL, 'text on a pain mark'],
  ['ok', 'surface', NORMAL, 'green text on cards (on track, improving)'], ['ok', 'bg', NORMAL, 'green text on the page'],
  ['danger', 'surface', NORMAL, 'red text on cards (errors, dropping)'], ['danger', 'bg', NORMAL, 'red text on the page'],
  ['amber', 'bg', NORMAL, 'amber hints under the day discs'], ['amber', 'surface', NORMAL, 'amber dots and text on cards'],
  ['on-ok', 'ok', NORMAL, 'text on the green record badge'],
  ['push', 'bg', LARGE, 'Push colour as a mark on the page'], ['pull', 'bg', LARGE, 'Pull colour as a mark on the page'],
  // The Legs yellow is a swatch next to a label (never the only signal), so it is not held to 3:1 against the pale page.
  ['core', 'bg', LARGE, 'Other colour as a mark on the page'],
  ['eq-line', 'raised', LARGE, 'equipment and figure outlines'],
  ['line', 'bg', 1.2, 'hairline borders (decorative)'],
];

let bad = 0;
for (const [name, set] of [['light', light], ['dark', dark]]) {
  console.log(`\n${name}`);
  for (const [fg, bg, min, use] of PAIRS) {
    if (!set[fg] || !set[bg]) { console.log(`  MISSING ${fg} / ${bg}`); bad++; continue; }
    const r = ratio(set[fg], set[bg]);
    const ok = r >= min;
    if (!ok) bad++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${r.toFixed(2)}:1 (min ${min}) ${fg} on ${bg}: ${use}`);
  }
}
console.log(bad ? `\n${bad} pair(s) below their minimum` : '\nall pairs meet their minimum');
process.exit(bad ? 1 : 0);

import React from 'react';
void React;
// Dev tool: renders every equipment drawing on one page so you can eyeball the whole set.
// Run: npx tsx scripts/contact-sheet.tsx && open /tmp/contact.html
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, readFileSync } from 'node:fs';
import { EquipmentGraphic } from '../src/components/equipment/EquipmentGraphic';
import { APPARATUS_IDS, getApparatus } from '../src/data/apparatus';

const theme = process.argv[2] === 'dark' ? 'dark' : 'light';
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  .split('\n').filter((l) => !l.startsWith('@import')).join('\n');
const days = ['push', 'pull', 'legs'] as const;
const cells = APPARATUS_IDS.map((id, i) =>
  `<div class="cell" data-day="${days[i % 3]}"><div class="g">${renderToStaticMarkup(<EquipmentGraphic id={id} day={days[i % 3]} />)}</div><div class="n">${getApparatus(id).name}</div></div>`).join('');
const html = `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>
${css.replace(/@theme inline \{[^}]*\}/s, '')}
body{padding:16px;font:12px system-ui}
.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;width:1280px}
.cell{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:8px}
.g{width:100%}.g svg{width:100%;height:auto}
.n{text-align:center;color:var(--ink);margin-top:4px;min-height:30px}
</style></head><body><div class="grid">${cells}</div></body></html>`;
writeFileSync(`/tmp/contact-${theme}.html`, html);
console.log('wrote', `/tmp/contact-${theme}.html`, APPARATUS_IDS.length);

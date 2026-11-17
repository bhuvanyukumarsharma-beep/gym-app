import React from 'react';
void React;
// Dev tool: renders every drawing on one page so you can eyeball the whole set.
//   npx tsx scripts/contact-sheet.tsx [light|dark] [equipment|movement]
// Writes <tmp>/contact-<mode>-<theme>.html and prints the path. Screenshot it with: node scripts/shot.mjs file:///<path> out.png
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EquipmentGraphic } from '../src/components/equipment/EquipmentGraphic';
import { MovementPictogram } from '../src/components/movement/pictograms';
import { PATTERNS } from '../src/components/movement/patterns';
import { APPARATUS_IDS, getApparatus } from '../src/data/apparatus';
import { SEED } from '../src/data/seed';

const theme = process.argv[2] === 'dark' ? 'dark' : 'light';
const mode = process.argv[3] === 'movement' ? 'movement' : 'equipment';
const cols = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : 6;
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  .split('\n').filter((l) => !l.startsWith('@import')).join('\n');
const days = ['push', 'pull', 'legs'] as const;

let cells: string;
if (mode === 'movement') {
  // One real exercise per pattern, so the tinted muscles and the day colour are what you will see in the app.
  const only = process.env.ONLY?.split(',').filter(Boolean);
  cells = Object.keys(PATTERNS)
    .filter((k) => !only || only.includes(k))
    .map((pattern) => {
      const ex = SEED.exercises.find((e) => e.pattern === pattern);
      const day = (ex?.day ?? 'core') as 'push' | 'pull' | 'legs' | 'core';
      const svg = renderToStaticMarkup(<MovementPictogram pattern={pattern} primary={ex?.primary ?? []} day={day} />);
      return `<div class="cell" data-day="${day}"><div class="g">${svg}</div><div class="n"><b>${pattern}</b><br>${ex?.name ?? '(generic)'}</div></div>`;
    })
    .join('');
} else {
  cells = APPARATUS_IDS.map((id, i) =>
    `<div class="cell" data-day="${days[i % 3]}"><div class="g">${renderToStaticMarkup(<EquipmentGraphic id={id} day={days[i % 3]} />)}</div><div class="n">${getApparatus(id).name}</div></div>`).join('');
}
const html = `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>
${css.replace(/@theme inline \{[^}]*\}/s, '')}
body{padding:16px;font:12px system-ui}
.grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:10px;width:1280px}
.cell{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:8px}
.g{width:100%}.g svg{width:100%;height:auto}
.n{text-align:center;color:var(--ink);margin-top:4px;min-height:30px}
</style></head><body><div class="grid">${cells}</div></body></html>`;
const out = join(tmpdir(), `contact-${mode}-${theme}.html`);
writeFileSync(out, html);
console.log('wrote', out, mode === 'movement' ? Object.keys(PATTERNS).length : APPARATUS_IDS.length);

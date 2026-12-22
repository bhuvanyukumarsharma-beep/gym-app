import React from 'react';
void React;
// Dev tool: renders every drawing on one page so you can eyeball the whole set.
//   npx tsx scripts/contact-sheet.tsx [light|dark] [equipment|movement|cali]
// cali: the calisthenics equipment, the 12 calisthenics patterns, the 32 skill poses and the exercises' own drawings (C8).
// Writes <tmp>/contact-<mode>-<theme>.html and prints the path. Screenshot it with: node scripts/shot.mjs file:///<path> out.png
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EquipmentGraphic } from '../src/components/equipment/EquipmentGraphic';
import { MovementPictogram } from '../src/components/movement/pictograms';
import { PATTERNS } from '../src/components/movement/patterns';
import { CALI_PATTERN_IDS } from '../src/components/movement/caliPatterns';
import { CALI_POSES } from '../src/components/movement/caliPoses';
import { EXERCISE_DRAWINGS } from '../src/components/movement/exerciseDrawings';
import { APPARATUS_IDS, CALI_APPARATUS_IDS, getApparatus } from '../src/data/apparatus';
import { CALI_SEED } from '../src/data/caliSeed';
import { SEED } from '../src/data/seed';

const theme = process.argv[2] === 'dark' ? 'dark' : 'light';
const mode = process.argv[3] === 'movement' || process.argv[3] === 'cali' ? process.argv[3] : 'equipment';
const cols = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : 6;
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  .split('\n').filter((l) => !l.startsWith('@import')).join('\n');
const days = ['push', 'pull', 'legs'] as const;

const only = process.env.ONLY?.split(',').filter(Boolean);
let cells: string;
if (mode === 'cali') {
  // Every calisthenics drawing, each shown on a real exercise that uses it (its muscles and day colour).
  const all = [...SEED.exercises, ...CALI_SEED.exercises];
  const cell = (title: string, sub: string, day: string, svg: string) =>
    `<div class="cell" data-day="${day}"><div class="g">${svg}</div><div class="n"><b>${title}</b><br>${sub}</div></div>`;
  const head = (t: string) => `<h2 style="grid-column:1/-1;margin:12px 0 0;color:var(--ink)">${t}</h2>`;
  const kit = CALI_APPARATUS_IDS.map((id, i) => cell(id, getApparatus(id).name, days[i % 3], renderToStaticMarkup(<EquipmentGraphic id={id} day={days[i % 3]} />)));
  const pictogram = (ex: (typeof all)[number] | undefined, props: { pattern: string; iconKey?: string; exerciseId?: string }) =>
    renderToStaticMarkup(<MovementPictogram {...props} primary={ex?.primary ?? []} day={(ex?.day ?? 'core') as 'push'} />);
  const patterns = CALI_PATTERN_IDS.map((p) => {
    const ex = all.find((e) => e.pattern === p);
    return cell(p, ex?.name ?? '', ex?.day ?? 'core', pictogram(ex, { pattern: p }));
  });
  const poses = CALI_POSES.map((pose) => {
    const ex = all.find((e) => e.iconKey === `cali.${pose}`);
    return cell(pose, ex?.name ?? '(no exercise)', ex?.day ?? 'core', pictogram(ex, { pattern: ex?.pattern ?? 'other', iconKey: `cali.${pose}` }));
  });
  const own = Object.entries(EXERCISE_DRAWINGS).map(([key, d]) => {
    const ex = all.find((e) => e.id === d.exercises[0]);
    return cell(key, d.exercises.map((id) => all.find((e) => e.id === id)?.name ?? id).join(', '), ex?.day ?? 'core', pictogram(ex, { pattern: ex?.pattern ?? 'other', exerciseId: ex?.id }));
  });
  const pick = (xs: string[], ids: string[]) => (only ? xs.filter((_, i) => only.includes(ids[i])) : xs);
  cells = [
    head('Equipment'), ...pick(kit, [...CALI_APPARATUS_IDS]),
    head('Patterns'), ...pick(patterns, [...CALI_PATTERN_IDS]),
    head('Skill poses'), ...pick(poses, [...CALI_POSES]),
    head('Exercises with their own drawing'), ...pick(own, Object.keys(EXERCISE_DRAWINGS)),
  ].join('');
} else if (mode === 'movement') {
  // One real exercise per pattern, so the tinted muscles and the day colour are what you will see in the app.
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
console.log('wrote', out);

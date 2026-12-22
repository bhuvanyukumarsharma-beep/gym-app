// Speed check with about 750 gym and 250 calisthenics workouts (C6, C10): every Progress tab, an exercise page, the weekly report, the
// recap, and (C10) calisthenics Home, the picker, a ladder page, the skill tree and the plan screen, in the production build. Needs: npm run build && npm run preview -- --port 4173
// Run: node scripts/perf-cali.mjs [previewUrl]       Exit code 2 when a screen is over its target.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const prod = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const file = join(tmpdir(), 'gym-mixed-big.json');
execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/sample-backup.ts', file, '214', '82'], { stdio: 'inherit' });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark' })).newPage();
const problems = [];
p.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
p.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
await p.goto(prod + '/settings');
await p.locator('input[type=file][accept*="json"]').setInputFiles(file);
await p.getByRole('button', { name: 'Replace', exact: true }).click();
await p.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 120_000 });

// Let the app finish starting first (it runs the suggestion rules for about 4 s with this much history), as when you tap through it.
const SETTLE = 5000;
let over = false;
async function timed(name, target, go, ready) {
  const t = Date.now();
  await go();
  await p.locator(ready).first().waitFor({ timeout: 20_000 });
  const ms = Date.now() - t;
  if (ms > target) over = true;
  console.log(`${ms > target ? 'SLOW' : 'ok  '} ${name}: ${ms} ms (target ${target})`);
}
const settle = async () => { await p.goto(prod + '/progress/exercises'); await p.locator('li a[href^="/progress/exercise/"]').first().waitFor(); await p.waitForTimeout(SETTLE); };
const go = (path) => () => p.evaluate((x) => { window.history.pushState({}, '', x); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
await settle();
for (const [tab, ready] of [
  ['Ladders', '[data-testid="ladder-card"]'], ['Tests', '[data-testid="tests-tab"]'], ['Muscles', '.bm .shape'], ['Balance', '.recharts-wrapper'], ['Body weight', '.recharts-wrapper'],
  ['Records', '[data-testid="pr-card"]'], ['Photos', '[data-testid="photos-empty"]'], ['Recaps', '[data-testid="recap-list"]'], ['Feed', 'text=/^Week of /'], ['Exercises', 'li a[href^="/progress/exercise/"]'],
]) await timed(`Progress → ${tab}`, 500, () => p.getByRole('tab', { name: tab, exact: true }).click(), ready);
for (const [name, path, ready] of [
  ['Exercise page (calisthenics)', '/progress/exercise/pull_up', '[data-testid="detail-bests"] .recharts-wrapper'], ['Weekly report', '/report', '[data-testid="report-ladders"]'],
  ['Monthly recap', '/recap/' + new Date().toISOString().slice(0, 7), '[data-testid="recap-poster"]'],
  ['Calisthenics Home', '/', '[data-testid="next-up"]'], ['Calisthenics picker', '/cali/start/pull', 'li:has(button)'],
  ['Ladder page', '/cali/ladder/pull_up_ladder', '[data-testid="ladder-steps"]'], ['Skill tree', '/cali/skills', '[data-testid="skill-tree"]'],
  ['Plan', '/cali/plan', '[data-testid="week-strip"]'],
]) { await settle(); await timed(name, 500, go(path), ready); }
await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(over ? 'SOME SCREENS ARE OVER THEIR TARGET' : 'all screens are within their targets');
process.exit(over ? 2 : 0);

// Speed check with about 750 workouts (five years). Loads them in the dev server (a dev-only Settings button), saves a backup,
// restores it into the production preview and times every main screen there, both from another screen and from a cold address.
// Needs: npm run dev -- --port 5173 --host localhost   AND   npm run build && npm run preview -- --port 4173
// Run: node scripts/perf-big.mjs [devUrl] [previewUrl]       Exit code 2 when a screen is over its target.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dev = process.argv[2] ?? 'http://localhost:5173';
const prod = process.argv[3] ?? 'http://localhost:4173';
const out = join(tmpdir(), 'gym-perf');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const open = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', acceptDownloads: true });
  return ctx.newPage();
};

const a = await open();
await a.goto(dev + '/settings');
await a.getByRole('button', { name: 'Load 750 sessions (dev only)' }).click();
const t0 = Date.now();
await a.getByRole('button', { name: 'Replace with sample data' }).click();
await a.getByText(/Sample data loaded: \d+ workouts/).waitFor({ timeout: 120_000 });
const loaded = await a.getByText(/Sample data loaded: \d+ workouts/).textContent();
console.log(`ok   ${loaded} (${Math.round((Date.now() - t0) / 1000)} s to build in the dev build)`);
const [dl] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Save a backup' }).click()]);
const file = join(out, 'big-backup.json');
await dl.saveAs(file);

const b = await open();
const problems = [];
b.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
b.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
await b.goto(prod + '/settings');
await b.locator('input[type=file][accept*="json"]').setInputFiles(file);
const r0 = Date.now();
await b.getByRole('button', { name: 'Replace', exact: true }).click();
await b.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 120_000 });
console.log(`ok   restored: ${await b.getByText(/Restored \d/).textContent()} (${Math.round((Date.now() - r0) / 1000)} s)`);

let over = false;
const results = [];
/** Runs `go`, then waits for `ready`, and records the milliseconds. */
async function timed(name, target, go, ready, prep) {
  if (prep) await prep();
  const t = Date.now();
  await go();
  await b.locator(ready).first().waitFor({ timeout: 20_000 });
  const ms = Date.now() - t;
  const bad = ms > target;
  if (bad) over = true;
  results.push({ name, ms, target });
  console.log(`${bad ? 'SLOW' : 'ok  '} ${name}: ${ms} ms (target ${target})`);
}
const nav = (label) => b.getByRole('link', { name: label, exact: true }).click();

// Cold: the address typed fresh, so this includes starting the app and reading the database.
await timed('Home (cold start)', 1500, () => b.goto(prod + '/'), '[data-testid="this-week"] .bm .shape');
await timed('Home (opened from Progress)', 300, () => nav('Home'), '[data-testid="this-week"] .bm .shape', async () => { await nav('Progress'); await b.getByRole('tab', { name: 'Exercises' }).waitFor(); await b.waitForTimeout(800); });
await timed('Picker (Push)', 300, () => b.getByRole('button', { name: 'Start Push day' }).click(), 'button[aria-pressed]');
await b.goBack();
await b.getByText('What are you training?').waitFor();
await timed('Start with Same as last time', 400, () => b.getByRole('button', { name: 'Same as last time' }).first().click(), 'text=Machine taken? Swap');
await timed('Logger (first exercise)', 300, async () => { await b.getByText('Machine taken? Swap').first().locator('xpath=ancestor::li[1]').locator('button, a').first().click(); }, 'button:has-text("Log set 1")');
await b.getByRole('link', { name: 'Back' }).first().click().catch(() => {});
await b.goto(prod + '/');
await b.getByText('Workout in progress').click();
await b.getByRole('button', { name: 'Finish workout' }).waitFor();
await b.getByRole('button', { name: 'Finish workout' }).click();
await b.getByRole('button', { name: 'Discard workout' }).click();
await b.getByText('What are you training?').waitFor();
await b.goto(prod + '/progress/exercises');
await b.getByRole('tab', { name: 'Exercises' }).waitFor();
await b.waitForTimeout(800);
for (const [tab, ready] of [
  ['Exercises', 'li a[href^="/progress/exercise/"]'], ['Muscles', '.bm .shape'], ['Balance', '.recharts-wrapper'], ['Body weight', '.recharts-wrapper'],
  ['Records', '[data-testid="pr-card"]'], ['Photos', '[data-testid="photos-empty"]'], ['Recaps', '[data-testid="recap-list"]'], ['Feed', 'text=/^Week of /'],
]) {
  await timed(`Progress → ${tab}`, 500, () => b.getByRole('tab', { name: tab, exact: true }).click(), ready);
}
// In-app moves (the app is already open, as when you tap through it); a cold address is measured separately below.
const go = (path) => () => b.evaluate((p) => { window.history.pushState({}, '', p); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
const settle = async () => { await b.goto(prod + '/progress/exercises'); await b.getByRole('tab', { name: 'Exercises' }).waitFor(); await b.waitForTimeout(800); };
await timed('Exercise detail (chart)', 500, () => b.locator('li a[href^="/progress/exercise/"]').first().click(), '.recharts-wrapper', settle);
await timed('Weekly report', 500, go('/report'), '[data-testid="report-sessions"]', settle);
await timed('Monthly recap', 500, go('/recap/' + new Date().toISOString().slice(0, 7)), '[data-testid="recap-poster"]', settle);
await timed('History', 300, () => nav('History'), 'a[href$="/summary"]', settle);
await timed('Settings', 300, () => nav('Settings'), 'text=Your data', settle);
await timed('Muscle page', 500, go('/muscle/lats'), '[data-testid="muscle-week"]', settle);
await timed('History (cold start)', 1500, () => b.goto(prod + '/history'), 'a[href$="/summary"]');
await timed('Weekly report (cold start)', 1500, () => b.goto(prod + '/report'), '[data-testid="report-sessions"]');
await timed('Monthly recap (cold start)', 1500, () => b.goto(prod + '/recap/' + new Date().toISOString().slice(0, 7)), '[data-testid="recap-poster"]');
await timed('Muscle page (cold start)', 1500, () => b.goto(prod + '/muscle/lats'), '[data-testid="muscle-week"]');
await b.goto(prod + '/start/pull');
await b.getByLabel('Search exercises').waitFor();
await b.waitForTimeout(1500);
await timed('Exercise picker with search', 300, () => b.locator('input[aria-label="Search exercises"]').fill('row'), 'button[aria-pressed]');

await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(over ? 'SOME SCREENS ARE OVER THEIR TARGET' : 'all screens are within their targets');
process.exit(over ? 2 : 0);

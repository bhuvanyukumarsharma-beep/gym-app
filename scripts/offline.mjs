// Offline check: open the production preview once online (so the service worker caches the app), go offline, reload and use the app.
// C10 (CA-34): a second phone with a calisthenics history opens every calisthenics screen offline and logs a whole workout.
// Needs the preview running (npm run build && npm run preview -- --port 4173). Run: node scripts/offline.mjs [previewUrl]
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const prod = process.argv[2] ?? 'http://localhost:4173';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
/** The page reads the database before it draws, so wait a moment instead of looking once. */
const shown = (locator) => locator.waitFor({ timeout: 5000 }).then(() => true, () => false);
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg); };

await page.goto(prod + '/');
await page.getByRole('button', { name: 'Skip', exact: true }).click(); // an empty phone opens the welcome flow
await page.getByText('What are you training?').waitFor();
await page.evaluate(async () => { await navigator.serviceWorker.ready; });
await page.waitForTimeout(2500); // let the worker finish caching
await page.reload();
check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker controls the page');

await ctx.setOffline(true);
await page.reload();
check(await shown(page.getByText('What are you training?')), 'Home opens offline after a reload');
await page.goto(prod + '/history');
check(await shown(page.getByRole('heading', { name: 'History' })), 'History opens offline');
await page.goto(prod + '/progress/exercises');
check(await shown(page.getByRole('tab', { name: 'Exercises' })), 'Progress opens offline');
await page.goto(prod + '/');
await page.getByRole('button', { name: /Start (Push|Pull|Legs) day/ }).first().click();
check(await shown(page.locator('button[aria-pressed]').first()), 'the exercise picker opens offline');
await page.locator('button[aria-pressed]').first().click();
await page.getByRole('button', { name: /^Start/ }).last().click().catch(() => {});
await page.waitForTimeout(800);
const info = page.getByRole('button', { name: /info|about/i }).first();
if (await info.count()) { await info.click().catch(() => {}); }
const offlineNote = await page.getByTestId('howto-offline').count();
console.log(`     How-to link offline message present on this screen: ${offlineNote > 0}`);

await ctx.setOffline(false);
await ctx.close();

// Calisthenics (CA-34): restore a mixed history online, then go offline.
const mixed = join(tmpdir(), 'gym-mixed-offline.json');
execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/sample-backup.ts', mixed, '4', '6'], { stdio: 'inherit' });
const cctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const cp = await cctx.newPage();
cp.on('pageerror', (e) => problems.push(`calisthenics page error: ${e.message}`));
await cp.goto(prod + '/settings');
await cp.evaluate(async () => { await navigator.serviceWorker.ready; });
await cp.locator('input[type=file][accept*="json"]').setInputFiles(mixed);
await cp.getByRole('button', { name: 'Replace', exact: true }).click();
await cp.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 60_000 });
await cp.waitForTimeout(2500);
await cp.reload();
check(await cp.evaluate(() => !!navigator.serviceWorker.controller), 'calisthenics: the service worker controls the page');
await cctx.setOffline(true);
for (const [name, path, ready] of [
  ['calisthenics Home', '/', '[data-testid="next-up"]'], ['the picker', '/cali/start/push', 'li button[aria-pressed]'], ['a ladder', '/cali/ladder/push_up_ladder', '[data-testid="ladder-steps"]'],
  ['the skill tree', '/cali/skills', '[data-testid="skill-tree"]'], ['the plan', '/cali/plan', '[data-testid="week-strip"]'], ['the plan wizard', '/cali/plan/new', 'h1'],
  ['the level test', '/cali/test', '[data-testid="intro-tests"]'], ['greasing the groove', '/cali/gtg', 'h1'], ['my equipment', '/settings/kit', 'h1'],
  ['calisthenics settings', '/settings/calisthenics', 'h1'], ['the glossary', '/help/glossary', 'h1'], ['Progress → Ladders', '/progress/ladders', '[data-testid="ladder-card"]'],
  ['Progress → Tests', '/progress/tests', '[data-testid="tests-tab"]'], ['a calisthenics exercise page', '/progress/exercise/push_up', '[data-testid="detail-bests"]'],
]) {
  await cp.goto(prod + path);
  check(await shown(cp.locator(ready).first()), `calisthenics offline: ${name} opens`);
}
// A whole workout offline: start, log a set, finish.
await cp.goto(prod + '/cali/start/push');
await cp.getByLabel('Search exercises').fill('Push-Up');
await cp.locator('li:has(button[aria-label="About Push-Up"]) button[aria-pressed]').first().click();
await cp.getByRole('button', { name: /^Start workout/ }).click();
check(await cp.waitForURL(/\/session\/[^/]+$/, { timeout: 5000 }).then(() => true, () => false), 'calisthenics offline: a workout starts');
const sessionUrl = cp.url();
await cp.getByRole('link', { name: /^Push-Up/ }).first().click();
const logBtn = cp.getByRole('button', { name: /Log set 1/ });
check(await shown(logBtn), 'calisthenics offline: the logger opens');
await logBtn.click();
check(await shown(cp.getByRole('button', { name: /Log set 2/ })), 'calisthenics offline: a set is logged');
await cp.goto(sessionUrl);
await cp.getByRole('button', { name: 'Finish workout' }).waitFor();
await cp.waitForTimeout(1000); // a Finish tapped before the sets load counts 0 sets (known issue)
await cp.getByRole('button', { name: 'Finish workout' }).click();
check(await shown(cp.getByRole('heading', { name: 'Workout saved' })), 'calisthenics offline: the workout is finished and saved');
await cctx.setOffline(false);
await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log('the app works offline');

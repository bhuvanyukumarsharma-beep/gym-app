// Dev-only check with 12 weeks of sample data. Loads it in the dev server, saves it as a backup, restores that backup
// into the production preview (so timings are for the real build), times each Progress tab and takes screenshots.
// Needs: npm run dev -- --port 5173 --host localhost   AND   npm run build && npm run preview -- --port 4173
// Run: node scripts/sample-shots.mjs [devUrl] [previewUrl] [screenshotDir]   (SCHEME=light for light mode)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dev = process.argv[2] ?? 'http://localhost:5173';
const prod = process.argv[3] ?? 'http://localhost:4173';
const out = process.argv[4] ?? join(tmpdir(), 'gym-sample-shots');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const problems = [];
const open = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: process.env.SCHEME ?? 'dark', acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  return page;
};

// 1. Dev server: load the sample data and save it as a backup file.
const a = await open();
await a.goto(dev + '/settings');
await a.getByRole('button', { name: 'Load sample data (dev only)' }).click();
await a.getByRole('button', { name: 'Replace with sample data' }).click();
await a.getByText(/Sample data loaded/).waitFor();
console.log('ok   sample data loaded from Settings (dev build)');
const [dl] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Save a backup' }).click()]);
const file = join(out, 'sample-backup.json');
await dl.saveAs(file);

// 2. Production preview: the sample button must not exist; restore the backup.
const b = await open();
await b.goto(prod + '/settings');
await b.getByRole('button', { name: 'Restore from a backup' }).waitFor();
if ((await b.getByText('Load sample data (dev only)').count()) !== 0) throw new Error('The production build shows the sample data button');
console.log('ok   the production build has no sample data button');
await b.locator('input[type=file][accept*="json"]').setInputFiles(file);
await b.getByRole('button', { name: 'Replace', exact: true }).click();
await b.getByText(/Restored \d+ workouts/).waitFor();
console.log('ok   backup restored into the production build');

// 3. Time each tab in the production build: cold (first visit, loads the chart code) and warm.
const tabs = [
  ['exercises', 'li a[href^="/progress/exercise/"]'],
  ['muscles', '.bm .shape'],
  ['balance', '.recharts-wrapper'],
  ['weight', '.recharts-wrapper'],
  ['records', '[data-testid="pr-card"]'],
  ['recaps', '[data-testid="recap-list"]'],
  ['photos', '[data-testid="photos-empty"]'],
  ['feed', 'text=/^Week of /'],
];
const label = (tab) => (tab === 'weight' ? 'Body weight' : tab[0].toUpperCase() + tab.slice(1));
// In-app: you are on the Exercises tab, wait a moment, tap the tab. Direct: the tab's URL opened from nothing.
const inApp = async (tab, ready) => {
  await b.goto(prod + '/progress/exercises');
  await b.getByRole('tab', { name: 'Exercises' }).waitFor();
  await b.waitForTimeout(1000);
  const t0 = Date.now();
  await b.getByRole('tab', { name: label(tab) }).click();
  await b.locator(ready).first().waitFor();
  return Date.now() - t0;
};
const direct = async (tab, ready) => {
  await b.goto(prod + '/progress/exercises');
  const t0 = Date.now();
  await b.goto(prod + `/progress/${tab}`);
  await b.locator(ready).first().waitFor();
  return Date.now() - t0;
};
let slow = false;
for (const [tab, ready] of tabs) {
  const ms = await inApp(tab, ready);
  const first = await direct(tab, ready);
  if (ms > 500) slow = true;
  console.log(`${ms > 500 ? 'SLOW' : 'ok  '} ${tab} tab: ${ms} ms from another tab (${first} ms when opened by its link)`);
  await b.waitForTimeout(500);
  await b.screenshot({ path: join(out, `${tab}.png`) });
}
await b.goto(prod + '/progress/muscles');
for (const m of ['Felt', 'Pain']) {
  await b.getByRole('radio', { name: m }).click();
  await b.waitForTimeout(300);
  await b.screenshot({ path: join(out, `muscles-${m.toLowerCase()}.png`) });
}
await b.goto(prod + '/progress/balance');
await b.locator('.recharts-wrapper').first().waitFor();
await b.getByRole('heading', { name: 'Push vs pull' }).scrollIntoViewIfNeeded();
await b.waitForTimeout(400);
await b.screenshot({ path: join(out, 'balance-pushpull.png') });
await b.goto(prod + '/progress/weight');
await b.locator('.recharts-wrapper').first().waitFor();
await b.waitForTimeout(400);
await b.screenshot({ path: join(out, 'weight-top.png') });

// 4. Suggestions with sample data (M5b): Home cards, the dot on the Exercises list, the card on the exercise page, dismiss.
await b.goto(prod + '/progress/exercises');
await b.locator('[data-testid="row-hint"]').first().waitFor({ timeout: 5000 });
console.log('ok   a stalled exercise has an amber dot on the Exercises list');
await b.screenshot({ path: join(out, 'exercises-dot.png') });
await b.goto(prod + '/');
await b.getByText('What are you training?').waitFor();
await b.getByTestId('home-suggestions').waitFor({ timeout: 5000 }).catch(() => { throw new Error('Home shows no suggestion cards with the sample data'); });
const cards = await b.getByTestId('suggestion').count();
if (cards < 1 || cards > 3) throw new Error(`Home shows ${cards} suggestion cards (expected 1 to 3)`);
console.log(`ok   Home shows ${cards} suggestion card(s), at most 3`);
await b.screenshot({ path: join(out, 'home-suggestions.png') });
await b.getByTestId('suggestion').first().getByRole('button', { name: 'Why?' }).click();
await b.getByRole('dialog', { name: 'Why this?' }).waitFor();
console.log('ok   Why? opens the numbers behind a suggestion');
await b.waitForTimeout(300);
await b.screenshot({ path: join(out, 'suggestion-why.png') });
await b.keyboard.press('Escape');
await b.getByRole('dialog').waitFor({ state: 'detached' });
await b.getByTestId('suggestion').first().getByRole('button', { name: 'Hide this suggestion' }).click();
await b.waitForTimeout(400);
const after = await b.getByTestId('suggestion').count();
if (after !== cards - 1 && !(cards === 3 && after === 3)) throw new Error(`dismiss left ${after} cards after ${cards}`);
console.log(`ok   hiding a suggestion removes it (${cards} to ${after})`);

// 5. M6: the weekly report, the This week card on Home, the goal band.
await b.goto(prod + '/settings/profile');
await b.getByRole('radio', { name: /Gain muscle/ }).click();
await b.waitForTimeout(400);
const tHome = Date.now();
await b.goto(prod + '/');
await b.getByTestId('this-week').waitFor();
await b.locator('[data-testid="this-week"] .bm .shape').first().waitFor();
console.log(`ok   Home (with the This week heat map) ready in ${Date.now() - tHome} ms`);
await b.waitForTimeout(400);
await b.screenshot({ path: join(out, 'home-this-week.png') });
const tReport = Date.now();
await b.getByTestId('this-week').click();
await b.getByTestId('report-sessions').waitFor();
await b.locator('a[href^="/muscle/"]').nth(22).waitFor();
const reportMs = Date.now() - tReport;
if (reportMs > 500) slow = true;
console.log(`${reportMs > 500 ? 'SLOW' : 'ok  '} weekly report ready in ${reportMs} ms`);
const findings = await b.locator('[data-testid="report-findings"] [data-testid="suggestion"]').count();
console.log(`ok   the report shows ${findings} weekly finding(s)`);
await b.waitForTimeout(400);
await b.screenshot({ path: join(out, 'report-top.png') });
await b.goBack();
await b.waitForTimeout(300);
const hints = await b.getByTestId('day-hint').count();
console.log(`ok   ${hints} day hint(s) under the discs`);
await b.goto(prod + '/report');
await b.getByRole('link', { name: 'Previous week' }).click();
await b.getByRole('heading', { name: /Week of/ }).first().waitFor();
await b.waitForTimeout(300);
await b.screenshot({ path: join(out, 'report-past-week.png'), fullPage: true });
await b.goto(prod + '/progress/weight');
await b.locator('.recharts-wrapper').first().waitFor();
await b.getByTestId('weight-rate').waitFor();
console.log(`ok   body weight rate line: ${(await b.getByTestId('weight-rate').textContent())?.slice(0, 80)}`);
await b.waitForTimeout(400);
await b.screenshot({ path: join(out, 'weight-goal.png') });
await b.goto(prod + '/progress/muscles');
await b.getByRole('radio', { name: 'Pain' }).click();
await b.waitForTimeout(400);
await b.screenshot({ path: join(out, 'muscles-pain-key.png') });
await browser.close();
console.log(`screenshots in ${out}`);
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
if (slow) process.exit(2);

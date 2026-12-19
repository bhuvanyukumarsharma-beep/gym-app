// Offline check: open the production preview once online (so the service worker caches the app), go offline, reload and use the app.
// Needs the preview running (npm run build && npm run preview -- --port 4173). Run: node scripts/offline.mjs [previewUrl]
import { chromium } from 'playwright-core';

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
await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log('the app works offline');

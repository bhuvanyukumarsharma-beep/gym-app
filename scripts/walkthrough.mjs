// End-to-end check in a real browser at phone size. Needs the app running: npm run build && npm run preview -- --port 4173
// Run: node scripts/walkthrough.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? join(tmpdir(), 'gym-shots');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'light', acceptDownloads: true });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

let step = 0;
const shot = async (name) => page.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-${name}.png` });
const ok = (cond, msg) => { if (!cond) throw new Error(`CHECK FAILED: ${msg}`); console.log('ok  ', msg); };
const theme = () => page.evaluate(() => document.documentElement.dataset.theme);

await page.goto(base);
await page.getByText('What are you training?').waitFor();
ok((await theme()) === 'light', 'light phone setting -> light theme');
await shot('home-light');

await page.emulateMedia({ colorScheme: 'dark' });
await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
ok((await theme()) === 'dark', 'phone switches to dark -> app follows without reload');
await shot('home-dark');
const scheme = process.env.SCHEME ?? 'dark';
if (scheme !== 'dark') { await page.emulateMedia({ colorScheme: scheme }); await page.waitForFunction((t) => document.documentElement.dataset.theme === t, scheme); }

await page.getByRole('button', { name: 'Start Push day' }).click();
await page.getByText('Tick what you are doing today').waitFor();
ok(page.url().endsWith('/start/push'), 'Push disc opens the Push picker');
await shot('picker-dark');
// Long muscle groups start collapsed (M1.5a); open them if the row is not on screen yet.
const pick = async (name) => {
  const row = page.locator('button[aria-pressed]', { hasText: name }).first();
  const closed = page.locator('button[aria-expanded="false"]');
  if ((await row.count()) === 0) while ((await closed.count()) > 0) await closed.first().click();
  await row.click();
};
await pick('Machine Chest Press');
await pick('Incline Dumbbell Press');
await pick('Triceps Rope Pushdown');
await shot('picker-selected');
await page.getByRole('button', { name: /Start workout · 3 exercises/ }).click();
await page.getByRole('heading', { name: 'Push day' }).waitFor();
await page.getByText('Machine taken? Swap').first().waitFor();
ok((await page.getByText('Machine taken? Swap').count()) === 3, 'every exercise card has the swap button');
await shot('session-start');

await page.getByText('Machine Chest Press').first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
await shot('logger-first');
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).waitFor();
await page.getByLabel('Increase Weight').click();
await page.getByRole('button', { name: /Log set 2/ }).click();
await page.getByRole('button', { name: /Log set 3/ }).waitFor();
ok((await page.getByRole('button', { name: /Edit set/ }).count()) === 2, 'two sets are listed under Today');
await shot('logger-two-sets');

// Machine taken? Swap, with sets already logged
await page.getByRole('button', { name: /Machine taken\? Swap/ }).click();
await page.getByRole('dialog').waitFor();
const options = await page.getByRole('dialog').getByRole('button', { name: 'Use today' }).count();
ok(options === 3, 'swap sheet shows 3 alternatives');
await page.waitForTimeout(350);
await shot('swap-sheet');
const firstTitle = await page.locator('h1').first().textContent();
await page.getByRole('dialog').getByRole('button', { name: 'Use today' }).first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
const newTitle = await page.locator('h1').first().textContent();
ok(newTitle !== firstTitle, `swap changed the exercise (${firstTitle} -> ${newTitle})`);
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: 'Done with this exercise' }).click();
await page.getByText('Swapped in for Machine Chest Press').waitFor();
ok(true, 'session list marks the swapped exercise');
await shot('session-after-swap');

// equipment sheet
await page.getByRole('button', { name: /About Incline Dumbbell Press/ }).click();
await page.getByRole('dialog').getByText('How to spot it.').waitFor();
await page.getByRole('dialog').getByText('How to do it').waitFor();
await page.waitForTimeout(350);
await shot('info-sheet');
await page.keyboard.press('Escape');

await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('heading', { name: 'Workout saved' }).waitFor();
await shot('summary');

await page.getByRole('button', { name: 'Done' }).click();
await page.getByText('Recent workouts').waitFor();
await shot('home-with-history');
// ---- M1.5a: Home day choice ----
ok((await page.getByText('Suggested next').count()) === 1, 'Home shows exactly one Suggested next badge');
ok((await page.locator('div.relative', { hasText: 'Suggested next' }).getByRole('button', { name: 'Start Pull day' }).count()) === 1, 'after Push the suggestion is Pull');
const pushLast = await page.locator('p', { hasText: 'Last:' }).first().textContent();
ok(/2 exercises/.test(pushLast ?? ''), `Push disc says when and how many exercises (${pushLast})`);
ok((await page.getByRole('button', { name: 'Same as last time' }).count()) === 1, 'Same as last time shows only under Push, the one day with history');
await shot('home-day-choice');
await page.getByRole('button', { name: 'Same as last time' }).first().click();
await page.getByRole('heading', { name: 'Push day' }).waitFor();
ok((await page.getByText('Machine taken? Swap').count()) === 2, 'Same as last time copies the 2 exercises with sets, no picker');
await shot('same-as-last-time');
await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('button', { name: 'Discard workout' }).click();
await page.getByText('What are you training?').waitFor();

// ---- M1.5a: picker, search, custom exercise ----
await page.getByRole('button', { name: 'Start Push day' }).click();
await page.getByText('Tick what you are doing today').waitFor();
ok((await page.getByText('Your usual').count()) === 0, 'Your usual is hidden until there are 2 Push sessions');
ok((await page.getByText(/Last: [\d.]+ kg × \d+ · /).count()) >= 1, 'rows show what you did last time');
ok((await page.getByText('Not done yet').count()) >= 1, 'rows show Not done yet for new exercises');
ok((await page.locator('button[aria-expanded="false"]').count()) >= 1, 'long muscle groups start collapsed');
await page.locator('button[aria-expanded="false"]').first().click();
await shot('picker-groups');
await pick('Machine Chest Press');
ok((await page.getByRole('button', { name: /Start workout · 1 exercise$/ }).count()) === 1, 'one ticked exercise reads "1 exercise"');
await page.getByLabel('Search exercises').fill('curl');
ok((await page.locator('button[aria-pressed]', { hasText: 'Curl' }).count()) >= 3, 'searching "curl" from Push finds curls from other days');
await page.getByLabel('Search exercises').fill('zzzz');
await page.getByRole('button', { name: /Add “zzzz” as a new exercise/ }).click();
await page.getByLabel('Name').waitFor();
ok((await page.getByLabel('Name').inputValue()) === 'zzzz', 'new exercise form is pre-filled with the search text');
await page.getByLabel('Name').fill('Walkthrough Cable Press');
await page.getByRole('button', { name: 'Save exercise' }).click();
ok((await page.getByText('Choose the equipment.').count()) === 1, 'saving without equipment says what is missing');
ok((await page.getByText('Choose at least one main muscle.').count()) === 1, 'saving without a main muscle says what is missing');
await shot('exercise-form-errors');
await page.getByRole('button', { name: 'Cable', exact: true }).click();
await page.getByText('Cable station').first().waitFor();
await page.getByRole('radio', { name: 'Main' }).first().click();
await shot('exercise-form-filled');
await page.getByRole('button', { name: 'Save exercise' }).click();
await page.getByText('Tick what you are doing today').waitFor();
ok((await page.getByRole('button', { name: /Start workout · 1 exercise$/ }).count()) === 1, 'the picker keeps its ticks after you save a new exercise');
ok((await page.locator('button[aria-pressed="true"]', { hasText: 'Machine Chest Press' }).count()) === 1, 'the same exercise is still ticked');
await page.getByLabel('Search exercises').fill('Walkthrough');
await page.locator('button[aria-pressed]', { hasText: 'Walkthrough Cable Press' }).waitFor();
ok(true, 'custom exercise saved and found in the Push picker');
await page.getByRole('button', { name: /About Walkthrough Cable Press/ }).click();
await page.getByRole('dialog').getByText('Your last sessions').waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Hide from lists' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Show in lists again' }).waitFor();
await page.waitForTimeout(350);
await shot('info-sheet-hidden');
await page.keyboard.press('Escape');
await page.getByLabel('Search exercises').fill('Walkthrough');
await page.getByText('Hidden', { exact: true }).first().waitFor();
ok(true, 'a hidden exercise still shows in search with a Hidden tag');
await page.getByLabel('Search exercises').fill('');
ok((await page.locator('button[aria-pressed]', { hasText: 'Walkthrough Cable Press' }).count()) === 0, 'a hidden exercise is not in the lists');
await page.getByRole('button', { name: 'Back' }).click();
await page.getByText('What are you training?').waitFor();

await page.getByRole('link', { name: 'History' }).click();
await page.getByText('Push · ').first().waitFor();
await shot('history');
await page.getByRole('link', { name: 'Progress' }).click();
await page.getByText('Machine Chest Press').waitFor();
await shot('progress');

await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('heading', { name: 'Exercises' }).waitFor();
ok((await page.getByRole('link', { name: /Walkthrough Cable Press/ }).count()) === 1, 'Settings → Exercises lists your own exercise');
ok((await page.getByRole('button', { name: /Show Walkthrough Cable Press in lists again/ }).count()) === 1, 'Settings → Exercises lists the hidden exercise');
await shot('settings-exercises');
await page.getByRole('radio', { name: 'Light' }).click();
ok((await theme()) === 'light', 'theme choice Light is applied');
await page.getByRole('radio', { name: 'Dark' }).click();
ok((await theme()) === 'dark', 'theme choice Dark');
await shot('settings');
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
const file = JSON.parse(readFileSync(await dl.path(), 'utf8'));
ok(file.app === 'gym-app' && file.tables.sessions.length === 1 && file.tables.sets.length === 3, 'backup file has the workout and its 3 sets');
ok(file.customExercises.length === 1 && file.customExercises[0].hidden === true, 'backup file has your own exercise (hidden)');

await page.reload();
await page.getByRole('link', { name: 'History' }).click();
await page.getByText('Push · ').first().waitFor();
ok((await theme()) === 'dark', 'theme survives a reload');
ok(true, 'workout survives a reload');

// ---- M1.5a: stale workout dialog (written straight into the database, 7 and 9 hours old) ----
const plant = (rows) => page.evaluate((r) => new Promise((resolve, reject) => {
  const open = indexedDB.open('gym-app');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction(['sessions', 'entries', 'sets'], 'readwrite');
    for (const s of r.sessions) tx.objectStore('sessions').put(s);
    for (const e of r.entries) tx.objectStore('entries').put(e);
    for (const s of r.sets) tx.objectStore('sets').put(s);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => reject(tx.error);
  };
}), rows);
const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const today = new Date().toISOString().slice(0, 10);
await plant({
  sessions: [{ id: 'stale-1', day: 'pull', startedAt: ago(8), endedAt: null, status: 'active', isDeload: false }],
  entries: [{ id: 'stale-e1', sessionId: 'stale-1', exerciseId: 'lat_pulldown', order: 0, date: today }],
  sets: [{ id: 'stale-s1', entryId: 'stale-e1', order: 0, type: 'working', typeSource: 'manual', weightKg: 50, reps: 10, completedAt: ago(7) }],
});
await page.goto(base);
await page.getByRole('alertdialog').getByText(/Finish .* Pull at/).waitFor();
ok(true, 'an open workout whose last set is over 6 hours old asks to be finished');
await page.waitForTimeout(350);
await shot('stale-dialog');
await page.getByRole('button', { name: 'No, keep open' }).click();
await page.getByText('Workout in progress').waitFor();
ok((await page.getByText(/Pull · 1 exercise · 1 set · /).count()) === 1, 'resume card says "1 exercise · 1 set"');
ok(true, 'No keeps the workout open');
await page.reload();
await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, finish' }).click();
await page.waitForFunction(() => !document.body.innerText.includes('Workout in progress'));
ok(true, 'Yes finishes it');
await plant({ sessions: [{ id: 'stale-2', day: 'legs', startedAt: ago(9), endedAt: null, status: 'active', isDeload: false }], entries: [], sets: [] });
await page.goto(base);
await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
await page.waitForFunction(() => !document.body.innerText.includes('Workout in progress'));
ok(true, 'a stale workout with no sets can be discarded');

await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log('walkthrough passed, no console errors');

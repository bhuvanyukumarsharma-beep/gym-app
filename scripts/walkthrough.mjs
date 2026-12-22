// End-to-end check in a real browser at phone size. Needs the app running: npm run build && npm run preview -- --port 4173
// Run: node scripts/walkthrough.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { c5Stories } from './walkthrough-c5.mjs';
import { c6Stories } from './walkthrough-c6.mjs';
import { c7Stories } from './walkthrough-c7.mjs';
import { c8Stories } from './walkthrough-c8.mjs';
import { c9Stories } from './walkthrough-c9.mjs';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const root = base + '/';
const out = process.argv[3] ?? join(tmpdir(), 'gym-shots');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'light', acceptDownloads: true });
// Count Wake Lock requests, so the run can prove the app asks to keep the screen on (headless Chrome may refuse the real one).
await ctx.addInitScript(() => {
  window.__wl = { requests: 0, released: 0 };
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request: async () => { window.__wl.requests++; return { release: async () => { window.__wl.released++; }, addEventListener() {} }; } },
  });
});
const page = await ctx.newPage();
const problems = [];
// The Coach steps (M11) answer some requests with 401 on purpose; Chrome logs that response as an error, so only that one is allowed then.
let allowCoach401 = false;
page.on('console', (m) => m.type() === 'error' && !(allowCoach401 && /status of 401/.test(m.text())) && problems.push(`console: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

let step = 0;
const shot = async (name) => page.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-${name}.png` });
const ok = (cond, msg) => { if (!cond) throw new Error(`CHECK FAILED: ${msg}`); console.log('ok  ', msg); };
// Waits up to 4 s for something that is saved to the database and then shown (lists update a moment after a tap).
const until = async (fn, msg) => {
  for (let i = 0; i < 40; i++) {
    if (await fn()) return ok(true, msg);
    await page.waitForTimeout(100);
  }
  throw new Error(`CHECK FAILED: ${msg}`);
};
const theme = () => page.evaluate(() => document.documentElement.dataset.theme);

/** An empty phone opens the welcome flow (C4b); Skip goes to the gym Home. */
const skipWelcome = async (pg) => {
  await pg.goto(root);
  await pg.getByTestId('welcome').waitFor();
  await pg.getByRole('button', { name: 'Skip', exact: true }).click();
  await pg.getByText('What are you training?').waitFor();
};
/** The safety note comes once, on your first calisthenics Home. */
const understand = async (pg) => {
  await pg.getByTestId('safety-note').waitFor();
  await pg.getByRole('button', { name: 'I understand' }).click();
  await pg.getByTestId('safety-note').waitFor({ state: 'detached' });
};

await skipWelcome(page);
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
// "Done · next exercise" (M1.5b) now asks where you felt it (M3): Looks right saves the defaults, then the next logger opens.
await page.getByRole('button', { name: 'Done · next exercise' }).click();
await page.getByRole('dialog', { name: 'Where did you feel it?' }).waitFor();
await page.getByRole('button', { name: 'Looks right' }).click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
await page.getByRole('button', { name: 'Back' }).click();
await page.getByText('Swapped in for Machine Chest Press').waitFor();
await until(async () => (await page.getByText('Done', { exact: true }).count()) === 1, 'Done · next exercise marks the exercise Done on the list');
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
await page.getByRole('dialog').getByRole('heading', { name: 'Body weight today?' }).waitFor();
ok(true, 'the body weight prompt appears after Finish');
for (let i = 0; i < 4; i++) await page.getByLabel('Increase Body weight').click();
await page.waitForTimeout(350);
await shot('body-weight-prompt');
await page.getByRole('dialog').getByRole('button', { name: 'Save 70.4 kg' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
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
await until(async () => (await page.getByText('Machine taken? Swap').count()) === 2, 'Same as last time copies the 2 exercises with sets, no picker');
await shot('same-as-last-time');
await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('button', { name: 'Discard workout' }).click();
await page.getByText('What are you training?').waitFor();

// ---- M1.5a: picker, search, custom exercise ----
await page.getByRole('button', { name: 'Start Push day' }).click();
await page.getByText('Tick what you are doing today').waitFor();
ok((await page.getByText('Your usual').count()) === 0, 'Your usual is hidden until there are 2 Push sessions');
await until(async () => (await page.getByText(/Last: [\d.]+ kg × \d+ · /).count()) >= 1, 'rows show what you did last time');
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
await page.locator('.bm .hit[data-region="chest_lower"][data-side="l"]').click({ force: true }); // M3: the form picks muscles on the body map
// M9: the movement picker
await page.getByTestId('pattern-picker').click();
await page.getByRole('dialog', { name: 'How does it move?' }).waitFor();
ok((await page.locator('[data-pattern-option]').count()) === 44, 'the movement picker offers all 44 movements as pictures');
await page.waitForTimeout(300);
await shot('pattern-picker');
await page.locator('[data-pattern-option="press_horizontal"]').click();
await until(async () => /horizontal press/.test((await page.getByTestId('pattern-picker').getAttribute('aria-label')) ?? ''), 'choosing a movement shows it on the form');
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
ok((await page.getByRole('dialog').getByTestId('info-tiles').getByRole('figure').count()) === 2, 'the info sheet shows two tiles: the equipment and how it moves');
ok((await page.getByRole('dialog').getByTestId('how-it-moves').locator('svg[data-pattern="press_horizontal"]').count()) === 1, 'the tile uses the movement chosen for your own exercise');
await page.waitForTimeout(250);
await shot('info-sheet-moves');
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
await page.getByRole('link', { name: /Walkthrough Cable Press/ }).first().waitFor(); // the list loads a moment after the heading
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
ok(file.tables.entryStats === undefined, 'derived statistics are not in the backup (they are rebuilt on restore)');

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
await page.goto(root);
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
await page.goto(root);
await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
await page.waitForFunction(() => !document.body.innerText.includes('Workout in progress'));
ok(true, 'a stale workout with no sets can be discarded');

// ---- M1.5b: logging and finishing ----
const hold = async (locator, ms = 750) => {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center' })); // keep it clear of the fixed bottom bar
  const b = await locator.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
};
const cardNames = () => page.locator('li a p.leading-snug').allTextContents();
const idbCount = (store) => page.evaluate((s) => new Promise((resolve, reject) => {
  const open = indexedDB.open('gym-app');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const c = open.result.transaction(s).objectStore(s).count();
    c.onsuccess = () => { open.result.close(); resolve(c.result); };
  };
}), store);

// Settings: the two workout toggles. The run's theme (SCHEME) is applied here so the new screens are checked in it.
await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('radio', { name: scheme === 'light' ? 'Light' : 'Dark' }).click();
await page.waitForFunction((t) => document.documentElement.dataset.theme === t, scheme);
await page.getByRole('switch', { name: /Reps in reserve/ }).click();
await until(async () => (await page.getByRole('switch', { name: /Reps in reserve/ }).getAttribute('aria-checked')) === 'true', 'Settings turns reps in reserve on');
ok((await page.getByRole('switch', { name: /Keep screen awake/ }).getAttribute('aria-checked')) === 'true', 'keep screen awake is on by default');
await shot('settings-workout');
ok((await idbCount('bodyLogs')) === 1, 'the body weight you saved after the first workout is stored');

// A Pull workout with three exercises
await page.getByRole('link', { name: 'Home' }).click();
await page.getByRole('button', { name: 'Start Pull day' }).click();
await page.getByText('Tick what you are doing today').waitFor();
await pick('Lat Pulldown (Wide Grip)');
await pick('Single-Arm Dumbbell Row');
await pick('Seated Cable Row (V-Handle)');
await page.getByRole('button', { name: /Start workout · 3 exercises/ }).click();
await page.getByRole('heading', { name: 'Pull day' }).waitFor();
await until(async () => (await page.getByText('Not started', { exact: true }).count()) === 3, 'every new card says Not started');
ok((await page.evaluate(() => window.__wl.requests)) >= 1, 'the open workout asks to keep the screen awake');

// Reorder: the card menu, then drag
await page.getByRole('button', { name: 'More for Seated Cable Row (V-Handle)' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Move up' }).click();
await until(async () => (await cardNames())[1] === 'Seated Cable Row (V-Handle)', 'Move up swaps the card with the one above');
const handle = await page.getByRole('button', { name: 'Drag to reorder Single-Arm Dumbbell Row' }).boundingBox();
const firstCard = await page.locator('li a p.leading-snug').first().boundingBox();
await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
await page.mouse.down();
await page.mouse.move(handle.x + handle.width / 2, handle.y - 60, { steps: 4 });
await page.mouse.move(handle.x + handle.width / 2, firstCard.y - 6, { steps: 8 });
await shot('session-dragging');
await page.mouse.up();
await until(async () => (await cardNames())[0] === 'Single-Arm Dumbbell Row', 'dragging a card by its handle moves it to the top');
await shot('session-reordered');

// Lat Pulldown: machine note, keypad, RIR, set type chip
await page.getByText('Lat Pulldown (Wide Grip)').first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
await page.getByRole('button', { name: /Add machine note/ }).click();
await page.getByRole('dialog').getByLabel('What to set up next time').fill('Lat pulldown 3 · seat 2');
await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
await page.getByText('Lat pulldown 3 · seat 2').first().waitFor();
ok(true, 'a machine note shows under the equipment card');

await hold(page.getByLabel('Weight', { exact: true }));
await page.getByRole('dialog').getByText(/^0 to 500/).waitFor();
await page.waitForTimeout(350);
await shot('logger-keypad');
await page.getByRole('dialog').getByRole('button', { name: '2', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: '0', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: /^Set 20 kg/ }).click();
await until(async () => (await page.getByLabel('Weight', { exact: true }).inputValue()) === '20', 'holding the weight opens the keypad and sets the number');
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).waitFor();
ok((await page.getByRole('group', { name: 'Reps in reserve' }).count()) === 1, 'RIR chips appear under the newest set');
await page.getByRole('button', { name: 'RIR 2', exact: true }).click();
await until(async () => (await page.getByRole('button', { name: 'RIR 2', exact: true }).getAttribute('aria-pressed')) === 'true', 'tapping an RIR chip saves it');
await shot('logger-rir');
await hold(page.getByLabel('Weight', { exact: true }));
await page.getByRole('dialog').getByRole('button', { name: '4', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: '0', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: /^Set 40 kg/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).click();
await page.getByRole('button', { name: /Log set 3/ }).waitFor();
ok((await page.getByRole('group', { name: 'Reps in reserve' }).count()) === 1, 'RIR chips move to the newest set when the next one is logged');
for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Set type: / }).click();
await page.getByRole('button', { name: /Set type: Failure/ }).waitFor();
await page.getByRole('button', { name: /Log set 3/ }).click();
await page.getByRole('button', { name: /Log set 4/ }).waitFor();
ok((await page.getByRole('button', { name: /Set type: Working/ }).count()) === 1, 'the type chip goes back to Working after each set');
ok((await page.getByText('failure', { exact: true }).count()) === 1, 'a set logged as Failure is marked failure');
await shot('logger-three-sets');

// Killing the app mid-workout: every logged set is still there
await page.reload();
await page.getByRole('button', { name: /Log set 4/ }).waitFor();
ok((await page.getByRole('button', { name: /Edit set/ }).count()) === 3, 'after a reload all 3 logged sets are still there');
ok((await page.evaluate(() => window.__wl.requests)) >= 1, 'the logger asks to keep the screen awake after a reload');

// Done · next exercise
const lat = await page.locator('h1').first().textContent();
await page.getByRole('button', { name: 'Done · next exercise' }).click();
await page.getByRole('dialog', { name: 'Where did you feel it?' }).waitFor();
await page.getByRole('button', { name: 'Skip' }).click(); // skipping saves nothing and still moves on
await until(async () => (await page.locator('h1').first().textContent()) !== lat, 'Done · next exercise opens the next exercise');
await page.getByRole('button', { name: 'Back', exact: true }).click();
await page.getByRole('heading', { name: 'Pull day' }).waitFor();
await until(async () => (await page.getByText('Done', { exact: true }).count()) === 1, 'the finished exercise is marked Done on the list');

// One side at a time: left and right differ, and a note on a set
await page.getByText('Single-Arm Dumbbell Row').first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
ok((await page.getByLabel('Reps per side', { exact: true }).count()) === 1, 'one-side exercises say reps per side');
await page.getByLabel('Left and right differ').check();
await page.getByLabel('Left · Reps', { exact: true }).waitFor();
await page.getByLabel('Increase Right · Reps').click();
await page.getByLabel('Increase Right · Reps').click();
await shot('logger-sides');
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).waitFor();
ok((await page.getByRole('button', { name: 'Edit set 1 left' }).count()) === 1 && (await page.getByRole('button', { name: 'Edit set 1 right' }).count()) === 1, 'a left/right pair is logged as one set with two rows');
await hold(page.getByRole('button', { name: 'Edit set 1 left' }));
await page.getByRole('dialog').getByLabel('Note').waitFor();
await page.waitForTimeout(250);
ok((await page.evaluate(() => document.activeElement?.tagName)) === 'TEXTAREA', 'holding a logged set opens it with the note box ready');
await page.getByRole('dialog').getByLabel('Note').fill('felt a pinch');
await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
await page.getByText('Has a note').first().waitFor();
ok(true, 'the set note is saved and marked');
await page.getByRole('button', { name: 'Back', exact: true }).click();

// Finish: skip the body weight, then the automatic warm-up
await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('dialog').getByRole('heading', { name: 'Body weight today?' }).waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
ok((await idbCount('bodyLogs')) === 1, 'Skip saves no body weight');
await page.getByRole('link', { name: 'Edit workout' }).click();
await page.getByText('Editing a finished workout').waitFor();
await page.getByText('Lat Pulldown (Wide Grip)').first().click();
await page.getByRole('button', { name: /Log set 4/ }).waitFor();
ok((await page.getByText('warm-up', { exact: true }).count()) === 1, 'on Finish the 20 kg set (half of 40 kg) became a warm-up');
await shot('logger-after-finish');
await page.getByRole('button', { name: 'Edit set 3' }).click();
await page.getByRole('dialog').getByRole('button', { name: /^Set type: Failure/ }).click();
await page.waitForTimeout(350);
await shot('edit-set-sheet');
await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
await until(async () => (await page.getByText('failure', { exact: true }).count()) === 0, 'editing a finished workout can change a set type');

// Same as last time, three taps on Log set, and a PR in History
await page.goto(root);
await page.getByText('What are you training?').waitFor();
await page.locator('div.text-center', { hasText: 'Back, biceps' }).getByRole('button', { name: 'Same as last time' }).click();
await page.getByRole('heading', { name: 'Pull day' }).waitFor();
await page.getByText('Lat Pulldown (Wide Grip)').first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
await hold(page.getByLabel('Weight', { exact: true }));
for (const k of ['6', '0']) await page.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: /^Set 60 kg/ }).click();
const reps = await page.getByLabel('Reps', { exact: true }).inputValue();
for (let n = 1; n <= 3; n++) {
  await page.getByRole('button', { name: new RegExp(`Log set ${n}`) }).click();
  await page.getByRole('button', { name: new RegExp(`Log set ${n + 1}`) }).waitFor();
}
const rows = await page.getByRole('button', { name: /Edit set/ }).allTextContents();
ok(rows.length === 3 && rows.every((r) => r.includes(`60 x ${reps}`)), `three taps on Log set recorded 60 x ${reps} three times`);
await page.getByRole('button', { name: 'Back', exact: true }).click();
await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('dialog').getByRole('button', { name: /^Save / }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
ok((await idbCount('bodyLogs')) === 1, 'saving a weight twice on the same day replaces it');
// M2: the summary badge comes from the stored PR flags
await until(async () => (await page.getByText(/New best · est\. 1RM/).count()) >= 1, 'the summary shows New best with the e1RM, read from the stored stats');
await shot('summary-new-best');
await page.getByRole('button', { name: 'Done' }).click();
await page.getByRole('link', { name: 'History' }).click();
await page.getByText(/Pull · /).first().waitFor();
await until(async () => (await page.getByText('PR', { exact: true }).count()) >= 1, 'History marks a workout that beat an earlier best with PR');
ok((await page.getByText(/\d+ min/).count()) >= 1, 'History rows show how long the workout took');
await shot('history-pr');

// ---- M2: statistics on the Progress list, and Rebuild statistics ----
await page.getByRole('link', { name: 'Progress' }).click();
await page.getByText('Your lifts so far').waitFor();
const latRow = page.locator('li', { hasText: 'Lat Pulldown (Wide Grip)' });
await latRow.waitFor();
ok(/a week/.test((await latRow.textContent()) ?? ''), 'the Progress list shows a trend for an exercise with 3 or more workouts');
ok(/80/.test((await latRow.textContent()) ?? ''), 'the Progress list shows the best estimated 1RM (60 kg x 10 = 80)');
await shot('progress-stats');
await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('button', { name: 'Rebuild statistics' }).click();
await page.getByText(/Statistics rebuilt for \d+ exercise entr/).waitFor();
ok(true, 'Rebuild statistics works and says how many entries it rebuilt');
await shot('settings-rebuild');
await page.getByRole('link', { name: 'History' }).click();
await page.getByText(/Pull · /).first().waitFor();
ok((await page.getByText('PR', { exact: true }).count()) >= 1, 'the PR badge is still there after a rebuild');

// ---- M3: body map, felt and pain ----
const readStore = (name) => page.evaluate((n) => new Promise((res, rej) => {
  const r = indexedDB.open('gym-app');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => { const g = r.result.transaction(n).objectStore(n).getAll(); g.onsuccess = () => res(g.result); };
}), name);
const painRows = () => readStore('pain');
const feltRows = () => readStore('felt');
const hit = (region, side) => page.locator(`.bm .hit[data-region="${region}"][data-side="${side}"]`);

await page.getByRole('link', { name: 'Home' }).click();
await page.getByRole('button', { name: 'Start Push day' }).click();
await page.getByText('Tick what you are doing today').waitFor();
await pick('Barbell Bench Press');
await page.getByRole('button', { name: /Start workout · 1 exercise/ }).click();
await page.getByRole('heading', { name: 'Push day' }).waitFor();
await page.getByText('Barbell Bench Press').first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();

// Display mode in the info sheet: bench press, mid and lower chest solid, upper chest dashed
await page.getByRole('button', { name: 'Notes' }).click();
const info = page.getByRole('dialog');
await info.getByText('Where it works').waitFor();
ok((await info.getByRole('button', { name: 'Mid & lower chest, left, primary muscle' }).count()) === 1, 'display mode: mid and lower chest is a main (solid) muscle');
ok((await info.getByRole('button', { name: 'Upper chest, left, secondary muscle' }).count()) === 1, 'display mode: upper chest is a helper (dashed) muscle');
ok((await info.locator('.bm .shape.exp-primary').count()) === 2 && (await info.locator('.bm .shape.exp-secondary').count()) === 4, 'front view of bench press: 2 solid shapes (mid and lower chest) and 4 dashed (upper chest and front delts; triceps are on the back)');
await page.waitForTimeout(250);
await shot('info-display-map');
await page.keyboard.press('Escape');

// Felt: the sheet opens from Done · next exercise, pre-filled from what the exercise should work
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).waitFor();
const t0 = Date.now();
await page.getByRole('button', { name: 'Done · next exercise' }).click();
await page.getByRole('dialog', { name: 'Where did you feel it?' }).locator('.bm').waitFor();
const sheet = page.getByRole('dialog').first(); // its name changes in Pain mode, so hold on to it by position
const openMs = Date.now() - t0;
ok(openMs < 1500, `the body map sheet opens quickly (${openMs} ms including the database write)`);
ok((await sheet.getByRole('button', { name: 'Mid & lower chest, left, felt strong' }).count()) === 1, 'felt starts pre-filled: main muscle strong');
ok((await sheet.getByRole('button', { name: 'Upper chest, left, felt light' }).count()) === 1, 'felt starts pre-filled: helper muscle light');
await page.waitForTimeout(250);
await shot('felt-sheet');
await hit('chest_upper', 'l').click({ force: true });
ok((await sheet.getByRole('button', { name: 'Upper chest, left, felt strong' }).count()) === 1 && (await sheet.getByRole('button', { name: 'Upper chest, right, felt strong' }).count()) === 1, 'one tap on the left upper chest makes both sides strong');
ok((await sheet.getByRole('button', { name: 'Save', exact: true }).count()) === 1, 'after a change the main button says Save');
await sheet.getByRole('tab', { name: 'List' }).click();
ok((await sheet.getByRole('radiogroup').count()) === 23, 'the List view has all 23 regions');
await sheet.getByRole('tab', { name: 'Front' }).click();
await sheet.getByRole('tab', { name: 'Pain' }).click();

// Pain: right knee, moderate
await sheet.getByRole('button', { name: 'Mark pain in right knee' }).click({ force: true });
const pain = page.getByRole('dialog', { name: /Pain · right knee/ });
await pain.waitFor();
await pain.getByRole('radio', { name: 'Moderate' }).click();
await pain.getByRole('button', { name: 'Save pain mark' }).click();
await until(async () => (await painRows()).length === 1, 'a pain mark was saved');
const row = (await painRows())[0];
ok(row.locationId === 'knee' && row.side === 'r' && row.severity === 2 && row.kind === 'joint', 'right knee pain saves locationId knee, side r and its severity');
await page.waitForTimeout(250);
await shot('pain-marked');
// A sharp mark shows the safety message at once
await sheet.getByRole('button', { name: 'Mark pain in neck' }).click({ force: true });
const neck = page.getByRole('dialog', { name: /Pain · neck/ });
await neck.getByRole('radio', { name: 'Sharp' }).click();
ok((await neck.getByRole('radio', { name: 'Left' }).count()) === 0, 'neck has no side choice');
await neck.getByRole('button', { name: 'Save pain mark' }).click();
await page.getByRole('dialog').getByRole('alert').waitFor();
ok(/stop/i.test((await page.getByRole('dialog').getByRole('alert').textContent()) ?? ''), 'a sharp pain mark shows the safety message straight away');
await page.getByTestId('safety-banner').waitFor();
ok(/Sharp pain, neck/.test((await page.getByTestId('safety-banner').textContent()) ?? ''), 'S1: the safety banner appears on the screen as soon as the sharp mark is saved');
await page.getByRole('button', { name: 'OK' }).click();
await shot('safety-banner');
await page.getByRole('button', { name: 'Got it' }).click();
await page.getByTestId('safety-banner').waitFor({ state: 'detached' });
ok(true, 'the safety banner can be dismissed');
await sheet.getByRole('tab', { name: 'Felt' }).click();
await sheet.getByRole('button', { name: 'Save', exact: true }).click();
await until(async () => (await feltRows()).some((r) => r.muscleId === 'chest_upper' && r.level === 2 && r.source === 'edited'), 'Save stored the edited felt marks');

// Swap avoids the painful knee
await page.getByRole('heading', { name: 'Push day' }).waitFor();
await page.getByText('Machine taken? Swap').first().click();
await page.getByRole('dialog').getByText(/Avoiding exercises that load your .*right knee/).waitFor();
ok(true, 'the swap sheet says which joint it avoids');
await page.waitForTimeout(250);
await shot('swap-avoids-knee');
await page.keyboard.press('Escape');

// Muscle page, from the display map
await page.getByRole('button', { name: /About Barbell Bench Press/ }).click();
await page.getByRole('dialog').getByText('Where it works').waitFor();
await hit('chest_lower', 'l').click({ force: true });
await page.getByRole('heading', { name: 'Mid & lower chest' }).waitFor();
await page.getByText('Main exercises').first().waitFor();
ok((await page.getByText('Main exercises').count()) === 1, 'the muscle page lists the exercises that train it');
await page.waitForTimeout(250);
await shot('muscle-page');
await page.goBack();
await page.getByRole('heading', { name: 'Push day' }).waitFor();

// Custom exercise form: pick muscles on the body
await page.goto(base + '/exercise/new');
await page.getByRole('heading', { name: 'Muscles' }).waitFor();
await hit('biceps', 'l').click({ force: true });
ok((await page.getByRole('button', { name: 'Biceps, left, primary muscle' }).count()) === 1, 'select mode: one tap makes a muscle Main');
await hit('biceps', 'l').click({ force: true });
ok((await page.getByRole('button', { name: 'Biceps, left, secondary muscle' }).count()) === 1, 'select mode: a second tap makes it Also');
await shot('form-select-map');
await page.getByRole('tab', { name: 'List' }).click();
ok((await page.getByRole('radiogroup').count()) === 23, 'the form still has the list of all 23 muscles');

// ---- M4a: Progress tabs, exercise detail, feed ----
await page.goto(base + '/progress');
await page.getByRole('tab', { name: 'Exercises' }).waitFor();
ok(page.url().endsWith('/progress/exercises'), '/progress opens the Exercises tab, and the tab is in the URL');
ok((await page.getByRole('tab', { name: 'Exercises' }).getAttribute('aria-selected')) === 'true', 'the Exercises tab is selected');
const listed = page.locator('li', { hasText: 'Lat Pulldown (Wide Grip)' });
await listed.waitFor();
ok((await listed.locator('svg[aria-label^="Last"]').count()) === 1, 'a row with 3 or more workouts has a sparkline');
await shot('progress-exercises');
await page.getByRole('radio', { name: 'Legs' }).click();
ok((await page.locator('li', { hasText: 'Lat Pulldown (Wide Grip)' }).count()) === 0, 'the Legs filter hides pull exercises');
await page.getByRole('radio', { name: 'All', exact: true }).click();

// Exercise detail
await listed.click();
await page.getByRole('heading', { name: 'Lat Pulldown (Wide Grip)', level: 1 }).waitFor();
ok(/\/progress\/exercise\//.test(page.url()), 'a row opens the exercise detail');
await page.locator('.recharts-wrapper').waitFor();
ok((await page.getByText('Heaviest set').count()) === 1 && (await page.getByText('Rep records').count()) === 1 && (await page.getByText('Recent sessions').count()) === 1, 'detail shows records, rep records and recent sessions');
ok((await page.getByText('How it feels').count()) === 1 && (await page.getByText('Pain history').count()) === 1, 'detail shows how it feels and pain history');
await page.waitForTimeout(400);
await shot('exercise-detail');
const dots = page.getByRole('button', { name: /show sets/ });
ok((await dots.count()) >= 3, 'the chart has a tappable point for every workout');
await dots.last().click({ force: true });
await page.getByText(/ · /).filter({ hasText: /60|kg|×/ }).first().waitFor();
ok(true, 'tapping a point shows that workout\'s date and sets');
await page.waitForTimeout(200);
await shot('exercise-detail-selected');
await page.getByRole('radio', { name: 'Volume' }).click();
await page.getByRole('heading', { name: 'Volume per session' }).waitFor();
ok(true, 'the Volume toggle switches the chart');
await page.getByRole('radio', { name: '4 weeks' }).click();
await page.locator('.recharts-wrapper').waitFor();
ok((await page.getByRole('radio', { name: '4 weeks' }).getAttribute('aria-checked')) === 'true', 'range chips work');
await page.getByRole('button', { name: 'Back', exact: true }).click();
await page.getByRole('tab', { name: 'Feed' }).waitFor();

// An exercise with a single workout shows the empty state, not a blank area
await page.getByRole('tab', { name: 'Exercises' }).click();
const single = page.locator('li', { hasText: '1 workout' }).first();
await single.waitFor();
await single.click();
await page.getByText('Log this exercise twice to see your progress line.').waitFor();
ok(true, 'an exercise logged once shows "Log this exercise twice to see your progress line."');
await page.getByRole('button', { name: 'Back', exact: true }).click();

// Feed
await page.getByRole('tab', { name: 'Feed' }).click();
await page.getByText(/^Week of /).first().waitFor();
ok(page.url().endsWith('/progress/feed'), 'the Feed tab is in the URL');
ok((await page.getByText('Added Lat Pulldown (Wide Grip)').count()) === 1, 'the feed lists a new exercise');
ok((await page.getByText(/^Week of /).count()) >= 1, 'the feed is grouped by week');
await page.waitForTimeout(250);
await shot('progress-feed');
await page.getByRole('radio', { name: 'Records' }).click();
ok((await page.getByText(/PR on|New best/).count()) >= 0 && (await page.getByText('Added Lat Pulldown (Wide Grip)').count()) === 0, 'the Records filter hides other events');
await page.getByRole('radio', { name: 'All', exact: true }).click();
await page.getByText('Added Lat Pulldown (Wide Grip)').click();
await page.getByRole('heading', { name: 'Lat Pulldown (Wide Grip)', level: 1 }).waitFor();
ok(true, 'a feed event opens its exercise');

// ---- M4b: Muscles, Balance and Body weight tabs, Home weigh-in ----
await page.goto(base + '/progress/muscles');
await page.getByRole('tab', { name: 'Muscles' }).waitFor();
ok((await page.getByRole('tab', { name: 'Muscles' }).getAttribute('aria-selected')) === 'true', 'the Muscles tab is selected and is in the URL');
await page.getByRole('radio', { name: 'Volume' }).waitFor();
ok((await page.locator('.bm .shape.heat-0, .bm .shape.heat-1, .bm .shape.heat-2, .bm .shape.heat-3').count()) > 10, 'the Muscles tab draws the body in heat map colours');
ok((await page.getByText('Tap a muscle to see its numbers.').count()) === 1, 'the Muscles tab says what to do');
await page.getByRole('tab', { name: 'Back' }).click();
await hit('lats', 'l').click({ force: true });
await page.getByText('Tap it again to open it.').waitFor();
ok((await page.getByText(/Lats/).count()) >= 1, 'first tap on a muscle names it with its sets and target');
await shot('muscles-volume');
await hit('lats', 'l').click({ force: true });
await page.getByTestId('muscle-week').waitFor();
ok(page.url().endsWith('/muscle/lats'), 'a second tap opens the muscle page');
ok((await page.getByTestId('muscle-week').count()) === 1, 'the muscle page shows this week\'s sets and the change on last week');
await shot('muscle-week');
await page.goBack();
await page.getByRole('radio', { name: 'Felt' }).click();
ok((await page.getByText('Last 4 weeks.', { exact: true }).count()) === 1 && (await page.getByText('Felt in over 60%', { exact: true }).count()) === 1, 'Felt mode shows its own colour key and the 4-week note');
await page.getByRole('radio', { name: 'Pain' }).click();
ok((await page.getByText('3 or more (dashed outline: recurring)', { exact: true }).count()) === 1, 'Pain mode shows its own colour key');
await page.getByRole('radio', { name: 'Volume' }).click();
await page.getByRole('radio', { name: 'Last week' }).click();
ok((await page.getByRole('radio', { name: 'Last week' }).getAttribute('aria-checked')) === 'true', 'the week selector switches week');
ok((await page.locator('a[href*="/muscle/"]').count()) >= 23, 'all 23 regions are listed under the map');
await shot('muscles-list');

await page.getByRole('tab', { name: 'Balance' }).click();
await page.getByRole('heading', { name: 'Workouts per week' }).waitFor();
ok(page.url().endsWith('/progress/balance'), 'the Balance tab is in the URL');
await page.locator('.recharts-wrapper').first().waitFor();
ok((await page.getByRole('heading', { name: 'Sets per muscle this week' }).count()) === 1 && (await page.getByRole('heading', { name: 'Push vs pull' }).count()) === 1, 'Balance has its three charts');
await page.waitForTimeout(300);
await shot('balance');

await page.getByRole('tab', { name: 'Body weight' }).click();
await page.getByRole('button', { name: '+ Weigh-in' }).waitFor();
ok(page.url().endsWith('/progress/weight'), 'the Body weight tab is in the URL');
await page.getByRole('button', { name: '+ Weigh-in' }).click();
await page.getByRole('heading', { name: 'Weigh-in' }).waitFor();
await page.getByRole('button', { name: /^Save [\d.]+ kg$/ }).click();
await page.getByRole('button', { name: 'Cancel' }).waitFor({ state: 'detached' });
await until(async () => /\d kg/.test((await page.locator('p.num').first().textContent()) ?? ''), 'a weigh-in shows the 7-day average');
await page.getByRole('button', { name: '+ Add' }).click();
await page.getByRole('heading', { name: 'Measurements', level: 2 }).last().waitFor();
await page.getByRole('button', { name: 'Save', exact: true }).click();
ok((await page.getByRole('alert').count()) === 1, 'saving with no measurement says what is missing');
await page.getByLabel('Waist').fill('82.5');
await page.getByLabel('Arm').fill('5');
await page.getByRole('button', { name: 'Save', exact: true }).click();
ok((await page.getByRole('alert').count()) === 1, 'an out-of-range measurement is refused with a message');
await page.getByLabel('Arm').fill('35');
await page.getByRole('button', { name: 'Save', exact: true }).click();
await until(async () => (await page.getByText(/82\.5 cm/).count()) === 1, 'a saved measurement shows its last value');
await page.waitForTimeout(300);
await shot('body-weight');

await page.getByRole('link', { name: 'Home' }).click();
await page.getByText('Body weight · 7-day average').waitFor();
await until(async () => /kg/.test((await page.getByTestId('home-weight').textContent()) ?? ''), 'Home shows the 7-day average');
await shot('home-weigh-in');
await page.getByRole('button', { name: '+ Weigh-in' }).click();
await page.getByRole('heading', { name: 'Weigh-in' }).waitFor();
await page.getByRole('button', { name: 'Cancel' }).click();
ok(true, 'Home + Weigh-in opens the quick weigh-in and Cancel closes it');

// ---- M5a: My gym, targets, loads ----
await page.goto(base + '/settings');
await page.getByRole('link', { name: /Bar, plates and dumbbells/ }).click();
await page.getByRole('heading', { name: 'My gym', level: 1 }).waitFor();
ok(page.url().endsWith('/settings/gym'), 'Settings has a My gym screen');
await until(async () => (await page.getByRole('button', { name: 'Remove 2.5 kg' }).count()) === 1, 'the dumbbell list starts with the usual rack');
await page.getByLabel('Add to Dumbbells').fill('7');
await page.getByRole('button', { name: 'Add', exact: true }).first().click();
await until(async () => (await page.getByRole('button', { name: 'Remove 7 kg' }).count()) === 1, 'a new dumbbell weight is added to the list');
await page.getByLabel('Add to Dumbbells').fill('7');
await page.getByRole('button', { name: 'Add', exact: true }).first().click();
ok((await page.getByRole('alert').count()) === 1, 'adding a weight twice says it is already there');
await page.getByRole('button', { name: 'Remove 7 kg' }).click();
await until(async () => (await page.getByRole('button', { name: 'Remove 7 kg' }).count()) === 0, 'a dumbbell weight can be removed');
await page.waitForTimeout(250);
await shot('my-gym');
await page.getByRole('button', { name: 'Back to the usual gym' }).click();
await page.getByRole('alertdialog', { name: 'Reset My gym?' }).waitFor();
await page.getByRole('button', { name: 'Reset', exact: true }).click();
ok(true, 'My gym can be reset after a confirmation');

// The target card and the + / - buttons in the logger. First clear any workout an earlier step left open.
await page.goto(base + '/');
await page.getByText('What are you training?').waitFor();
// The open-workout card appears a moment after Home does, so wait for it instead of counting at once (this was the intermittent timeout).
const open = await page.getByText('Workout in progress').waitFor({ timeout: 2500 }).then(() => true, () => false);
if (open) {
  await page.getByText('Workout in progress').click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  const discard = page.getByRole('button', { name: 'Discard workout' });
  await discard.waitFor({ timeout: 3000 }).then(() => discard.click()).catch(() => {});
  await page.goto(base + '/');
}
await page.getByRole('button', { name: 'Start Pull day' }).click();
await page.getByText('Tick what you are doing today').waitFor();
await pick('Lat Pulldown (Wide Grip)');
await page.getByRole('button', { name: /Start workout · 1 exercise/ }).click();
await page.getByText('Lat Pulldown (Wide Grip)').first().click();
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
await page.getByTestId('target-card').waitFor();
ok(/Target/.test((await page.getByTestId('target-card').textContent()) ?? ''), 'the logger shows a target card for an exercise with history');
ok((await page.getByTestId('how-it-moves').locator('svg[data-pattern="pulldown"]').count()) === 1 && /How it moves/.test((await page.getByTestId('how-it-moves').textContent()) ?? ''), 'the logger shows a "How it moves" tile next to the machine');
await page.waitForTimeout(250);
await shot('logger-target');
const headline = await page.getByTestId('target-headline').count();
if (headline > 0) {
  await page.getByRole('button', { name: 'Why?' }).click();
  await page.getByRole('dialog', { name: 'Why this target?' }).waitFor();
  ok((await page.getByRole('dialog').getByText('Last time').count()) >= 1 && (await page.getByRole('dialog').getByText('Rep range').count()) === 1, 'Why? lists what the rule looked at');
  await page.waitForTimeout(300);
  await shot('why-sheet');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}
const weightBox = page.getByLabel('Weight', { exact: true });
const w0 = Number(await weightBox.inputValue());
await page.getByLabel('Increase Weight').click();
await until(async () => Math.abs(Number(await weightBox.inputValue()) - w0 - 5) < 1e-9, `+ moves a stack by one pin (${w0} to ${w0 + 5})`);
await page.getByLabel('Decrease Weight').click();
await until(async () => Number(await weightBox.inputValue()) === w0, '- comes back to the same weight');

// A step saved for this machine (machine note sheet)
await page.getByRole('button', { name: /Machine note|Add machine note|Machine:/ }).first().click();
await page.getByLabel(/Weight step on this machine/).fill('2.5');
await page.getByRole('button', { name: 'Save', exact: true }).click();
await page.getByLabel(/Weight step on this machine/).waitFor({ state: 'detached' });
await page.waitForTimeout(300);
const w2 = Number(await weightBox.inputValue());
await page.getByLabel('Increase Weight').click();
await until(async () => Math.abs(Number(await weightBox.inputValue()) - w2 - 2.5) < 1e-9, 'a step saved on the machine note changes the + and - buttons to 2.5 kg');
await page.getByRole('button', { name: 'Back' }).click();
// M5b: the deload toggle on the session screen
const deload = page.getByRole('checkbox', { name: 'This is a deload week' });
await deload.waitFor();
await deload.click();
await until(async () => await deload.isChecked(), 'the session screen has a "This is a deload week" toggle that stays on');
await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('button', { name: 'Discard workout' }).click();
await page.getByText('What are you training?').waitFor();

// Next time on the summary of a finished workout
await page.goto(base + '/history');
await page.getByRole('link', { name: /Pull/ }).first().click();
await page.getByTestId('next-target').first().waitFor();
ok((await page.getByTestId('next-target').count()) >= 1, 'a finished workout\'s summary shows a "Next time" line for each exercise');
await page.waitForTimeout(250);
await shot('summary-next-time');

// ---- M6: Me and my goal, Home cards, weekly report, goal rate ----
await page.goto(base + '/settings');
await page.getByRole('link', { name: /Me and my goal/ }).click();
await page.getByRole('heading', { name: 'Me and my goal', level: 1 }).waitFor();
ok(page.url().endsWith('/settings/profile'), 'Settings has a Me and my goal screen');
await page.getByRole('radio', { name: /Gain muscle/ }).click();
await until(async () => (await page.getByRole('radio', { name: /Gain muscle/ }).getAttribute('aria-checked')) === 'true', 'choosing a goal saves it');
await page.getByLabel('Height (cm)').fill('181');
await page.getByLabel('Year of birth').fill('1998');
await page.getByRole('radio', { name: 'Male', exact: true }).click();
await until(async () => (await page.getByRole('radio', { name: 'Male', exact: true }).getAttribute('aria-checked')) === 'true', 'details save too');
await page.waitForTimeout(250);
await shot('profile');
await page.reload();
await until(async () => (await page.getByLabel('Height (cm)').inputValue()) === '181' && (await page.getByLabel('Year of birth').inputValue()) === '1998', 'height and year of birth are still there after a reload');

await page.goto(base + '/');
await page.getByTestId('this-week').waitFor();
ok((await page.getByTestId('last-session').count()) === 1, 'Home shows a Last session card');
ok((await page.locator('[data-testid="this-week"] .bm').count()) === 2, 'Home shows the This week heat map, front and back');
await page.waitForTimeout(250);
await shot('home-this-week');
await page.getByTestId('this-week').click();
await page.getByRole('heading', { name: 'This week', level: 1 }).waitFor();
ok(/\/report\/\d{4}-\d{2}-\d{2}$/.test(page.url()), 'tapping This week opens the weekly report');
await page.getByTestId('report-sessions').waitFor();
ok((await page.getByRole('heading', { name: 'Sets per muscle' }).count()) === 1 && (await page.getByRole('heading', { name: 'New records' }).count()) === 1 && (await page.getByRole('heading', { name: 'Body weight' }).count()) === 1, 'the report has its sections');
ok((await page.locator('a[href*="/muscle/"]').count()) >= 23, 'the report lists all 23 regions against their targets');
ok((await page.getByText('Other weeks').count()) === 1, 'the report lists other weeks');
await page.waitForTimeout(300);
await shot('report');
const earlier = page.getByRole('link', { name: 'Previous week' });
if ((await earlier.count()) > 0) {
  await earlier.click();
  await page.getByRole('heading', { name: /Week of/ }).first().waitFor();
  ok(true, 'the report steps back a week');
}
await page.goto(base + '/report/2026-11-11');
await page.getByRole('heading', { name: 'This week', level: 1 }).waitFor();
ok(/\/report\/\d{4}-\d{2}-\d{2}$/.test(page.url()), 'a date that is not a Monday goes to this week');

await page.goto(base + '/progress/weight');
await page.getByTestId('weight-rate').waitFor();
ok(/goal|3 weigh-ins/.test((await page.getByTestId('weight-rate').textContent()) ?? ''), 'the Body weight tab talks about the goal and the weekly rate');
await shot('weight-goal');

// ---- M7: settings, backup, CSV, targets, rep range, install card ----
await page.goto(base + '/settings');
await page.getByRole('heading', { name: 'Workout', level: 2 }).waitFor();
const restBox = page.getByLabel('Rest timer', { exact: true });
await until(async () => (await restBox.inputValue()) === '120', 'the rest timer starts at 120 seconds');
await page.getByLabel('Increase Rest timer').click();
await until(async () => (await restBox.inputValue()) === '135', 'the rest timer goes up by 15 seconds and saves');
for (let i = 0; i < 12; i++) await page.getByLabel('Increase Rest timer').click();
await until(async () => (await restBox.inputValue()) === '300', 'the rest timer stops at 300 seconds');
for (let i = 0; i < 20; i++) await page.getByLabel('Decrease Rest timer').click();
await until(async () => (await restBox.inputValue()) === '60', 'and at 60 seconds the other way');
await page.getByLabel('Increase Rest timer').click();
await until(async () => (await restBox.inputValue()) === '75', 'the rest timer can be set between');
await shot('settings-workout');

// Count volume by what I feel
const feltToggle = page.getByRole('switch', { name: /Use my own felt map/ });
await feltToggle.click();
await until(async () => (await feltToggle.getAttribute('aria-checked')) === 'true', 'Count volume by what I feel can be switched on');
await feltToggle.click();
await until(async () => (await feltToggle.getAttribute('aria-checked')) === 'false', 'and off again');

// Muscle targets
await page.getByRole('link', { name: /Weekly sets per muscle/ }).click();
await page.getByRole('heading', { name: 'Muscle targets', level: 1 }).waitFor();
ok(page.url().endsWith('/settings/targets'), 'Settings has a Muscle targets screen');
ok((await page.locator('[data-testid^="target-"]').count()) === 23, 'it lists all 23 regions');
await page.getByLabel('Lats minimum sets').fill('6');
await page.getByLabel('Lats maximum sets').fill('12');
await page.getByLabel('Lats maximum sets').blur();
await until(async () => /Yours/.test((await page.getByTestId('target-lats').textContent()) ?? ''), 'a changed target is marked Yours and saved');
await page.getByLabel('Lats minimum sets').fill('15');
await page.getByLabel('Lats minimum sets').blur();
await until(async () => (await page.getByTestId('target-lats').getByRole('alert').count()) === 1, 'a minimum above the maximum is refused with a message');
await page.waitForTimeout(250);
await shot('muscle-targets');
await page.getByRole('button', { name: "Reset Lats to the library's target" }).click();
await until(async () => !/Yours/.test((await page.getByTestId('target-lats').textContent()) ?? ''), 'a target can be reset to the default');
await page.goto(base + '/settings');

// Save a backup (a download on a computer), then the restore asks with counts and can be cancelled
await page.getByRole('heading', { name: 'Your data', level: 2 }).waitFor();
const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
ok(/gym-backup-\d{4}-\d{2}-\d{2}\.json/.test(dl2.suggestedFilename()), 'Save a backup downloads a dated file on a computer');
await page.getByText(/Backup saved: \d+ workouts, \d+ sets/).waitFor();
ok(true, 'and says what was saved');
await page.locator('input[type=file][accept*="json"]').setInputFiles(await dl2.path());
await page.getByTestId('restore-counts').waitFor();
ok(/^\d[\d,]* workouts?, \d[\d,]* sets?, \d[\d,]* weigh-ins?$/.test((await page.getByTestId('restore-counts').textContent()) ?? ''), 'restoring shows what is in the file before asking');
await page.waitForTimeout(250);
await shot('restore-counts');
await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click().catch(async () => { await page.keyboard.press('Escape'); });
await page.getByRole('alertdialog').waitFor({ state: 'detached' });
ok(true, 'the restore can be cancelled and nothing changes');

// sets.csv
const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export sets as CSV' }).click()]);
ok(/gym-sets-\d{4}-\d{2}-\d{2}\.csv/.test(csv.suggestedFilename()), 'Export sets as CSV downloads a dated .csv file');
const csvText = readFileSync(await csv.path(), 'utf8');
ok(csvText.startsWith('\uFEFFdate,day,exercise,set,type,side,weight_kg,reps,seconds,metres,rir,note,mode,focus,ladder,added_kg,band,form_broke,gtg,format\r\n') && csvText.includes('Lat Pulldown (Wide Grip)'), 'the CSV has the header and a row per set');
ok(csvText.split('\r\n').length > 5, 'with several sets in it');

// Rep range override, from an exercise's info sheet
await page.goto(base + '/progress/exercises');
await page.locator('li', { hasText: 'Lat Pulldown (Wide Grip)' }).click();
await page.getByRole('button', { name: /About Lat Pulldown/ }).click();
const range = page.getByTestId('rep-range');
await range.waitFor();
await range.getByLabel('Lowest (reps)', { exact: true }).waitFor();
const lo0 = Number(await range.getByLabel('Lowest (reps)', { exact: true }).inputValue());
await range.getByRole('button', { name: /Increase Lowest/ }).click();
await range.getByRole('button', { name: 'Save range' }).click();
await until(async () => (await range.getByText('(yours)').count()) === 1, 'a changed rep range is saved and marked yours');
await page.goto(base + '/settings');
await page.getByTestId('ranged-list').waitFor();
ok((await page.getByTestId('ranged-list').getByText(/Lat Pulldown/).count()) === 1 && lo0 > 0, 'Settings lists the changed rep range');
await page.getByRole('button', { name: /Reset the rep range of Lat Pulldown/ }).click();
await until(async () => (await page.getByTestId('ranged-list').count()) === 0, 'and it can be reset there');

// The install card (simulating the browser's install event), and the backup reminder
await page.goto(base + '/');
await page.getByText('What are you training?').waitFor();
await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => {}; window.dispatchEvent(e); });
await page.getByTestId('install-card').waitFor();
ok(true, 'the install card appears when the browser offers installation');
await page.waitForTimeout(250);
await shot('home-install');
await page.getByRole('button', { name: 'Hide the install card' }).click();
await page.getByTestId('install-card').waitFor({ state: 'detached' });
await page.waitForTimeout(300); // the card hides at once; give the dismissal time to be saved before the reload
await page.reload();
await page.getByText('What are you training?').waitFor();
await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => {}; window.dispatchEvent(e); });
await page.waitForTimeout(400);
ok((await page.getByTestId('install-card').count()) === 0, 'a dismissed install card stays away after a reload');

await page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('gym-app');
  r.onsuccess = () => {
    const tx = r.result.transaction('kv', 'readwrite');
    const st = tx.objectStore('kv');
    const g = st.get('settings');
    g.onsuccess = () => { const v = g.result; v.value.lastBackupAt = new Date(Date.now() - 8 * 86_400_000).toISOString(); st.put(v); };
    tx.oncomplete = () => res(undefined);
  };
}));
await page.reload();
await page.getByTestId('backup-reminder').waitFor();
ok(/Last backup 8 days ago/.test((await page.getByTestId('backup-reminder').textContent()) ?? ''), 'a backup older than 7 days brings the reminder on Home');
await shot('home-backup-reminder');
const [dl3] = await Promise.all([page.waitForEvent('download'), page.getByTestId('backup-reminder').getByRole('button', { name: 'Save a backup' }).click()]);
ok(/gym-backup-/.test(dl3.suggestedFilename()), 'its Save a backup button saves the file');
await page.getByTestId('backup-reminder').waitFor({ state: 'detached' });
await page.getByTestId('backup-saved').waitFor();
ok(true, 'and the reminder goes away');

// ---- M8: PR wall, recaps, progress photos ----
const dayOffset = (n) => { const d = new Date(Date.now() - n * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const testPhoto = (hue) => page.evaluate(async (h) => {
  const c = document.createElement('canvas');
  c.width = 2000; c.height = 1500;
  const g = c.getContext('2d');
  g.fillStyle = `hsl(${h} 60% 55%)`; g.fillRect(0, 0, 2000, 1500);
  g.fillStyle = '#fff'; g.fillRect(800, 300, 400, 900);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, hue).then((bytes) => ({ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from(bytes) }));

await page.goto(base + '/progress/records');
await page.getByRole('tab', { name: 'Records' }).waitFor();
await page.getByTestId('pr-card').first().waitFor();
ok(page.url().endsWith('/progress/records'), 'Progress has a Records tab with its own address');
ok((await page.getByTestId('pr-card').count()) >= 1 && (await page.getByText('Heaviest set').count()) >= 1 && (await page.getByText('Best est. 1RM').count()) >= 1, 'the PR wall has a card per exercise with its three records');
await page.waitForTimeout(250);
await shot('pr-wall');

await page.getByRole('tab', { name: 'Recaps' }).click();
await page.getByTestId('recap-list').waitFor();
ok((await page.getByTestId('recap-list').getByRole('link').count()) >= 1, 'the Recaps tab lists the months you trained in');
await page.getByTestId('recap-list').getByRole('link').first().click();
await page.getByTestId('recap-poster').waitFor();
ok(/\/recap\/\d{4}-\d{2}$/.test(page.url()), 'a month opens its recap');
ok(!/more than|fewer than|same as/.test((await page.getByTestId('recap-poster').textContent()) ?? ''), 'a month with no month before it (or fewer than 4 workouts) shows numbers without comparison wording');
ok((await page.locator('img').count()) === 0, 'the recap never shows a photo');
await page.waitForTimeout(250);
await shot('recap');

// Photos
await page.goto(base + '/progress/photos');
await page.getByTestId('photos-empty').waitFor();
ok(true, 'the Photos tab starts with an explanation and an Add photos button');
await page.getByRole('button', { name: 'Add photos' }).first().click();
await page.getByRole('dialog', { name: 'Add photos' }).waitFor();
ok((await page.getByTestId('camera-front').getAttribute('capture')) === 'user', 'the photo inputs open the front camera by default');
await page.getByRole('radio', { name: 'Back camera' }).click();
ok((await page.getByTestId('camera-side').getAttribute('capture')) === 'environment', 'and the back camera when chosen');
await page.getByTestId('gallery-front').setInputFiles(await testPhoto(200));
await page.getByTestId('slot-front').getByRole('img').waitFor();
await page.getByTestId('gallery-side').setInputFiles(await testPhoto(20));
await page.getByTestId('slot-side').getByRole('img').waitFor();
ok(true, 'two photos are chosen and shown as previews');
const sizes = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="slot-"] img')].map((i) => [i.naturalWidth, i.naturalHeight]));
ok(sizes.every(([w, h]) => Math.max(w, h) === 1280 && w === 1280 && h === 960), `a 2000 x 1500 photo is shrunk to 1280 x 960 (${JSON.stringify(sizes)})`);
await page.getByLabel('Date').fill(dayOffset(14));
await page.waitForTimeout(300);
await shot('add-photos');
await page.getByRole('button', { name: /^Save 2 photos$/ }).click();
await page.getByText('Saved 2 photos.').waitFor();
ok(true, 'saving puts the set on the timeline');
await page.getByRole('button', { name: 'Add photos' }).first().click();
await page.getByRole('dialog', { name: 'Add photos' }).waitFor();
await page.getByTestId('gallery-front').setInputFiles(await testPhoto(120));
await page.getByTestId('slot-front').getByRole('img').waitFor();
await page.getByRole('button', { name: /^Save 1 photo$/ }).click();
await page.getByText('Saved 1 photo.').waitFor();
await until(async () => (await page.getByTestId('photo-set').count()) === 2, 'a second set joins the timeline, newest first');
await page.getByTestId('compare').waitFor();
ok(/14 days apart/.test((await page.getByTestId('compare-summary').textContent()) ?? ''), 'two photos from different dates compare side by side with the days between');
ok((await page.getByTestId('compare').getByRole('img').count()) === 2, 'both photos are shown');
await page.getByRole('radio', { name: 'Side' }).click();
await page.getByTestId('compare-need-two').waitFor();
ok(true, 'a pose with only one date asks for a second');
await page.getByRole('radio', { name: 'Front' }).click();
await page.waitForTimeout(400);
await shot('photos');

// Photo backup: delete one, restore from the zip
await page.goto(base + '/settings');
await page.getByRole('heading', { name: 'Photos', level: 2 }).waitFor();
ok((await page.getByRole('radio', { name: '4 weeks' }).getAttribute('aria-checked')) === 'true', 'the photo reminder defaults to 4 weeks');
await page.getByRole('radio', { name: '2 weeks' }).click();
await until(async () => (await page.getByRole('radio', { name: '2 weeks' }).getAttribute('aria-checked')) === 'true', 'and can be set to 2 weeks');
const [zipDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save photos' }).click()]);
ok(/gym-photos-\d{4}-\d{2}-\d{2}\.zip/.test(zipDl.suggestedFilename()), 'Save photos downloads a dated zip');
const zipPath = await zipDl.path();
await page.goto(base + '/progress/photos');
await page.getByTestId('photo-set').first().getByRole('button').first().click();
await page.getByRole('button', { name: 'Delete this photo' }).click();
await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
await until(async () => (await page.getByTestId('photo-set').first().getByRole('button').count()) === 0 || (await page.getByTestId('photo-set').count()) === 1, 'a photo can be deleted after a confirmation');
await page.goto(base + '/settings');
await page.getByTestId('photo-zip-input').setInputFiles(zipPath);
await page.getByTestId('restore-photo-count').waitFor();
ok(/^3 photos$/.test((await page.getByTestId('restore-photo-count').textContent()) ?? ''), 'Restore photos shows how many are in the zip before asking');
await page.getByRole('alertdialog').getByRole('button', { name: 'Restore' }).click();
await page.getByText(/Restored 3 photos/).waitFor();
ok(true, 'and puts them back');
await page.goto(base + '/progress/photos');
await until(async () => (await page.getByTestId('photo-timeline').getByRole('button').count()) === 3, 'all three photos are back on the timeline');

// A JSON restore leaves photos alone (cancelled here), and Delete everything says it deletes photos
await page.goto(base + '/settings');
await page.getByRole('button', { name: /Delete everything/ }).click();
await page.getByRole('alertdialog').waitFor();
ok(/every progress photo \(3\)/.test((await page.getByRole('alertdialog').textContent()) ?? ''), 'Delete everything says that it deletes the photos, and how many');
await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
await page.getByRole('alertdialog').waitFor({ state: 'detached' });

// The photo reminder on Home: make the newest photos old
await page.evaluate((old) => new Promise((res) => {
  const r = indexedDB.open('gym-app');
  r.onsuccess = () => {
    const tx = r.result.transaction('progressPhotos', 'readwrite');
    const st = tx.objectStore('progressPhotos');
    st.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { c.update({ ...c.value, date: old }); c.continue(); } };
    tx.oncomplete = () => res(undefined);
  };
}), dayOffset(40));
await page.goto(base + '/');
await page.getByTestId('photo-reminder').waitFor();
ok(/5 weeks ago/.test((await page.getByTestId('photo-reminder').textContent()) ?? ''), 'a set of photos older than the interval brings the reminder card on Home');
await shot('home-photo-reminder');
await page.getByTestId('photo-reminder').click();
await page.getByRole('button', { name: 'Add photos' }).first().waitFor();
ok(page.url().endsWith('/progress/photos'), 'the reminder opens the Photos tab');

// ---- M11: the Coach, with the server function replaced by a local stub (no real key, no Gemini) ----
const origin = new URL(base).origin;
const requests = [];
page.on('request', (r) => requests.push(r.url()));
const coachCalls = [];
const STUB_PASS = 'walk-pass-123';
// The app sends version 2 since C9, and the reply must be in the same version.
const STUB_REPLY = {
  schemaVersion: 2,
  headline: 'Pull day is moving: lat pulldown 60 kg for 3 sets today',
  summary: 'You trained several times today. Pulldown went to 60 kg. Legs have had less work this week than push and pull.',
  wins: ['Lat pulldown 60 kg for 3 sets.'],
  improvements: [
    { title: 'Add a legs session', why: 'Quads had 0 sets this week against a target of 10 to 20.', action: 'Do a legs day next, starting with your usual squat.', area: 'balance' },
    { title: 'Keep the knee easy', why: 'You marked pain in the right knee today.', action: 'Pick a leg exercise that does not hurt, or go lighter.', area: 'recovery' },
  ],
  watchOut: 'Right knee pain today: swap or go lighter, and see a physio if it lasts.',
  dataNote: null,
};
await ctx.route('**/.netlify/functions/coach', async (route) => {
  const r = route.request();
  const body = r.postDataJSON();
  coachCalls.push({ url: r.url(), pass: r.headers()['x-coach-passcode'], body });
  const json = (status, b) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
  if (r.headers()['x-coach-passcode'] !== STUB_PASS) return json(401, { error: 'unauthorized' });
  if (body?.ping === true) return json(200, { ok: true });
  return json(200, { reply: STUB_REPLY });
});

// With the Coach off: no card, no request to the function and nothing off this address.
requests.length = 0;
await page.goto(root);
await page.getByText('What are you training?').waitFor();
await page.waitForTimeout(400);
ok((await page.getByTestId('coach-card').count()) === 0, 'with the Coach off there is no Coach card on Home');
await page.goto(base + '/coach');
await page.getByText('The Coach is off. It sends nothing until you turn it on.').waitFor();
await page.goto(base + '/progress/exercises');
await page.getByRole('tab', { name: 'Exercises' }).waitFor();
await page.goto(base + '/settings');
await page.getByRole('heading', { name: 'Coach', level: 2 }).waitFor();
await page.waitForTimeout(400);
ok(coachCalls.length === 0 && !requests.some((u) => u.includes('/.netlify/')), 'with the Coach off the app never calls the Coach function');
const elsewhere = requests.filter((u) => !(u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')));
ok(elsewhere.length === 0, `with the Coach off every request stays on ${origin} (${elsewhere.slice(0, 3).join(', ') || 'none elsewhere'})`);

// Turning it on shows the explanation first
await page.getByRole('heading', { name: 'Coach', level: 2 }).scrollIntoViewIfNeeded();
ok((await page.getByTestId('coach-local-note').count()) === 1, 'on a localhost or http address, Settings says the Coach server is only on the deployed address');
await page.getByRole('switch', { name: /Daily AI review/ }).click();
await page.getByRole('dialog', { name: 'Turn on the Coach?' }).waitFor();
const explain = (await page.getByRole('dialog', { name: 'Turn on the Coach?' }).textContent()) ?? '';
ok(/Photos are never sent/.test(explain) && /Google may use what is sent/.test(explain) && /not medical advice/i.test(explain) && /works exactly as before/.test(explain), 'the explanation says what is sent, that photos never are, the free-tier data use, offline, and not medical advice');
await page.waitForTimeout(250);
await shot('coach-explain');
await page.getByRole('dialog', { name: 'Turn on the Coach?' }).getByRole('button', { name: 'Turn on' }).click();
await until(async () => (await page.getByRole('switch', { name: /Daily AI review/ }).getAttribute('aria-checked')) === 'true', 'only the Turn on button turns the Coach on');
ok(coachCalls.length === 0, 'turning it on sends nothing by itself');

// What gets sent: the exact JSON for today
await page.getByRole('button', { name: 'What gets sent' }).click();
await page.getByTestId('coach-payload').waitFor();
const sent = JSON.parse((await page.getByTestId('coach-payload').textContent()) ?? '{}');
ok(sent.schemaVersion === 2 && typeof sent.today === 'string' && Array.isArray(sent.weeklySets), 'What gets sent shows the versioned JSON for today');
ok(!/T\d\d:\d\d/.test(JSON.stringify(sent)) && !JSON.stringify(sent).includes('"note'), 'and it has no times of day and no notes');
await page.waitForTimeout(250);
await shot('coach-what-gets-sent');
await page.getByRole('dialog', { name: 'What gets sent' }).getByRole('button', { name: 'Close' }).click();

// Passcode and Test connection
await page.getByLabel('Passcode', { exact: true }).fill('not-the-pass');
allowCoach401 = true;
await page.getByRole('button', { name: 'Test connection' }).click();
await until(async () => /Wrong passcode/.test((await page.getByTestId('coach-test-result').textContent()) ?? ''), 'Test connection with a wrong passcode says "Wrong passcode"');
allowCoach401 = false;
ok((await page.getByLabel('Passcode', { exact: true }).getAttribute('type')) === 'password', 'the passcode is hidden by default');
await page.getByRole('button', { name: 'Show', exact: true }).click();
ok((await page.getByLabel('Passcode', { exact: true }).getAttribute('type')) === 'text', 'and Show reveals it');
await page.getByLabel('Passcode', { exact: true }).fill(STUB_PASS);
await page.getByRole('button', { name: 'Test connection' }).click();
await until(async () => /^Connected/.test((await page.getByTestId('coach-test-result').textContent()) ?? ''), 'with the right passcode Test connection says Connected');
const ping = coachCalls[coachCalls.length - 1];
ok(ping.body?.ping === true && Object.keys(ping.body).length === 1, 'Test connection sends only a ping');
ok(ping.pass === STUB_PASS && !ping.url.includes(STUB_PASS), 'the passcode travels in a header, never in the address');
await page.waitForTimeout(200);
await shot('coach-settings');

// Home card: one tap gets today's review
await page.goto(root);
await page.getByTestId('coach-card').waitFor();
await page.getByRole('button', { name: 'Get today’s review' }).click();
await page.getByTestId('coach-card-headline').waitFor();
const review = coachCalls[coachCalls.length - 1];
ok(review.body?.schemaVersion === 2 && review.body.lastSession !== undefined, 'Get today’s review sends the payload');
ok(!JSON.stringify(review.body).includes(STUB_PASS), 'the passcode is not in the body');
ok(/lat pulldown 60 kg/.test((await page.getByTestId('coach-card-headline').textContent()) ?? ''), 'the Home card shows today’s headline and one improvement');
if ((await idbCount('pain')) > 0) {
  ok(await page.evaluate(() => {
    const a = document.querySelector('[data-testid="coach-card"] [data-testid="coach-pain-first"]');
    const b = document.querySelector('[data-testid="coach-card-headline"]');
    return !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  }), 'on Home too, the pain safety message comes before the Coach headline');
}
await page.waitForTimeout(250);
await shot('home-coach-card');
const callsAfterFirst = coachCalls.length;
await page.goto(base + '/history');
await page.goto(root);
await page.getByTestId('coach-card-headline').waitFor();
ok(coachCalls.length === callsAfterFirst, 'opening Home again shows the cached review without asking again');

// The Coach screen: pain first, then Watch out, the review, the note under it, Refresh once a day
await page.getByRole('link', { name: 'Read full review' }).click();
await page.getByTestId('coach-review').waitFor();
const painMarks = await idbCount('pain');
if (painMarks > 0) {
  const order = await page.evaluate(() => {
    const a = document.querySelector('[data-testid="coach-pain-first"]');
    const b = document.querySelector('[data-testid="coach-headline"]');
    const w = document.querySelector('[data-testid="coach-watch-out"]');
    return !!a && !!b && !!w && !!(a.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(w.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  ok(order, `with pain marks (${painMarks}) the safety message comes first, then Watch out, then the review`);
} else {
  ok((await page.getByTestId('coach-pain-first').count()) === 0, 'with no pain marks there is no safety block');
}
ok(/Not medical advice/.test((await page.getByTestId('coach-disclaimer').textContent()) ?? ''), 'the review carries "AI-written from your logged data. Not medical advice."');
await page.waitForTimeout(250);
await shot('coach-screen');
await page.getByRole('button', { name: 'Refresh' }).click();
await until(async () => (await page.getByText('Today’s refresh is used. A new review is available tomorrow.').count()) === 1, 'Refresh asks once more, then is disabled with a note');
ok(coachCalls.length === callsAfterFirst + 1 && (await page.getByRole('button', { name: 'Refresh' }).isDisabled()), 'and the second Refresh cannot be tapped');
await page.goto(base + '/progress/exercises');
await page.getByRole('link', { name: 'Coach', exact: true }).waitFor();
ok(true, 'Progress links to the Coach while it is on');

// Offline: the card says it needs a connection
await page.goto(base + '/settings');
await page.getByRole('button', { name: 'Delete Coach history' }).click();
await page.getByRole('alertdialog').getByRole('button', { name: 'Delete history' }).click();
await page.getByText('Coach history deleted. Your workouts did not change.').waitFor();
await page.goto(root);
await page.getByTestId('coach-card').waitFor();
await ctx.setOffline(true);
await page.getByTestId('coach-offline').waitFor();
ok(true, 'offline, the Coach card says "You’re offline. The review needs a connection."');
await page.waitForTimeout(200);
await shot('home-coach-offline');
await ctx.setOffline(false);

// Wrong passcode while getting a review
await page.goto(base + '/settings');
await page.getByLabel('Passcode', { exact: true }).fill('changed-wrong');
await page.getByRole('button', { name: 'Save passcode' }).click();
await page.getByText(/Passcode saved on this phone/).waitFor();
await page.goto(root);
allowCoach401 = true;
await page.getByRole('button', { name: 'Get today’s review' }).click();
await until(async () => (await page.getByTestId('coach-card-message').textContent()) === 'Wrong passcode. Check it in Settings → Coach.', 'a wrong passcode on a review says exactly what to fix');
allowCoach401 = false;
await shot('home-coach-wrong-pass');

// Turning it off stops everything
await page.goto(base + '/settings');
await page.getByRole('switch', { name: /Daily AI review/ }).click();
await until(async () => (await page.getByRole('switch', { name: /Daily AI review/ }).getAttribute('aria-checked')) === 'false', 'the Coach can be turned off');
const before = coachCalls.length;
await page.goto(root);
await page.getByText('What are you training?').waitFor();
await page.waitForTimeout(400);
await page.goto(base + '/coach');
await page.getByText('The Coach is off. It sends nothing until you turn it on.').waitFor();
ok((await page.getByTestId('coach-card').count()) === 0 && coachCalls.length === before, 'with the Coach off again, no card and no more requests');


// ---- C1a: calisthenics, mode switch, Home, equipment, picker, info sheet ----
// This profile has gym data and was a fresh install, so it is in Gym mode with no What's new card, only the small link.
await page.goto(root);
await page.getByText('What are you training?').waitFor();
await page.getByRole('link', { name: 'Try calisthenics' }).waitFor();
ok((await page.getByTestId('whats-new').count()) === 0 && (await page.getByTestId('set-up-cali').count()) === 0 && (await page.getByTestId('mode-switch').count()) === 0, 'gym Home: no calisthenics card and no mode switch, only the Try calisthenics link');
await page.getByRole('link', { name: 'Try calisthenics' }).scrollIntoViewIfNeeded();
await shot('cali-gym-home-try-link');
await page.getByRole('link', { name: 'Try calisthenics' }).click();
await page.locator('[data-testid="welcome"][data-step="train"]').waitFor();
await page.getByRole('button', { name: 'Close', exact: true }).click();
await page.getByText('What are you training?').waitFor();
ok((await page.getByTestId('mode-switch').count()) === 0, 'Try calisthenics opens What do you train?; Close changes nothing');
await page.goto(base + '/settings');
await page.getByRole('radiogroup', { name: 'Training mode' }).waitFor();
await page.getByRole('radiogroup', { name: 'Training mode' }).getByRole('radio', { name: 'Both' }).click();
await page.getByRole('link', { name: /^My equipment/ }).waitFor();
ok(true, 'Settings → Training mode: Both shows My equipment and Calisthenics settings');
await shot('cali-settings-training-mode');

await page.getByRole('link', { name: /^My equipment/ }).click();
await page.getByRole('switch', { name: /^Pull-up bar/ }).waitFor();
ok((await page.getByRole('switch', { name: /^Floor space/ }).getAttribute('aria-checked')) === 'true', 'the floor is always ticked');
for (const name of [/^Pull-up bar/, /^Parallettes/, /^Resistance bands/]) {
  await page.getByRole('switch', { name }).click();
  await until(async () => (await page.getByRole('switch', { name }).getAttribute('aria-checked')) === 'true', `kit: ${name.source.slice(1)} ticked`);
}
for (const band of ['Red band', 'Green band']) {
  await page.getByLabel('New band name').fill(band);
  await page.getByRole('button', { name: 'Add band' }).click();
  await page.getByRole('button', { name: `Delete ${band}` }).waitFor();
}
await page.getByRole('button', { name: 'Move Green band up' }).click();
await until(async () => (await page.getByLabel('Band 1 name').inputValue()) === 'Green band', 'bands can be reordered, most help first');
await shot('cali-kit');

await page.goto(root);
await page.getByTestId('mode-switch').waitFor();
ok(true, 'Both: Home has the Gym · Calisthenics switch');
await understand(page);
await page.getByTestId('mode-switch').getByRole('radio', { name: 'Calisthenics' }).click();
await page.getByTestId('focus-discs').waitFor();
ok((await page.getByTestId('focus-discs').getByRole('button').count()) === 6, 'calisthenics Home: six focus discs');
ok((await page.getByTestId('train-freely').count()) === 1, 'with no plan, Home still offers the discs for training freely');
await page.waitForTimeout(200);
await shot('cali-home');

await page.getByRole('button', { name: 'Start a Pull calisthenics workout' }).click();
await page.waitForURL(/\/cali\/start\/pull$/);
await page.getByRole('button', { name: 'Only what I have' }).waitFor();
await until(async () => (await page.getByRole('button', { name: /^Pull-ups/ }).count()) > 0 || (await page.getByRole('heading', { level: 2 }).count()) > 1, 'the Pull picker lists exercise families');
await page.waitForTimeout(200);
await shot('cali-picker-pull');
await page.getByLabel('Search exercises').fill('ring');
await until(async () => (await page.getByText(/Needs gymnastic rings/).count()) > 0, 'a search shows ring exercises too, greyed with "Needs gymnastic rings"');
await page.getByLabel('Search exercises').fill('');
await page.getByRole('button', { name: 'Everything', exact: true }).click();
const openAll = async () => { const closed = page.locator('h2 button[aria-expanded="false"]'); for (let i = 0; i < 30 && (await closed.count()) > 0; i++) await closed.first().click(); };
await openAll();
ok((await page.getByText(/^Needs /).count()) === 0, 'Only what I have (on at first) leaves out what you cannot do');
await page.getByRole('button', { name: 'Only what I have' }).click();
await openAll();
await until(async () => (await page.getByText(/^Needs /).count()) > 0, 'turned off, the rest shows greyed with what it needs');
await page.getByRole('button', { name: 'Only what I have' }).click();
await page.getByLabel('Search exercises').fill('Bench press');
await until(async () => (await page.getByRole('heading', { name: /Gym exercises/ }).count()) === 1, 'search reaches gym exercises, in their own group');
await page.getByLabel('Search exercises').fill('');
await page.getByLabel('Search exercises').fill('push-up');
await page.getByRole('button', { name: 'About Push-Up', exact: true }).first().click();
await page.getByTestId('cali-info').waitFor();
ok(/Coaching/.test((await page.getByTestId('cali-info').textContent()) ?? ''), 'the info sheet shows coaching, mistakes and needs in calisthenics mode');
await page.waitForTimeout(250);
await shot('cali-info-sheet');
await page.keyboard.press('Escape');
await page.getByLabel('Search exercises').fill('Towel tuck row');
await page.getByRole('button', { name: /Add “Towel tuck row” as a new exercise/ }).click();
await page.getByTestId('discipline').waitFor();
ok((await page.getByTestId('discipline').getByRole('button', { name: 'Calisthenics' }).getAttribute('aria-pressed')) === 'true' && (await page.getByTestId('family').count()) === 1, 'the custom form from calisthenics defaults to Calisthenics and asks for a family');
await page.getByTestId('family').getByRole('button', { name: 'Rows', exact: true }).click();
await page.getByTestId('needs').getByRole('button', { name: 'Sliders or a towel' }).click();
await page.waitForTimeout(150);
await shot('cali-exercise-form');
await page.goBack();

await page.goto(base + '/settings/calisthenics');
ok(((await page.getByTestId('cali-safety').textContent()) ?? '').startsWith('This app suggests exercises and targets from the numbers you log. It is not medical advice.'), 'Calisthenics settings show the safety note word for word');
await shot('cali-settings');
await page.getByRole('link', { name: /^Glossary/ }).click();
await page.getByLabel('Search the glossary').fill('tuck');
await until(async () => (await page.getByTestId('glossary').locator('dt').count()) >= 1, 'the glossary searches');
await shot('cali-glossary');

// The new screens at 360 px wide
await page.setViewportSize({ width: 360, height: 780 });
for (const [path, name] of [['/', 'cali-home-360'], ['/cali/start/pull', 'cali-picker-360'], ['/settings/kit', 'cali-kit-360']]) {
  await page.goto(base + path);
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360), `${path} fits 360 px with no sideways scroll`);
  await shot(name);
}
await page.setViewportSize({ width: 390, height: 844 });

// ---- C1b: a calisthenics workout — logger, form broke, hold timer, swap, Too hard, summary, History ----
await page.goto(root);
await page.getByTestId('focus-discs').waitFor();
await page.getByRole('button', { name: 'Start a Pull calisthenics workout' }).click();
await page.waitForURL(/\/cali\/start\/pull$/);
const tick = async (query, name) => {
  await page.getByLabel('Search exercises').fill(query);
  const row = page.locator('li button[aria-pressed]', { hasText: name }).first();
  await row.click();
  await until(async () => (await row.getAttribute('aria-pressed')) === 'true', `ticked ${query}`);
};
await tick('Pull-Up', /^Pull-Up(?!s)/);
await tick('Negative', /^Negative Pull-Up/);
await tick('hollow', /^Hollow Body Hold/);
await page.getByRole('button', { name: 'Start workout · 3 exercises' }).click();
await page.waitForURL(/\/session\/[^/]+$/);
await page.getByRole('heading', { name: 'Pull · Calisthenics' }).waitFor();
await until(async () => (await page.getByRole('button', { name: 'Too easy' }).count()) === 3 && (await page.getByRole('button', { name: 'Machine taken? Swap' }).count()) === 0, 'calisthenics workout: Pull · Calisthenics, Too easy / Too hard / Swap on each card');
await shot('cali-session');

// Negative pull-ups: 3 sets, the second with Form broke down (CA-7: one tap per set)
await page.getByRole('link', { name: /Negative Pull-Up/ }).click();
await page.getByTestId('cali-step-buttons').waitFor();
await until(async () => page.getByRole('button', { name: /Log set 1/ }).isEnabled(), 'the calisthenics logger is ready to log at once');
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).waitFor();
await page.getByRole('switch', { name: /Form broke down/ }).click();
await page.getByText("This set won't count towards moving up.").waitFor();
await page.getByRole('button', { name: /Log set 2/ }).click();
await page.getByRole('button', { name: /Log set 3/ }).click();
await page.getByRole('button', { name: /Log set 4/ }).waitFor();
await until(async () => (await page.getByText('form broke', { exact: true }).count()) === 1, 'three sets logged with three taps, one marked "form broke"');
ok((await page.getByRole('switch', { name: /Form broke down/ }).getAttribute('aria-checked')) === 'false', 'Form broke down turns itself off after the set');
await shot('cali-logger');
await page.getByRole('button', { name: 'Done · next exercise' }).click();
await page.getByRole('dialog', { name: 'Where did you feel it?' }).waitFor();
await page.getByRole('button', { name: 'Looks right' }).click();

// Hollow hold with the hold timer (CA-8): count-in, Stop keeps the seconds, then Log logs straight away
await page.getByTestId('open-hold-timer').waitFor();
await page.getByTestId('open-hold-timer').click();
await page.getByTestId('hold-timer').getByRole('button', { name: 'Start' }).click();
await page.getByTestId('hold-timer').getByText('Get ready').waitFor();
ok(true, 'the hold timer counts in first');
await page.getByTestId('hold-timer').getByText('Holding').waitFor({ timeout: 6000 });
await page.waitForTimeout(2300);
await shot('cali-hold-timer');
await page.getByTestId('hold-timer').getByRole('button', { name: 'Stop' }).click();
await page.getByTestId('hold-timer').waitFor({ state: 'detached' });
let held = 0;
await until(async () => { held = Number(await page.getByLabel('Seconds', { exact: true }).inputValue()); return held >= 2 && held <= 4; }, 'Stop puts the seconds held into the draft');
await page.getByRole('button', { name: /Log set 1/ }).click();
await page.getByRole('button', { name: /Log set 2/ }).waitFor();
await page.getByTestId('open-hold-timer').click();
await page.getByTestId('hold-timer').getByRole('button', { name: 'Start' }).click();
await page.getByTestId('hold-timer').getByText('Holding').waitFor({ timeout: 6000 });
await page.waitForTimeout(1200);
await page.getByTestId('hold-timer').getByRole('button', { name: 'Log' }).click();
await page.getByRole('button', { name: /Log set 3/ }).waitFor();
ok(true, 'Log in the hold timer logs the set in one tap');

// Swap on the hollow hold (sets logged: the swap goes in after it)
await page.getByTestId('cali-step-buttons').getByRole('button', { name: 'Swap' }).click();
await page.getByRole('dialog', { name: 'Swap' }).waitFor();
const swapCount = await page.getByRole('dialog').locator('li').count();
ok(swapCount >= 1 && swapCount <= 3, `the calisthenics swap offers ${swapCount} exercises from the same family`);
await page.waitForTimeout(300);
await shot('cali-swap');
await page.getByRole('dialog').locator('li button').first().click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.getByRole('button', { name: /Log set 1/ }).waitFor();
ok(true, 'swapping opens the new exercise');

// Too hard on pull-ups (no sets yet: replaced in place)
await page.getByRole('button', { name: 'Back' }).click();
await page.getByRole('heading', { name: 'Pull · Calisthenics' }).waitFor();
const pullCard = page.locator('li', { has: page.getByRole('link', { name: /^Pull-Up/ }) });
await pullCard.getByRole('button', { name: 'Too hard' }).click();
await page.getByTestId('step-switch').waitFor();
await page.waitForTimeout(300);
await shot('cali-too-hard');
const easierName = (await page.getByTestId('step-switch').locator('p.font-semibold').nth(1).textContent())?.trim();
await page.getByRole('button', { name: 'Switch' }).click();
await page.getByTestId('step-switch').waitFor({ state: 'detached' });
await until(async () => (await page.getByRole('link', { name: /^Pull-Up/ }).count()) === 0 && (await page.getByRole('link', { name: new RegExp(`^${easierName}`) }).count()) === 1, `Too hard replaced pull-ups with ${easierName}`);

await page.getByRole('button', { name: 'Finish workout' }).click();
await page.getByRole('heading', { name: 'Workout saved' }).waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
const tiles = (await page.getByTestId('summary-tiles').textContent()) ?? '';
ok(/Hold time/.test(tiles) && !/Volume/.test(tiles), 'calisthenics summary: hold time tile, no bodyweight volume');
ok((await page.getByText('form broke').count()) === 1, 'the summary shows the set where form broke');
await shot('cali-summary');

await page.goto(base + '/history');
await page.getByTestId('history-chips').waitFor();
const allRows = await page.locator('main li, ul li').count();
await page.getByTestId('history-chips').getByRole('radio', { name: 'Calisthenics' }).click();
await until(async () => (await page.getByText(/Pull · Calisthenics ·/).count()) === 1 && (await page.locator('ul li').count()) < allRows, 'History: All · Gym · Calisthenics chips, Calisthenics shows only calisthenics');
await shot('cali-history');
await page.setViewportSize({ width: 360, height: 780 });
await page.getByText(/Pull · Calisthenics ·/).click();
await page.getByRole('heading', { name: 'Pull · Calisthenics' }).waitFor();
ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360), 'the calisthenics summary fits 360 px');
await shot('cali-summary-360');
await page.setViewportSize({ width: 390, height: 844 });

// ---- C2a: ladders and prescriptions — new step, move up, Why?, switch, transition ----
try {
  const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);
  const day = (d) => d.toISOString().slice(0, 10);
  const d3 = daysAgo(3);
  await plant({
    sessions: [{ id: 'c2-s1', day: 'cali', caliFocus: 'push', startedAt: d3.toISOString(), endedAt: new Date(d3.getTime() + 1_800_000).toISOString(), status: 'finished', isDeload: false }],
    entries: [{ id: 'c2-e1', sessionId: 'c2-s1', exerciseId: 'push_up', order: 0, date: day(d3) }],
    sets: [0, 1, 2].map((i) => ({ id: `c2-p${i}`, entryId: 'c2-e1', order: i, type: 'working', typeSource: 'auto', weightKg: null, reps: 15, completedAt: new Date(d3.getTime() + (i + 1) * 120_000).toISOString() })),
  });
  const startPush = async (query, name) => {
    await page.goto(root);
    await page.getByTestId('focus-discs').waitFor();
    await page.getByRole('button', { name: 'Start a Push calisthenics workout' }).click();
    await page.waitForURL(/\/cali\/start\/push$/);
    await tick(query, name);
    await page.getByRole('button', { name: 'Start workout · 1 exercise' }).click();
    await page.waitForURL(/\/session\/[^/]+$/);
    await page.getByRole('heading', { name: 'Push · Calisthenics' }).waitFor();
  };
  const logSets = async (values) => {
    for (const [i, v] of values.entries()) {
      await page.getByLabel('Reps', { exact: true }).fill(String(v));
      await page.getByLabel('Reps', { exact: true }).blur();
      await page.getByRole('button', { name: new RegExp(`Log set ${i + 1}`) }).click();
      await page.getByRole('button', { name: new RegExp(`Log set ${i + 2}`) }).waitFor();
    }
  };
  const finish = async () => {
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('heading', { name: 'Push · Calisthenics' }).waitFor();
    // Wait for the sets to show: a Finish tapped before they load counts 0 sets (known issue, PROGRESS.md).
    await page.getByText(/In progress · .* · [1-9]\d* sets?$/).waitFor();
    await page.getByRole('button', { name: 'Finish workout' }).click();
    await page.getByRole('heading', { name: 'Workout saved' }).waitFor();
    await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  };

  // 1. The second clean 3 × 15 graduates push-ups: the summary says New step and the ladder line says step done.
  await startPush('Push-Up', /^Push-Up(?!s)/);
  await until(async () => (await page.getByTestId('card-target').count()) === 1, 'the workout card shows the step badge and today\'s target');
  ok(/Step \d+ of \d+/.test((await page.locator('li', { has: page.getByRole('link', { name: /^Push-Up/ }) }).textContent()) ?? ''), 'the card shows "Step N of M"');
  await page.getByRole('link', { name: /^Push-Up/ }).click();
  await page.getByTestId('cali-target-card').waitFor();
  ok(true, 'the logger shows the target card in place of last time');
  await shot('c2-logger-target');
  await logSets([15, 15, 15]);
  await finish();
  await until(async () => /New step: /.test((await page.getByTestId('record-badges').textContent().catch(() => '')) ?? ''), 'the summary shows a New step record when push-ups graduate');
  ok(/Push-up ladder: .*(step done|step \d+ done)/i.test((await page.getByTestId('ladder-progress').textContent()) ?? ''), 'the Ladders section says the step is done');
  ok((await page.getByTestId('next-line').count()) >= 1, 'the summary says what next time looks like');
  await shot('c2-summary-new-step');

  // 2. Next push workout: the target says move up, Why? explains, and Switch puts diamond push-ups in today.
  await startPush('Push-Up', /^Push-Up(?!s)/);
  await until(async () => /^Next step: /.test((await page.getByTestId('card-target').textContent()) ?? ''), 'the card names the next step: "Next step: close-grip (diamond) push-ups · …"');
  await shot('c2-session-move-up');
  await page.getByRole('link', { name: /^Push-Up/ }).click();
  await until(async () => (await page.getByTestId('cali-target-card').getAttribute('data-rule')) === 'C1', 'after graduating, the target card says you are ready to move up');
  await page.getByTestId('cali-target-card').getByRole('button', { name: 'Why?' }).click();
  await page.getByTestId('why-lines').waitFor();
  ok((await page.getByTestId('why-lines').locator('li').count()) >= 1, 'Why? lists the reasons');
  await page.waitForTimeout(300);
  await shot('c2-why');
  await page.keyboard.press('Escape');
  await page.getByTestId('why-lines').waitFor({ state: 'detached' });
  await page.getByTestId('target-switch').click();
  await until(async () => (await page.getByRole('heading', { name: /Diamond\) Push-Up/ }).count()) >= 1, 'Switch opens the harder step in the logger');
  await until(async () => (await page.getByTestId('cali-target-card').getAttribute('data-rule')) === 'CALIBRATE', 'a new step starts with a first-time target');
  await shot('c2-logger-new-step');
  await logSets([3, 3]);
  await finish();
  await page.getByTestId('started-step').waitFor();
  ok(true, 'the summary says you started a new step');

  // 3. Below the range on the new step: the next workout mixes old and new (logic 14.2).
  await startPush('Diamond', /^Close-Grip \(Diamond\) Push-Up/);
  await until(async () => (await page.getByTestId('card-transition').count()) === 2, 'diamond push-ups below range bring a linked "Finish with" push-ups entry');
  ok(/Finish with: push-ups × 15/.test((await page.getByTestId('card-transition').first().textContent()) ?? ''), 'the card reads "Finish with: push-ups × 15"');
  await shot('c2-session-transition');
  await page.setViewportSize({ width: 360, height: 780 });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360), 'the transition workout fits 360 px');
  await page.getByRole('link', { name: /^Close-Grip \(Diamond\) Push-Up/ }).click();
  await page.getByTestId('cali-target-card').waitFor();
  ok((await page.getByTestId('cali-target-card').getAttribute('data-rule')) === 'TRANSITION', 'the diamond push-up target is the transition one');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360), 'the logger with a target fits 360 px');
  await shot('c2-logger-transition-360');
  await page.setViewportSize({ width: 390, height: 844 });
} catch (e) { await shot('FAIL'); console.log('FAILPAGE', page.url(), (await page.locator('body').innerText()).slice(0, 1200)); throw e; }

// ---- C2b: ladders strip, ladder page and chart, skill tree, picker Ladders scope, info sheet, Put it on a ladder ----
try {
  // Close the transition workout left open above, so new ones can start.
  const discardOpen = async () => {
    await page.goto(root);
    await page.getByTestId('focus-discs').waitFor();
    const resume = page.getByText('Workout in progress');
    if (!(await resume.waitFor({ timeout: 2500 }).then(() => true, () => false))) return;
    await resume.click();
    await page.getByText(/In progress · /).waitFor();
    await page.getByRole('button', { name: 'Finish workout' }).click();
    await page.getByRole('button', { name: 'Discard workout' }).click();
    await page.waitForURL((u) => !/\/session\//.test(u.pathname));
  };
  await discardOpen();

  // Home: the strip, most recent first; a chip opens the ladder page.
  await page.goto(root);
  await page.getByTestId('ladders-strip').waitFor();
  const chips = page.getByTestId('ladder-chip');
  await until(async () => (await chips.count()) >= 2, 'Home shows a Ladders strip with the ladders you trained lately');
  ok(/Push-up/.test((await chips.first().textContent()) ?? ''), 'the most recently trained ladder comes first');
  await page.getByTestId('ladders-strip').scrollIntoViewIfNeeded();
  await shot('c2b-home-strip');
  await chips.first().click();
  await page.waitForURL(/\/cali\/ladder\/push_up_ladder$/);
  await page.getByTestId('ladder-level').waitFor();
  ok(/Step \d+ of 8/.test((await page.getByTestId('ladder-level').textContent()) ?? ''), 'the ladder page says "Step N of 8" and how far along you are');
  await until(async () => (await page.getByTestId('ladder-chart').locator('svg .recharts-line').count()) >= 1, 'the ladder chart draws your line');
  ok((await page.getByTestId('ladder-steps').locator('li[data-state="done"]').count()) >= 1, 'the finished push-up step is marked Done with its date');
  ok((await page.getByTestId('current-recent').count()) === 1, 'the current step shows its last sessions');
  await page.waitForTimeout(300);
  await shot('c2b-ladder-page');

  // Info sheet: on a ladder, the standard, and Harder opens the next step in the same sheet.
  await page.getByTestId('ladder-steps').getByRole('button', { name: 'Push-Up', exact: true }).click();
  await page.getByTestId('on-ladder').waitFor();
  ok(/3 sets of 15 clean reps, in 2 sessions/.test((await page.getByTestId('standard').textContent()) ?? ''), 'the info sheet gives the standard to move up');
  await page.getByTestId('on-ladder').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await shot('c2b-info-ladder');
  await page.getByTestId('on-ladder').getByRole('button', { name: /^Harder:/ }).click();
  await until(async () => (await page.getByRole('dialog').getByRole('heading', { name: /Diamond/ }).count()) === 1, 'Harder shows the next step in the same sheet');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  // The skill tree: lanes, advanced collapsed, list view.
  await page.getByRole('link', { name: 'All ladders' }).click();
  await page.waitForURL(/\/cali\/skills$/);
  await page.getByTestId('skill-tree').waitFor();
  ok((await page.getByTestId('lane').count()) === 14, 'the skill tree shows the 14 ladders as lanes, advanced ones put away');
  ok((await page.locator('[data-testid="lane"][data-ladder="push_up_ladder"] [data-state="current"], [data-testid="lane"][data-ladder="push_up_ladder"] [data-state="done"]').count()) >= 1, 'your step on the push-up lane is marked');
  await shot('c2b-skill-tree');
  await page.getByTestId('advanced-toggle').click();
  await until(async () => (await page.getByTestId('lane').count()) === 19, 'Advanced skills (5) opens the rest, each with what to manage first');
  await page.getByRole('radio', { name: 'List' }).click();
  await until(async () => (await page.getByTestId('ladder-row').count()) === 19, 'the List view shows the same ladders as a plain list');
  await page.setViewportSize({ width: 360, height: 780 });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360), 'the skill tree list fits 360 px');
  await shot('c2b-skill-list-360');
  await page.setViewportSize({ width: 390, height: 844 });

  // Set my step on the pull-up ladder.
  await page.goto(base + '/cali/ladder/pull_up_ladder');
  await page.getByRole('button', { name: 'Set my step' }).click();
  await page.getByTestId('set-step-list').getByRole('button', { name: /Negative Pull-Up/ }).click();
  await page.getByRole('alertdialog').getByText('Your targets will start at the bottom of its range.').waitFor();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Set my step' }).click();
  await until(async () => /Negative Pull-Up/.test((await page.getByTestId('ladder-level').textContent()) ?? ''), 'Set my step makes it your step');

  // Picker: step lines on rows, and the Ladders scope adds a ladder's working step.
  await page.goto(root);
  await page.getByRole('button', { name: 'Start a Pull calisthenics workout' }).click();
  await page.waitForURL(/\/cali\/start\/pull$/);
  await page.getByRole('button', { name: /^Pull-ups \(\d+\)/ }).click();
  await until(async () => /Pull-up · Step \d of 9 · Your step/.test((await page.getByTestId('row-step').allTextContents()).join('|')), 'picker rows say "Pull-up · Step 2 of 9 · Your step", in ladder order');
  await shot('c2b-picker-steps');
  await page.getByRole('button', { name: 'Ladders', exact: true }).click();
  await page.getByTestId('ladder-scope').waitFor();
  const pullRow = page.getByTestId('ladder-scope').locator('li', { hasText: 'Pull-up ladder' });
  ok(/Negative Pull-Up/.test((await pullRow.textContent()) ?? ''), 'the Ladders scope shows each ladder with your step');
  await shot('c2b-picker-ladders');
  await pullRow.locator('button[aria-pressed]').click();
  await page.getByRole('button', { name: 'Start workout · 1 exercise' }).click();
  await page.waitForURL(/\/session\/[^/]+$/);
  await until(async () => (await page.getByRole('link', { name: /^Negative Pull-Up/ }).count()) === 1, 'ticking a ladder adds its working step');
  await discardOpen();

  // Put it on a ladder: your own exercise between push-ups and diamond push-ups.
  await page.goto(base + '/exercise/new?mode=cali&focus=push&name=Ring%20push-up');
  await page.getByTestId('family').getByRole('button', { name: 'Push-ups', exact: true }).click();
  await page.getByTestId('ladder-place').waitFor();
  await page.getByTestId('ladder-place').getByRole('button', { name: 'Push-up ladder' }).click();
  await page.getByTestId('ladder-place').getByRole('button', { name: /^After step 3: Push-Up$/ }).click();
  await page.locator('.bm .hit[data-region="chest_lower"][data-side="l"]').click({ force: true });
  await page.getByTestId('ladder-place').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await shot('c2b-put-on-ladder');
  await page.getByRole('button', { name: 'Save exercise' }).click();
  await page.waitForURL((u) => !/\/exercise\/new/.test(u.pathname));
  await page.goto(base + '/cali/ladder/push_up_ladder');
  await page.getByTestId('your-edits').waitFor();
  ok((await page.getByTestId('ladder-steps').locator(':scope > li').count()) === 9 && /Ring push-up/.test((await page.getByTestId('ladder-steps').locator(':scope > li').nth(3).textContent()) ?? ''), 'your exercise sits on the ladder as step 4, after push-ups');
  await page.getByTestId('your-edits').getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await until(async () => (await page.getByTestId('ladder-steps').locator(':scope > li').count()) === 8 && (await page.getByTestId('your-edits').count()) === 0, 'Remove takes it off the ladder again');
} catch (e) { await shot('FAIL'); console.log('FAILPAGE', page.url(), (await page.locator('body').innerText()).slice(0, 1200)); throw e; }

// ---- C3a: the level test on a fresh profile (kit: pull-up bar, floor, wall) → results with Move up ----
{
  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
  await fresh.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => ({ release: async () => {}, addEventListener() {} }) } });
  });
  const p3 = await fresh.newPage();
  p3.on('console', (m) => m.type() === 'error' && problems.push(`test: console: ${m.text()}`));
  p3.on('pageerror', (e) => problems.push('test: ' + e.message));
  const s3 = async (name) => p3.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-${name}.png` });
  const until3 = async (fn, msg) => {
    for (let i = 0; i < 40; i++) {
      if (await fn()) return ok(true, msg);
      await p3.waitForTimeout(100);
    }
    throw new Error(`CHECK FAILED: ${msg}`);
  };
  try {
    await skipWelcome(p3);
    await p3.goto(base + '/settings');
    await p3.getByRole('radiogroup', { name: 'Training mode' }).getByRole('radio', { name: 'Calisthenics' }).click();
    await p3.getByRole('link', { name: /^My equipment/ }).waitFor(); // saved
    await p3.goto(base + '/settings/kit');
    await p3.getByRole('switch', { name: /^Pull-up bar/ }).click();
    await until3(async () => (await p3.getByRole('switch', { name: /^Pull-up bar/ }).getAttribute('aria-checked')) === 'true', 'test kit: pull-up bar, floor and wall');
    // An earlier push workout on incline push-ups, so the test can suggest a harder step.
    const yday = new Date(Date.now() - 86_400_000);
    const d = yday.toISOString().slice(0, 10);
    await p3.evaluate((r) => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['sessions', 'entries', 'sets'], 'readwrite');
        tx.objectStore('sessions').put(r.session);
        tx.objectStore('entries').put(r.entry);
        for (const s of r.sets) tx.objectStore('sets').put(s);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }), {
      session: { id: 'c3-push', day: 'cali', caliFocus: 'push', startedAt: yday.toISOString(), endedAt: yday.toISOString(), status: 'finished', isDeload: false },
      entry: { id: 'c3-push-e', sessionId: 'c3-push', exerciseId: 'incline_push_up', order: 0, date: d },
      sets: [0, 1, 2].map((i) => ({ id: `c3-push-s${i}`, entryId: 'c3-push-e', order: i, type: 'working', typeSource: 'manual', weightKg: null, reps: 10, completedAt: yday.toISOString() })),
    });

    // C3b: before a first test, Home offers it and the Tests tab is empty with the same offer.
    await p3.goto(base + '/progress/tests');
    await p3.getByTestId('tests-empty').waitFor();
    ok((await p3.getByRole('tab', { name: 'Tests' }).count()) === 1, 'Progress has a Tests tab once calisthenics has been used');
    await s3('c3b-tests-empty');
    await p3.goto(root);
    await understand(p3);
    await p3.getByTestId('test-card').waitFor();
    ok(/Take the level test/.test(await p3.getByTestId('test-card').innerText()), 'Home offers the level test before a first test');
    await p3.getByTestId('test-card').scrollIntoViewIfNeeded();
    await s3('c3b-home-first-test');

    // Intro: the tests your kit allows, optional ones unticked.
    await p3.getByTestId('test-card').click();
    await p3.waitForURL(/\/cali\/test$/);
    await p3.getByTestId('intro-tests').waitFor();
    const intro = await p3.getByTestId('intro-tests').locator(':scope > li').allTextContents();
    ok(intro.length === 7 && /Dead hang/.test(intro[0]) && /pull-ups/.test(intro[1]) && /push-ups/.test(intro[2]) && /squat/.test(intro[3]) && /Hollow/.test(intro[4]), 'the intro lists the tests for your kit in test order');
    ok((await p3.getByRole('checkbox', { name: /Wall handstand/ }).getAttribute('aria-checked')) === 'false', 'goal-led skill tests start unticked');
    ok((await p3.getByText('About 15–20 minutes').count()) >= 1 || /About 15–20 minutes/.test(await p3.locator('body').innerText()), 'the intro says about 15–20 minutes');
    await s3('c3-test-intro');
    await p3.getByRole('button', { name: 'Start test' }).click();

    // Warm-up, with the Skip question.
    await p3.getByTestId('test-warmup').waitFor();
    ok(/\/cali\/test\/run\//.test(p3.url()), 'Start test opens the test flow');
    await s3('c3-test-warmup');
    await p3.getByRole('button', { name: 'Skip warm-up' }).click();
    await p3.getByText('Sure? A warm-up makes your result more accurate and safer.').waitFor();
    ok(true, 'Skip warm-up asks "Sure? A warm-up makes your result more accurate and safer."');
    await p3.getByRole('alertdialog').getByRole('button', { name: 'Skip warm-up' }).click();

    // 1. Dead hang: the hold timer counting up; Stop saves.
    await p3.locator('[data-test="t_dead_hang"]').waitFor();
    ok((await p3.getByText('Test 1 of 5').count()) === 1, 'test 1 of 5: dead hang first');
    await s3('c3-test-hang');
    await p3.getByRole('button', { name: 'Start the timer' }).click();
    await p3.getByTestId('hold-timer').getByRole('button', { name: 'Start' }).click();
    await p3.waitForTimeout(37_500); // 3 s count-in, then about 34 s: over the 30 s that places negatives
    await p3.getByTestId('hold-timer').getByRole('button', { name: 'Stop' }).click();
    await p3.getByTestId('test-rest').waitFor();
    ok(/^[23]:\d\d$/.test((await p3.getByRole('timer').textContent()) ?? ''), 'after a test, a 3-minute rest counts down');
    await s3('c3-test-rest');
    await p3.getByRole('button', { name: 'Skip rest' }).click();

    // 2. Pull-ups: 0 is a result.
    await p3.locator('[data-test="t_pull_up"]').waitFor();
    await p3.getByRole('button', { name: 'Save 0' }).click();
    await p3.getByTestId('test-rest').waitFor();

    // Leave mid-test: the resume card brings you back to the next test.
    await p3.goto(root);
    await p3.getByText('Workout in progress').click();
    await p3.locator('[data-test="t_push_up"]').waitFor();
    ok(true, 'leaving mid-test and resuming opens the next test (push-ups)');

    // 3. Push-ups: the big +1 counter.
    for (let i = 0; i < 9; i++) await p3.getByRole('button', { name: 'Add one rep' }).click();
    ok((await p3.getByTestId('count').textContent()) === '9', 'the +1 counter counts to 9');
    const plus = await p3.getByRole('button', { name: 'Add one rep' }).boundingBox();
    const big = await p3.getByTestId('count').boundingBox();
    ok(plus.height >= 140 && plus.width >= 340 && big.height >= 80, 'the +1 button is large and the count readable at arm\'s length');
    await s3('c3-test-counter');
    await p3.getByRole('button', { name: 'Save 9' }).click();
    await p3.getByRole('button', { name: 'Skip rest' }).click();

    // 4. Squat: the step list; steps you lack kit for are locked.
    await p3.getByTestId('step-choice').waitFor();
    ok((await p3.getByTestId('step-choice').getByRole('radio', { disabled: true }).count()) >= 1, 'steps that need kit you lack are locked');
    await p3.getByRole('radio', { name: /Bodyweight Split Squat: 5 each side/ }).click();
    await s3('c3-test-squat');
    await p3.getByRole('button', { name: /^Save: Bodyweight Split Squat/ }).click();
    await p3.getByRole('button', { name: 'Skip rest' }).click();

    // 5. Hollow hold: type the time.
    await p3.locator('[data-test="t_hollow"]').waitFor();
    await p3.getByRole('button', { name: 'Type the time instead' }).click();
    await p3.getByTestId('typed-number').fill('20');
    await p3.getByRole('button', { name: 'Save', exact: true }).click();

    // Results: radar, lines, training level, starting steps with Move up.
    await p3.waitForURL(/\/cali\/test\/[^/]+$/);
    await p3.getByTestId('radar').waitFor();
    const profile = await p3.getByTestId('profile-list').innerText();
    ok(/Push\s+2, Building/.test(profile) && /Pull\s+2, Building/.test(profile) && /Legs\s+2, Building/.test(profile) && /Core\s+2, Building/.test(profile) && /Skills\s+Not tested/.test(profile), 'CA-17: profile push 2, pull 2, legs 2, core 2 as text beside the radar');
    const lines = await p3.getByTestId('test-lines').innerText();
    ok(/Push-ups: 9, level 2/.test(lines) && /Pull-ups: 0, level 1/.test(lines) && /Hollow hold: 20 s, level 2/.test(lines), 'each test shows its result and level');
    ok(/Training level: Beginner/.test(await p3.getByTestId('training-level').innerText()), 'training level: beginner');
    await s3('c3-results-top');
    const pullRow = p3.locator('[data-testid="starting-step"][data-ladder="pull_up_ladder"]');
    ok(/negative pull-up/i.test(await pullRow.innerText()) && (await pullRow.getAttribute('data-action')) === 'start', 'pull-up ladder starts on negatives (hang 35 s ≥ 30 with no pull-ups)');
    const pushRow = p3.locator('[data-testid="starting-step"][data-ladder="push_up_ladder"]');
    ok((await pushRow.getAttribute('data-action')) === 'move_up', 'you logged incline push-ups; the test suggests push-ups: Move up');
    await pushRow.scrollIntoViewIfNeeded();
    await s3('c3-results-steps');
    await pushRow.getByRole('button', { name: 'Move up' }).click();
    await until3(async () => (await pushRow.getAttribute('data-action')) === 'same', 'Move up sets your step to push-ups');
    ok((await p3.getByTestId('starting-steps').getByRole('button').count()) === (await p3.locator('[data-testid="starting-step"][data-action="move_up"]').count()), 'only Move up is offered: nothing moves down (CA-18)');
    await p3.getByRole('button', { name: 'Done' }).click();
    await p3.waitForURL((u) => u.pathname === '/' || u.pathname.endsWith('/'));

    // History: the test is there as "Test", and opens its results.
    await p3.goto(base + '/history');
    const row = p3.getByRole('link', { name: /Test · Calisthenics/ });
    await row.waitFor();
    await row.click();
    await p3.getByTestId('radar').waitFor();
    ok(true, 'History lists the test and opens its results');

    // C3b: no card after a fresh test; the Tests tab; an older test moved back 30 days makes the retest due.
    await p3.goto(root);
    await p3.getByTestId('last-session').waitFor();
    await p3.waitForTimeout(300);
    ok((await p3.getByTestId('test-card').count()) === 0, 'no level test card on Home right after a test');
    const days = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
    const addTest = (id, when, pushUps, step) => p3.evaluate((r) => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['sessions', 'entries', 'sets'], 'readwrite');
        tx.objectStore('sessions').put({ id: r.id, day: 'cali', caliFocus: 'test', startedAt: r.when, endedAt: r.when, status: 'finished', isDeload: false });
        [['t_push_up', 'push_up', r.pushUps, 'push_up_ladder'], ['t_squat_step', r.step, 5, 'pistol_ladder']].forEach(([testId, exerciseId, reps, ladderId], i) => {
          const e = `${r.id}-e${i}`;
          tx.objectStore('entries').put({ id: e, sessionId: r.id, exerciseId, order: i, date: r.when.slice(0, 10), testId, ladderId });
          tx.objectStore('sets').put({ id: `${e}-s`, entryId: e, order: 0, type: 'working', typeSource: 'manual', weightKg: null, reps, completedAt: r.when });
        });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }), { id, when, pushUps, step });
    await addTest('c3b-a', days(70), 3, 'air_squat');
    await addTest('c3b-b', days(40), 6, 'bw_bulgarian_split_squat');
    await p3.goto(root);
    await p3.getByRole('link', { name: 'Progress' }).click();
    await p3.getByRole('tab', { name: 'Tests' }).click();
    await p3.getByTestId('tests-tab').waitFor();
    ok(p3.url().endsWith('/progress/tests'), 'the Tests tab is in the URL');
    ok((await p3.getByTestId('radar').count()) === 1 && (await p3.getByTestId('radar-before').count()) === 1, 'Tests tab: the latest radar with the test before as an outline');
    const push = await p3.locator('[data-testid="test-trend"][data-test="t_push_up"]').innerText();
    ok(/9\s·\slevel\s2/.test(push) && /before: 6\s·\slevel\s2/.test(push), 'Tests tab: a line per test with the latest result and the one before');
    ok((await p3.getByTestId('test-sessions').locator('li').count()) === 3, 'Tests tab: every test workout is listed');
    await s3('c3b-tests-tab');
    await p3.locator('[data-testid="test-trend"][data-test="t_squat_step"]').scrollIntoViewIfNeeded();
    await s3('c3b-tests-trends');
    await p3.setViewportSize({ width: 360, height: 740 });
    ok(await p3.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Tests tab: nothing spills sideways at 360 px');
    await s3('c3b-tests-360');
    await p3.setViewportSize({ width: 390, height: 844 });
    await p3.getByTestId('test-sessions').getByRole('link').last().click();
    await p3.getByTestId('radar').waitFor();
    await p3.getByRole('button', { name: 'Back' }).click();
    await p3.getByTestId('tests-tab').waitFor();
    ok(true, 'a test opened from the Tests tab goes back to it');

    // Retest due: today's test moved back 35 days.
    const id = new URL(await p3.getByTestId('test-sessions').getByRole('link').first().getAttribute('href'), root).pathname.split('/').pop();
    await p3.evaluate(([sid, when]) => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['sessions', 'entries'], 'readwrite');
        const sessions = tx.objectStore('sessions');
        sessions.get(sid).onsuccess = (e) => sessions.put({ ...e.target.result, startedAt: when, endedAt: when });
        tx.objectStore('entries').openCursor().onsuccess = (e) => {
          const c = e.target.result;
          if (!c) return;
          if (c.value.sessionId === sid) c.update({ ...c.value, date: when.slice(0, 10) });
          c.continue();
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }), [id, days(35)]);
    await p3.goto(root);
    await p3.locator('[data-testid="suggestion"][data-rule="C7"]').waitFor();
    ok(/Time to retest/.test(await p3.locator('[data-testid="suggestion"][data-rule="C7"]').innerText()), 'Home: the retest card 35 days after the last test');
    await p3.locator('[data-testid="suggestion"][data-rule="C7"]').scrollIntoViewIfNeeded();
    await s3('c3b-home-retest');
    await p3.goto(base + '/settings/calisthenics');
    await p3.getByRole('radiogroup', { name: 'Retest reminder' }).getByRole('radio', { name: 'Off' }).click();
    await until3(async () => (await p3.getByRole('radio', { name: 'Off' }).getAttribute('aria-checked')) === 'true', 'Calisthenics settings: the retest reminder can be turned off');
    await p3.getByRole('radiogroup', { name: 'Retest reminder' }).scrollIntoViewIfNeeded();
    await s3('c3b-settings-retest');
    await p3.goto(root);
    await p3.getByTestId('last-session').waitFor();
    await p3.waitForTimeout(300);
    ok((await p3.locator('[data-testid="suggestion"][data-rule="C7"]').count()) === 0, 'with the reminder off, no retest card');

    // Gym mode: Progress looks as it did before calisthenics.
    await p3.goto(base + '/settings');
    await p3.getByRole('radiogroup', { name: 'Training mode' }).getByRole('radio', { name: 'Gym' }).click();
    await p3.getByRole('link', { name: /^My equipment/ }).waitFor({ state: 'detached' }); // saved
    await p3.goto(base + '/progress/exercises');
    await p3.getByRole('tab', { name: 'Feed' }).waitFor();
    await p3.waitForTimeout(300);
    ok((await p3.getByRole('tab', { name: 'Tests' }).count()) === 0, 'Gym mode: no Tests tab');
  } catch (e) { await s3('FAIL'); console.log('FAILPAGE', p3.url(), (await p3.locator('body').innerText()).slice(0, 1200)); throw e; }
  await fresh.close();
}

// ---- C4a: make a plan on a fresh profile (kit: pull-up bar, floor, wall) → Next up → pair → finish → next session, plan screen ----
{
  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
  await fresh.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => ({ release: async () => {}, addEventListener() {} }) } });
  });
  const p4 = await fresh.newPage();
  p4.on('console', (m) => m.type() === 'error' && problems.push(`plan: console: ${m.text()}`));
  p4.on('pageerror', (e) => problems.push('plan: ' + e.message));
  const s4 = async (name, fullPage = false) => { await p4.waitForTimeout(250); await p4.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-${name}.png`, fullPage }); };
  const until4 = async (fn, msg) => {
    for (let i = 0; i < 40; i++) {
      if (await fn()) return ok(true, msg);
      await p4.waitForTimeout(100);
    }
    throw new Error(`CHECK FAILED: ${msg}`);
  };
  const narrow = async (name, what) => {
    await p4.setViewportSize({ width: 360, height: 740 });
    ok(await p4.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${what}: nothing spills sideways at 360 px`);
    await s4(name, true);
    await p4.setViewportSize({ width: 390, height: 844 });
  };
  try {
    await skipWelcome(p4);
    await p4.goto(base + '/settings');
    await p4.getByRole('radiogroup', { name: 'Training mode' }).getByRole('radio', { name: 'Calisthenics' }).click();
    await p4.getByRole('link', { name: /^My equipment/ }).waitFor();
    await p4.goto(base + '/settings/kit');
    await p4.getByRole('switch', { name: /^Pull-up bar/ }).click();
    await until4(async () => (await p4.getByRole('switch', { name: /^Pull-up bar/ }).getAttribute('aria-checked')) === 'true', 'plan kit: pull-up bar, floor and wall');
    await p4.goto(base + '/cali/plan');
    await p4.getByTestId('no-plan').waitFor();
    ok(true, 'without a plan, the plan screen offers to make one');
    await p4.goto(root);
    await understand(p4);
    await p4.getByTestId('make-plan').waitFor();
    await s4('c4a-home-no-plan');

    // The wizard: goal, days and minutes, the plan (CA-16 without onboarding).
    await p4.getByTestId('make-plan').getByRole('link', { name: 'Make a plan' }).click();
    await p4.getByTestId('goals').waitFor();
    ok((await p4.getByTestId('goals').getByRole('radio').count()) === 11, 'the wizard lists the 11 goals');
    ok(await p4.getByRole('button', { name: 'Next' }).isDisabled(), 'Next waits for a goal');
    await until4(async () => /Needs a base first/.test(await p4.locator('[data-goal="front_lever"]').innerText()), 'front lever says it needs a base first');
    await p4.locator('[data-goal="muscle"]').click();
    await s4('c4a-wizard-goal');
    await narrow('c4a-wizard-goal-360', 'goal step');
    await p4.getByRole('button', { name: 'Next' }).click();
    await p4.getByRole('heading', { name: 'How often and how long?' }).waitFor();
    ok((await p4.getByRole('radiogroup', { name: 'Days a week' }).getByRole('radio', { name: '3' }).getAttribute('aria-checked')) === 'true' && (await p4.getByRole('radiogroup', { name: 'Minutes a session' }).getByRole('radio', { name: '45' }).getAttribute('aria-checked')) === 'true', 'defaults: 3 days, 45 minutes');
    await s4('c4a-wizard-days');
    await p4.getByRole('button', { name: 'See my plan' }).click();
    await p4.getByTestId('plan-result').waitFor();
    await until4(async () => (await p4.getByTestId('plan-session').count()) === 2, '3 days a week gives a plan with sessions A and B');
    const slots = await p4.getByTestId('plan-slot').allInnerTexts();
    ok(slots.some((t) => /pull-up|hang|scap/i.test(t)) && slots.every((t) => /\d × \d/.test(t)), 'every slot has an exercise and sets × range');
    ok((await p4.getByTestId('plan-result').getByRole('link', { name: 'Level test' }).count()) === 1, 'with no test yet, the result offers the level test');
    await s4('c4a-wizard-result', true);
    await narrow('c4a-wizard-result-360', 'plan result');
    // Change takes you to My equipment, and Back returns to the same answers.
    await p4.getByTestId('plan-result').getByRole('link', { name: 'Change' }).click();
    await p4.waitForURL(/\/settings\/kit$/);
    await p4.getByRole('switch', { name: /^Pull-up bar/ }).waitFor();
    await p4.getByRole('button', { name: 'Back' }).click();
    await p4.getByTestId('plan-result').waitFor();
    ok(/goal=muscle/.test(p4.url()) && /step=3/.test(p4.url()), 'Back from My equipment keeps your answers');
    await p4.getByRole('button', { name: 'Start using this plan' }).click();

    // Home: Next up.
    await p4.getByTestId('next-up').waitFor();
    ok(new URL(p4.url()).pathname === new URL(root).pathname, 'starting the plan goes Home');
    const firstName = await p4.getByTestId('next-up-name').innerText();
    ok(/Week 1 of 4/.test(await p4.getByTestId('next-up-status').innerText()) && /0 of 3 this week/.test(await p4.getByTestId('open-plan').innerText()), `Next up: ${firstName}, Week 1 of 4, 0 of 3 this week`);
    ok((await p4.getByTestId('make-plan').count()) === 0 && (await p4.getByTestId('train-freely').count()) === 1, 'the discs stay for training freely');
    await s4('c4a-home-next-up', true);
    await narrow('c4a-home-360', 'Home with a plan');
    await p4.getByRole('button', { name: 'Other session' }).click();
    await until4(async () => (await p4.getByTestId('other-sessions').getByRole('button').count()) === 2, 'Other session lists every session of the plan');
    await s4('c4a-other-session');
    await p4.keyboard.press('Escape');

    // Start: ready-made cards, pairs joined.
    await p4.getByTestId('next-up').getByRole('button', { name: 'Start', exact: true }).click();
    await p4.waitForURL(/\/session\/[^/]+$/);
    await p4.getByRole('heading', { name: firstName }).waitFor();
    const sessionUrl = p4.url();
    await until4(async () => (await p4.getByTestId('pair-label').allInnerTexts()).slice(0, 2).join() === 'A1,A2', 'the workout opens with the plan’s exercises; the first pair is A1 and A2');
    const alt = await p4.getByTestId('pair-line').first().innerText();
    ok(/^Alternate: A1, rest \d+ s, A2, rest \d+ s$/.test(alt), `the pair says how to alternate: ${alt}`);
    await s4('c4a-session', true);
    await narrow('c4a-session-360', 'plan workout');

    // Log the pair with "Next: A2" and back to A1.
    const first = p4.locator('[data-pair="first"]').first();
    await first.locator('a[href*="/log/"]').first().click();
    await p4.waitForURL(/\/log\//);
    const a1Url = p4.url();
    await until4(async () => p4.getByRole('button', { name: /Log set 1/ }).isEnabled(), 'A1 is ready to log');
    const logHere = async () => {
      const more = p4.getByRole('button', { name: /^Log set \d/ });
      const before = await more.innerText();
      await more.click();
      await until4(async () => (await more.innerText()) !== before, `${before.trim()}: logged`);
    };
    await logHere();
    await p4.getByTestId('next-in-pair').waitFor();
    ok(/^Next: A2 · /.test(await p4.getByTestId('next-in-pair').innerText()), 'after a set of A1 the logger offers A2');
    await s4('c4a-logger-next-a2');
    await p4.getByTestId('next-in-pair').click();
    await p4.waitForURL((u) => /\/log\//.test(u.pathname) && u.href !== a1Url);
    await until4(async () => p4.getByRole('button', { name: /Log set 1/ }).isEnabled(), 'A2 is ready to log');
    await logHere();
    await until4(async () => /^Next: A1 · /.test(await p4.getByTestId('next-in-pair').innerText()), 'after A2 it offers A1 again');
    await p4.getByTestId('next-in-pair').click();
    await p4.waitForURL(a1Url);
    ok(true, 'a pair alternates A1 → A2 → A1');

    // Starting another plan session while one is open asks you to finish first.
    await p4.goto(root);
    await p4.getByTestId('next-up').getByRole('button', { name: 'Start', exact: true }).click();
    await p4.getByRole('alertdialog', { name: 'Finish your open workout first' }).waitFor();
    ok(true, 'with a workout open, Start asks you to finish it first');
    await s4('c4a-home-blocked');

    // Finish: the summary names the next session; Home moves on.
    await p4.goto(sessionUrl);
    await until4(async () => /· 2 sets/.test(await p4.locator('header').first().innerText()), 'the workout has both sets');
    await p4.getByRole('button', { name: /^Finish/ }).first().click();
    await p4.getByRole('button', { name: 'Skip' }).click(); // body weight today
    await p4.getByTestId('summary-next-up').waitFor();
    const nextName = (await p4.getByTestId('summary-next-up').innerText()).replace(/^Next up:\s*/, '');
    ok(nextName !== firstName, `the summary names the next session: ${nextName}`);
    await s4('c4a-summary');
    await p4.goto(root);
    await until4(async () => (await p4.getByTestId('next-up-name').innerText()) === nextName && /1 of 3 this week/.test(await p4.getByTestId('open-plan').innerText()), 'CA-20: Home moves on to it, 1 of 3 this week');

    // The plan screen.
    await p4.getByTestId('open-plan').click();
    await p4.getByTestId('week-strip').waitFor();
    ok(/1 of 3 sessions done/.test(await p4.getByTestId('week-done').innerText()) && (await p4.getByTestId('plan-session').count()) === 2 && (await p4.getByTestId('block-bar').locator('[aria-current="step"]').count()) === 1, 'plan screen: this week, the block and every session');
    await s4('c4a-plan-screen', true);
    await narrow('c4a-plan-360', 'plan screen');
    await p4.getByRole('button', { name: 'Plan options' }).click();
    await p4.getByRole('button', { name: 'Archive this plan' }).click();
    await p4.getByRole('alertdialog', { name: 'Archive this plan?' }).waitFor();
    await s4('c4a-plan-archive');
    await p4.getByRole('button', { name: 'Cancel' }).click();

    // A stronger test result offers Update my plan.
    const now = new Date().toISOString();
    await p4.evaluate((when) => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['sessions', 'entries', 'sets'], 'readwrite');
        tx.objectStore('sessions').put({ id: 'c4a-test', day: 'cali', caliFocus: 'test', startedAt: when, endedAt: when, status: 'finished', isDeload: false });
        [['t_push_up', 'push_up', { reps: 17 }], ['t_pull_up', 'pull_up', { reps: 5 }], ['t_hollow', 'hollow_body_hold', { reps: 0, seconds: 30 }]].forEach(([testId, exerciseId, value], i) => {
          const e = `c4a-test-e${i}`;
          tx.objectStore('entries').put({ id: e, sessionId: 'c4a-test', exerciseId, order: i, date: when.slice(0, 10), testId });
          tx.objectStore('sets').put({ id: `${e}-s`, entryId: e, order: 0, type: 'working', typeSource: 'manual', weightKg: null, ...value, completedAt: when });
        });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }), now);
    await p4.goto(base + '/cali/test/c4a-test');
    await p4.getByRole('button', { name: 'Update my plan' }).click();
    await p4.getByTestId('plan-updated').waitFor();
    ok(/^Plan updated\..*intermediate level/.test(await p4.getByTestId('plan-updated').innerText()), 'test results: Update my plan uses your new level');
    await p4.getByTestId('plan-updated').scrollIntoViewIfNeeded();
    await s4('c4a-plan-updated');

    // The first pull-up plan: one session that repeats, with extra pulling.
    await p4.goto(base + '/cali/plan/new?goal=first_pull_up&days=3&min=45&step=3');
    await p4.getByTestId('plan-result').waitFor();
    await until4(async () => (await p4.getByTestId('plan-session').count()) === 1 && /Full body, pull focus/.test(await p4.getByTestId('plan-session').innerText()), 'My first pull-up: one session that repeats');
    await s4('c4a-result-first-pull-up', true);
    // A goal you can't do yet, 5 days a week: the skill waits and says why. Replacing a plan asks first.
    await p4.goto(base + '/cali/plan/new?goal=front_lever&days=5&min=60&step=3');
    await p4.getByTestId('plan-result').waitFor();
    await until4(async () => (await p4.getByTestId('plan-dropped').count()) > 0, 'front lever: the skill slot waits, with the reason');
    await s4('c4a-result-front-lever', true);
    await p4.getByRole('button', { name: 'Start using this plan' }).click();
    await p4.getByRole('alertdialog', { name: 'Replace your current plan?' }).waitFor();
    await s4('c4a-replace-dialog');
    await p4.getByRole('button', { name: 'Replace', exact: true }).click();
    await p4.getByTestId('next-up').waitFor();
    await until4(async () => /of 5 this week/.test(await p4.getByTestId('open-plan').innerText()), 'the new plan replaces the old one');
  } catch (e) { await s4('FAIL'); console.log('FAILPAGE', p4.url(), (await p4.locator('body').innerText()).slice(0, 1200)); throw e; }
  await fresh.close();
}

// A fresh install that skips the welcome flow: Set up calisthenics → What do you train? → Settings → Calisthenics → Full disc
{
  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
  const p2 = await fresh.newPage();
  p2.on('pageerror', (e) => problems.push('fresh: ' + e.message));
  await skipWelcome(p2);
  await p2.getByTestId('set-up-cali').waitFor();
  ok((await p2.getByRole('link', { name: 'Try calisthenics' }).count()) === 0, 'a fresh install shows the Set up calisthenics card instead of the link');
  await p2.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-cali-fresh-home.png` });
  await p2.reload();
  await p2.getByTestId('set-up-cali').getByRole('button', { name: 'Set up' }).click();
  await p2.locator('[data-testid="welcome"][data-step="train"]').waitFor();
  ok(true, 'after Skip the welcome flow stays away, also after a reload; Set up opens What do you train?');
  await p2.goto(base + '/settings');
  await p2.getByRole('radiogroup', { name: 'Training mode' }).getByRole('radio', { name: 'Calisthenics' }).click();
  await p2.getByRole('link', { name: /^My equipment/ }).waitFor();
  await p2.goto(root);
  await p2.getByTestId('focus-discs').waitFor();
  await p2.getByTestId('safety-note').waitFor();
  await p2.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-c4b-safety-home.png` });
  await understand(p2);
  await p2.reload();
  await p2.getByTestId('focus-discs').waitFor();
  await p2.waitForTimeout(400);
  ok((await p2.getByTestId('safety-note').count()) === 0, 'the safety note shows once, on the first calisthenics Home');
  ok((await p2.getByTestId('mode-switch').count()) === 0, 'Calisthenics mode: calisthenics Home with no switch');
  await p2.getByRole('button', { name: 'Start a Full calisthenics workout' }).click();
  await p2.waitForURL(/\/cali\/start\/full$/);
  await p2.getByText('Showing exercises for the floor and a wall.').waitFor();
  ok(true, 'with only the default kit, the picker says so and links to My equipment');
  await p2.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-cali-fresh-picker.png` });
  await fresh.close();
}
// ---- C4b: the welcome flow (CA-16), the plan editor, plans list, goal change, and an owner's way in ----
/** A fresh phone for one C4b story, with its own checks and screenshots. */
async function story(name, run) {
  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
  await fresh.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => ({ release: async () => {}, addEventListener() {} }) } });
  });
  const p = await fresh.newPage();
  p.on('console', (m) => m.type() === 'error' && problems.push(`${name}: console: ${m.text()}`));
  p.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  const snap = async (file, fullPage = false) => { await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-${file}.png`, fullPage }); };
  const wait = async (fn, msg) => {
    for (let i = 0; i < 40; i++) {
      if (await fn()) return ok(true, msg);
      await p.waitForTimeout(100);
    }
    throw new Error(`CHECK FAILED: ${msg}`);
  };
  const narrow = async (file, what) => {
    await p.setViewportSize({ width: 360, height: 740 });
    // A chart takes a moment to follow the new width.
    await wait(() => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${what}: nothing spills sideways at 360 px`);
    await snap(file, true);
    await p.setViewportSize({ width: 390, height: 844 });
  };
  const at = (s) => p.locator(`[data-testid="welcome"][data-step="${s}"]`).waitFor();
  const next = () => p.getByRole('button', { name: 'Next', exact: true }).click();
  try { await run({ p, snap, wait, narrow, at, next }); } catch (e) { await snap('FAIL'); console.log('FAILPAGE', p.url(), (await p.locator('body').innerText()).slice(0, 1200)); throw e; }
  await fresh.close();
}

await story('welcome', async ({ p, snap, wait, narrow, at, next }) => {
  // CA-16: a fresh install to a plan you can start, without the level test.
  await p.goto(root);
  await at('hello');
  ok(/\/welcome$/.test(new URL(p.url()).pathname) && (await p.getByRole('button', { name: 'I already have a backup' }).count()) === 1, 'CA-16: an empty phone opens the welcome screen, with a way to restore a backup');
  await snap('c4b-welcome');
  await narrow('c4b-welcome-360', 'welcome');
  await p.getByTestId('welcome-backup').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('not a backup') });
  await p.getByRole('alert').waitFor();
  ok(true, 'a file that is not a backup is refused with a message');
  await p.getByRole('button', { name: 'Get started' }).click();
  await at('train');
  ok(await p.getByRole('button', { name: 'Next', exact: true }).isDisabled(), 'What do you train? waits for a choice');
  await p.getByRole('radio', { name: /^Calisthenics/ }).click();
  await snap('c4b-train');
  await narrow('c4b-train-360', 'What do you train?');
  await next();
  await at('kit');
  for (const name of [/^Pull-up bar/, /^Resistance bands/]) {
    await p.getByRole('switch', { name }).click();
    await wait(async () => (await p.getByRole('switch', { name }).getAttribute('aria-checked')) === 'true', `welcome kit: ${name.source.slice(1)} ticked`);
  }
  await p.getByLabel('New band name').fill('Green band');
  await p.getByRole('button', { name: 'Add band' }).click();
  await p.getByRole('button', { name: 'Delete Green band' }).waitFor();
  await snap('c4b-kit', true);
  await narrow('c4b-kit-360', 'What do you have?');
  await next();
  await at('goal');
  await p.locator('[data-goal="first_pull_up"]').click();
  await snap('c4b-goal');
  await next();
  await at('days');
  ok((await p.getByTestId('skill-practice-toggle').count()) === 0, 'a goal without a skill offers no skill practice');
  await snap('c4b-days');
  await narrow('c4b-days-360', 'How often and how long?');
  await next();
  await at('level');
  await snap('c4b-level');
  await p.goBack();
  await at('days');
  await p.goForward();
  await at('level');
  ok(true, 'the phone’s Back goes one step back and keeps your answers');

  // The safety note comes before the first test or plan, once.
  await p.getByRole('button', { name: 'Skip the test' }).click();
  await p.getByTestId('safety-note').waitFor();
  await snap('c4b-safety-note');
  await p.getByRole('button', { name: 'I understand' }).click();
  await at('plan');
  await p.getByTestId('plan-result').waitFor();
  await wait(async () => /Full body, pull focus/.test(await p.getByTestId('plan-session').first().innerText()), 'the plan for My first pull-up, made for your kit');
  await snap('c4b-plan', true);
  await narrow('c4b-plan-360', 'welcome: your plan');
  await p.getByRole('button', { name: 'Start using this plan' }).click();
  await p.getByTestId('next-up').waitFor();
  await p.waitForTimeout(300);
  ok((await p.getByTestId('safety-note').count()) === 0 && (await p.getByTestId('mode-switch').count()) === 0, 'CA-16: Home has Next up ready to start, and the safety note does not come again');
  await snap('c4b-home', true);
  await p.reload();
  await p.getByTestId('next-up').waitFor();
  ok(!/welcome/.test(p.url()), 'the welcome flow never opens by itself again');

  // The plan editor (CA-22).
  await p.getByTestId('open-plan').click();
  await p.getByRole('link', { name: 'Edit plan' }).click();
  const editor = p.getByTestId('plan-editor');
  await editor.waitFor();
  const slots = p.getByTestId('edit-slot');
  await slots.first().waitFor();
  const before = await slots.count();
  const undo = p.getByRole('button', { name: 'Undo' });
  ok(await undo.isDisabled() && (await p.getByRole('button', { name: 'Reset to template' }).isDisabled()), 'nothing to undo or reset before a change');
  await snap('c4b-editor', true);
  await narrow('c4b-editor-360', 'plan editor');

  await slots.nth(1).getByRole('button').last().click();
  await p.getByTestId('slot-sheet').waitFor();
  const sets = p.getByRole('textbox', { name: 'Sets', exact: true });
  const had = Number(await sets.inputValue());
  await p.getByRole('button', { name: 'Increase Sets' }).click();
  await wait(async () => Number(await sets.inputValue()) === had + 1, `the sets stepper saves at once: ${had} to ${had + 1}`);
  await snap('c4b-slot-sheet');
  await p.keyboard.press('Escape');
  ok(new RegExp(`${had + 1} sets`).test(await slots.nth(1).innerText()), 'the session shows the new sets');
  await undo.click();
  await wait(async () => new RegExp(`${had} sets?`).test(await slots.nth(1).innerText()), 'Undo takes the last change back');

  await p.getByRole('button', { name: 'Add exercise' }).first().click();
  await p.getByTestId('add-slot').waitFor();
  await wait(async () => /^Now: /m.test(await p.locator('[data-ladder="push_up_ladder"]').innerText()), 'Add exercise: each ladder shows your step now');
  await snap('c4b-add-ladder');
  await p.getByRole('radio', { name: 'Exercise' }).click();
  await p.getByLabel('Search exercises').fill('side plank');
  await snap('c4b-add-exercise');
  await p.locator('[data-exercise="side_plank"]').click();
  await wait(async () => (await slots.count()) === before + 1 && /Side plank/i.test(await slots.last().innerText()), 'a fixed exercise joins the end of the session');
  await p.getByRole('radiogroup', { name: 'Minutes a session' }).getByRole('radio', { name: '20' }).click();
  await p.getByTestId('edit-over').waitFor();
  ok(/never cut/.test(await p.getByTestId('edit-over').innerText()), 'your own session longer than your minutes is warned about, not cut');
  await p.getByTestId('edit-over').scrollIntoViewIfNeeded();
  await snap('c4b-editor-over');
  await p.getByRole('radiogroup', { name: 'Minutes a session' }).getByRole('radio', { name: '45' }).click();

  // Drag the last exercise to the top.
  const grip = slots.last().getByRole('button', { name: /^Drag to reorder/ });
  await grip.scrollIntoViewIfNeeded();
  const moved = (await grip.getAttribute('aria-label')).replace('Drag to reorder ', '');
  const from = await grip.boundingBox();
  const to = await slots.nth(before - 2).boundingBox();
  await p.mouse.move(from.x + 20, from.y + 20);
  await p.mouse.down();
  await p.mouse.move(from.x + 20, to.y + 20, { steps: 8 });
  await p.mouse.up();
  await wait(async () => (await slots.allInnerTexts()).findIndex((t) => t.includes(moved)) < before, `${moved} dragged to another place`);

  const nameBox = p.getByTestId('edit-session').first().getByRole('textbox').first();
  await nameBox.fill('Pull day at home');
  await nameBox.press('Enter');
  await wait(async () => (await p.getByTestId('rotation').innerText()).includes('Pull day at home'), 'a session can be renamed');

  // The edited session starts with your changes.
  await p.getByRole('button', { name: 'Back' }).click();
  await p.getByTestId('plan-session').first().waitFor();
  await wait(async () => /Side plank/i.test(await p.getByTestId('plan-session').first().innerText()) && (await p.getByTestId('next-up-name').innerText()) === 'Pull day at home', 'the plan and Next up use the edited session');
  await p.getByRole('link', { name: 'Edit plan' }).click();
  await p.getByRole('button', { name: 'Reset to template' }).click();
  await p.getByRole('alertdialog', { name: 'Reset to template?' }).waitFor();
  await snap('c4b-reset-dialog');
  await p.getByRole('button', { name: 'Reset', exact: true }).click();
  await wait(async () => (await slots.count()) === before && !(await p.getByTestId('rotation').innerText()).includes('Pull day at home'), 'CA-22: Reset to template brings the original plan back');

  // Another goal: this one needs other sessions, so it offers a new plan.
  await p.goto(base + '/cali/plan');
  await p.getByRole('button', { name: 'Plan options' }).click();
  await snap('c4b-plan-menu');
  await p.getByRole('button', { name: 'Change goal' }).click();
  await p.locator('[data-goal="handstand"]').click();
  await p.getByRole('alertdialog', { name: 'This goal needs another plan' }).waitFor();
  await snap('c4b-goal-change');
  await p.getByRole('button', { name: 'See the new plan' }).click();
  await p.getByTestId('plan-result').waitFor();
  ok(/goal=handstand/.test(p.url()), 'a goal with other sessions opens its plan to accept');
  await p.getByRole('button', { name: 'Start using this plan' }).click();
  await p.getByRole('button', { name: 'Replace', exact: true }).click();
  await p.getByTestId('next-up').waitFor();
  // A goal that fits the same template only changes the goal.
  await p.goto(base + '/settings/calisthenics');
  await p.getByTestId('goal-row').click();
  await p.locator('[data-goal="l_sit"]').click();
  await wait(async () => /L-sit/.test(await p.getByTestId('goal-row').innerText()), 'a goal that fits the same plan just changes the goal');
  await snap('c4b-cali-settings-goal');

  // The plans list: use the first plan again, then delete the other.
  await p.goto(base + '/cali/plans');
  await wait(async () => (await p.getByTestId('plan-row').count()) === 2 && (await p.getByTestId('plan-row').first().getAttribute('data-status')) === 'active', 'All plans: the active one first, then the earlier one');
  await snap('c4b-plans');
  await narrow('c4b-plans-360', 'All plans');
  await p.getByRole('button', { name: 'Make active' }).click();
  await p.getByRole('alertdialog', { name: 'Use this plan again?' }).getByRole('button', { name: 'Make active' }).click();
  await wait(async () => /first pull-up/i.test(await p.getByTestId('plan-row').first().innerText()) && (await p.getByTestId('plan-row').first().getAttribute('data-status')) === 'active', 'Make active swaps the plans');
  await p.getByRole('button', { name: /^Delete / }).click();
  await p.getByRole('alertdialog', { name: 'Delete this plan?' }).waitFor();
  await snap('c4b-plan-delete');
  await p.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await wait(async () => (await p.getByTestId('plan-row').count()) === 1, 'an earlier plan can be deleted');
});

await story('owner', async ({ p, snap, wait, at, next }) => {
  // An owner with gym data from before calisthenics: no welcome screen, the What's new card, then Both.
  await p.goto(base + '/settings');
  await p.getByRole('radiogroup', { name: 'Training mode' }).waitFor();
  const day = new Date(Date.now() - 3 * 86_400_000).toISOString();
  await p.evaluate((when) => new Promise((resolve, reject) => {
    const open = indexedDB.open('gym-app');
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(['sessions', 'entries', 'sets', 'kv'], 'readwrite');
      tx.objectStore('sessions').put({ id: 'own', day: 'push', startedAt: when, endedAt: when, status: 'finished', isDeload: false });
      tx.objectStore('entries').put({ id: 'own-e', sessionId: 'own', exerciseId: 'machine_chest_press', order: 0, date: when.slice(0, 10) });
      tx.objectStore('sets').put({ id: 'own-s', entryId: 'own-e', order: 0, type: 'working', typeSource: 'manual', weightKg: 40, reps: 10, completedAt: when });
      tx.objectStore('kv').delete('cali.freshInstall');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    open.onerror = () => reject(open.error);
  }), day);
  await p.goto(root);
  await p.getByTestId('whats-new').waitFor();
  ok((await p.getByText('What are you training?').count()) === 1, 'an owner with data sees the gym Home as before, with the What’s new card');
  await p.getByTestId('whats-new').getByRole('button', { name: 'Take a look' }).click();
  await at('train');
  ok((await p.getByRole('radio', { name: /^Both/ }).getAttribute('aria-checked')) === 'true', 'Take a look opens What do you train? with Both chosen');
  await snap('c4b-owner-train');
  await next();
  await at('kit');
  const box = p.getByRole('switch', { name: /^Bench, step/ }); // the handstand ladder starts with one
  await box.click();
  await wait(async () => (await box.getAttribute('aria-checked')) === 'true', 'owner kit: a box ticked');
  await next();
  await at('goal');
  await p.locator('[data-goal="handstand"]').click();
  await next();
  await at('days');
  // Today is not one of your days, so Home offers skill practice.
  const today = (new Date().getDay() + 6) % 7;
  for (let i = 0; i < 7; i++) {
    const chip = p.getByTestId('preferred-days').getByRole('button').nth(i);
    const on = (await chip.getAttribute('aria-pressed')) === 'true';
    if (on && i === today) await chip.click();
  }
  await p.getByTestId('skill-practice-toggle').getByRole('switch').click();
  await wait(async () => (await p.getByTestId('skill-practice-toggle').getByRole('switch').getAttribute('aria-checked')) === 'true', 'Handstand offers skill practice on rest days');
  await snap('c4b-owner-days');
  await next();
  await at('level');

  // The level test started here leads back to the plan.
  await p.getByRole('button', { name: 'Take the test' }).click();
  await p.getByRole('button', { name: 'I understand' }).click();
  await p.getByTestId('intro-tests').waitFor();
  await p.getByRole('button', { name: 'Start test' }).click();
  await p.getByRole('button', { name: 'Skip warm-up' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Skip warm-up' }).click();
  await p.locator('[data-test="t_push_up"]').waitFor();
  for (let i = 0; i < 6; i++) await p.getByRole('button', { name: 'Add one rep' }).click();
  await p.getByRole('button', { name: 'Save 6' }).click();
  await p.getByTestId('test-rest').waitFor();
  await p.getByRole('button', { name: 'End test' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'End test' }).click();
  await p.getByRole('button', { name: 'See my plan' }).click();
  await at('plan');
  await p.getByTestId('plan-result').waitFor();
  ok(/goal=handstand/.test(p.url()) && /practice=1/.test(p.url()), 'the test results lead back to your plan, with your answers');
  await wait(async () => /^Skill practice/.test(await p.getByTestId('plan-session').last().innerText()), 'the plan also shows Skill practice');
  await snap('c4b-owner-plan', true);
  await p.getByRole('button', { name: 'Start using this plan' }).click();
  await p.getByTestId('next-up').waitFor();
  ok((await p.getByTestId('mode-switch').count()) === 1, 'Both: Home has the Gym · Calisthenics switch');
  await p.getByTestId('skill-practice').waitFor();
  const name = await p.getByTestId('next-up-name').innerText();
  await snap('c4b-home-skill-practice', true);
  await p.getByTestId('mode-switch').getByRole('radio', { name: 'Gym' }).click();
  await p.getByText('What are you training?').waitFor();
  ok((await p.getByTestId('whats-new').count()) === 0, 'the gym Home no longer shows the What’s new card');
  await p.getByTestId('mode-switch').getByRole('radio', { name: 'Calisthenics' }).click();

  // Skill practice never moves the plan on.
  await p.getByTestId('skill-practice').getByRole('button', { name: 'Start' }).click();
  await p.waitForURL(/\/session\/[^/]+$/);
  await p.getByRole('heading', { name: 'Skill practice' }).waitFor();
  const sessionUrl = p.url();
  await p.locator('a[href*="/log/"]').first().click();
  await p.waitForURL(/\/log\//);
  await wait(async () => p.getByRole('button', { name: /^Log set 1/ }).isEnabled(), 'skill practice is ready to log');
  await p.getByRole('button', { name: /^Log set 1/ }).click();
  await p.getByRole('button', { name: /^Log set 2/ }).waitFor();
  await p.goto(sessionUrl);
  await wait(async () => /· 1 set\b/.test(await p.locator('header').first().innerText()), 'one set of skill practice logged');
  await p.getByRole('button', { name: /^Finish/ }).first().click();
  await p.getByRole('button', { name: 'Skip' }).click();
  await p.getByTestId('summary-next-up').waitFor();
  await p.goto(root);
  await wait(async () => (await p.getByTestId('next-up-name').innerText()) === name && /0 of 3 this week/.test(await p.getByTestId('open-plan').innerText()) && (await p.getByTestId('skill-practice').count()) === 0, 'after skill practice the same session is next, 0 of 3 this week, and the card is gone for today');

  // Settings → About tells you about your data and safety.
  await p.goto(base + '/settings');
  await p.getByTestId('about-safety').scrollIntoViewIfNeeded();
  ok(/stays on this phone/.test(await p.getByTestId('about-privacy').innerText()), 'Settings → About: your data stays on this phone, and the safety note');
  await snap('c4b-settings-about');
});

// ---- C5: warm-up, timed workouts, greasing the groove ----
await c5Stories({ story, ok, base, root });

// ---- C6: calisthenics on Progress, the report and the recap ----
await c6Stories({ story, ok, base, root });

// ---- C7: suggestion rules and safety ----
await c7Stories({ story, ok, base, root });

// ---- C8: drawings, info sheets and the glossary ----
await c8Stories({ story, ok, base, root });

// ---- C9: the Coach for calisthenics, and no requests for other people ----
await c9Stories({ story, ok, base, root });

await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log('walkthrough passed, no console errors');

// The C10 screen pass (CA-35): every calisthenics screen for a fresh phone and for a phone with a history (the longest exercise
// names in the seed, from scripts/c10-backups.ts), in light and dark, at 390 and 360 px wide. Saves a screenshot of each and fails
// when a page scrolls sideways or when a name or target is cut off (text that overflows its box, or ends in "…").
// Needs the preview running (npm run build && npm run preview -- --port 4173).
// Run: node scripts/cali-shots.mjs [previewUrl] [outDir]       Exit code 1 when anything is found.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const prod = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const out = process.argv[3] ?? join(tmpdir(), 'gym-cali-shots');
const backupDir = join(tmpdir(), 'gym-c10-backups');
mkdirSync(backupDir, { recursive: true });
execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/c10-backups.ts', backupDir], { stdio: 'inherit' });
const owner = join(backupDir, 'c10-owner.json');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const problems = [];
const note = (where, msg) => problems.push(`${where}: ${msg}`);

/** Runs in the page: text that is cut off, and sideways scrolling. Words that end in "…" on purpose are allowed. */
const scan = () => {
  const found = [];
  const ok = /^(Loading|Saving|Searching|starting|Restoring|Checking|Asking)[^…]*…$/;
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"],[hidden]'); };
  const text = (el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (document.scrollingElement.scrollWidth > window.innerWidth + 1) found.push(`the page scrolls sideways (${document.scrollingElement.scrollWidth} > ${window.innerWidth})`);
  for (const el of document.querySelectorAll('body *')) {
    // Skipped: sideways scrollers, drawings, screen-reader-only text (1 px wide on purpose), and the comma lists of exercise names on
    // History and the Last session card, which are summaries that stop at the edge on purpose (the workout itself lists every name).
    if (!visible(el) || el.closest('.scroll-x, svg') || el.clientWidth <= 1 || el.classList.contains('sr-only')) continue;
    if (/^[^,]+(, [^,]+)+( \+\d+)?$/.test(text(el)) && el.children.length === 0) continue;
    const cs = getComputedStyle(el);
    const clipsX = cs.textOverflow === 'ellipsis' || (cs.overflowX === 'hidden' && cs.whiteSpace === 'nowrap');
    const clamped = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
    if (clipsX && el.scrollWidth > el.clientWidth + 1) found.push(`cut off: "${text(el).slice(0, 60)}"`);
    else if (clamped && el.scrollHeight > el.clientHeight + 1) found.push(`cut off (lines): "${text(el).slice(0, 60)}"`);
    if (el.children.length === 0) {
      const t = text(el);
      if (t.endsWith('…') && !ok.test(t)) found.push(`ends in "…": "${t.slice(0, 60)}"`);
    }
  }
  return found;
};

/** A phone with nothing on it: the welcome skipped, Calisthenics mode, a floor and a wall, the safety note read. */
async function fresh(page) {
  await page.goto(prod + '/');
  await page.locator('[data-testid="welcome"]').waitFor();
  await page.screenshot({ path: join(dir, `fresh-00-welcome.png`), fullPage: true });
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await page.waitForURL(prod + '/');
  await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('gym-app');
    open.onsuccess = () => {
      const tx = open.result.transaction(['kv'], 'readwrite');
      const kv = tx.objectStore('kv');
      kv.put({ key: 'cali.kit', value: { items: ['floor', 'wall'], bands: [], addedWeightsKg: [] } });
      kv.put({ key: 'cali.safetyAcknowledgedAt', value: '2026-01-01' });
      const get = kv.get('settings');
      get.onsuccess = () => kv.put({ key: 'settings', value: { ...(get.result?.value ?? {}), trainingMode: 'cali' } });
      tx.oncomplete = () => { open.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    open.onerror = () => reject(open.error);
  }));
}

async function restore(page) {
  await page.goto(prod + '/settings');
  await page.locator('input[type=file][accept*="json"]').setInputFiles(owner);
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await page.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 60_000 });
}

/** The newest finished workout and its entry with the longest exercise name. */
const latest = () => new Promise((res) => {
  const r = indexedDB.open('gym-app');
  r.onsuccess = () => {
    const db = r.result;
    db.transaction('sessions').objectStore('sessions').getAll().onsuccess = (e) => {
      const s = e.target.result.filter((x) => x.status === 'finished' && x.day === 'cali' && x.caliFocus !== 'gtg').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
      db.transaction('entries').objectStore('entries').getAll().onsuccess = (e2) => {
        const entries = e2.target.result.filter((x) => x.sessionId === s.id);
        db.transaction('plans').objectStore('plans').getAll().onsuccess = (e3) => res({ session: s.id, entry: entries.sort((a, b) => b.exerciseId.length - a.exerciseId.length)[0]?.id, plan: e3.target.result[0]?.id });
      };
    };
  };
});

const month = new Date().toISOString().slice(0, 7);
const FRESH = [
  '/', '/welcome?step=train', '/welcome?step=kit&mode=cali', '/welcome?step=goal&mode=cali', '/cali/start/push', '/cali/start/full', '/cali/skills', '/cali/ladder/push_up_ladder',
  '/cali/plan', '/cali/plan/new', '/cali/test', '/cali/gtg', '/settings/kit', '/settings/calisthenics', '/help/glossary', '/progress/ladders', '/progress/tests',
];
const OWNER = (ids) => [
  '/', '/cali/start/push', '/cali/start/pull', '/cali/start/legs', '/cali/start/skill', '/cali/start/full', '/cali/ladder/pull_up_ladder', '/cali/ladder/pistol_ladder',
  '/cali/ladder/front_lever_ladder', '/cali/ladder/pike_hspu_ladder', '/cali/skills', '/cali/plan', '/cali/plans', `/cali/plan/${ids.plan}/edit`, '/cali/test', '/cali/gtg',
  '/settings/kit', '/settings/calisthenics', '/help/glossary', '/progress/exercises?show=cali', '/progress/ladders', '/progress/tests', '/progress/records', '/progress/feed',
  '/progress/exercise/bw_bulgarian_split_squat', '/progress/exercise/one_arm_pull_up_negative', '/progress/exercise/adv_tuck_front_lever', '/history',
  `/session/${ids.session}`, `/session/${ids.session}/summary`, `/session/${ids.session}/log/${ids.entry}`, '/report', `/recap/${month}`,
];

let dir = out;
for (const scheme of ['light', 'dark']) {
  for (const width of [390, 360]) {
    dir = join(out, `${scheme}-${width}`);
    mkdirSync(dir, { recursive: true });
    for (const profile of ['fresh', 'owner']) {
      const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => note(`${scheme} ${width} ${profile}`, `page error: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && note(`${scheme} ${width} ${profile}`, `console: ${m.text()}`));
      let routes;
      if (profile === 'fresh') { await fresh(page); routes = FRESH; } else { await restore(page); routes = OWNER(await page.evaluate(latest)); }
      let i = 0;
      for (const route of routes) {
        i++;
        await page.goto(prod + route);
        await page.waitForTimeout(900);
        const name = `${profile}-${String(i).padStart(2, '0')}-${route.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '') || 'home'}`.slice(0, 80);
        await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true });
        for (const p of await page.evaluate(scan)) note(`${scheme} ${width} ${profile} ${route}`, p);
      }
      await ctx.close();
      console.log(`${scheme} ${width} ${profile}: ${routes.length} screens`);
    }
  }
}
await browser.close();
const unique = [...new Set(problems)];
if (unique.length) {
  console.log(`${unique.length} problem(s):`);
  for (const p of unique) console.log(' - ' + p);
  process.exit(1);
}
console.log(`no cut-off text or sideways scrolling. Screenshots in ${out}`);

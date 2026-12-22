// Accessibility scan of the production preview with sample data: every screen, in both themes, plus keyboard and sheet checks.
// Checks (no extra library): page language and zoom, every button / link / input / image has a name, headings do not skip a level,
// every tap target is at least 44 px (links inside a sentence are exempt, as in WCAG 2.5.8) in both directions (visible ones), focus is visible and moves through the page, and a sheet
// keeps focus inside, closes with Escape and gives focus back.
// Needs the preview running (npm run build && npm run preview -- --port 4173) and a sample backup from scripts/sample-shots.mjs.
// Run: node scripts/a11y.mjs [previewUrl] [backup.json]       Exit code 1 when anything is found.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const prod = process.argv[2] ?? 'http://localhost:4173';
const backup = process.argv[3] ?? join(tmpdir(), 'gym-sample-shots', 'sample-backup.json');
const mixed = join(tmpdir(), 'gym-mixed-backup.json');
execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/sample-backup.ts', mixed], { stdio: 'inherit' });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
const problems = [];
const note = (where, msg) => problems.push(`${where}: ${msg}`);

/** Runs in the page: returns a list of problems found on the current screen. */
const scan = () => {
  const out = [];
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden],[aria-hidden="true"]'); };
  const text = (el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const nameOf = (el) => {
    const l = el.getAttribute('aria-label'); if (l?.trim()) return l.trim();
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim(); if (t) return t; }
    if (el.tagName === 'IMG') return el.getAttribute('alt') ?? '';
    if (el.id) { const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (lab && text(lab)) return text(lab); }
    const wrap = el.closest('label'); if (wrap && text(wrap)) return text(wrap);
    const svgTitle = el.querySelector('svg title'); if (svgTitle?.textContent?.trim()) return svgTitle.textContent.trim();
    return text(el) || el.getAttribute('title') || el.getAttribute('placeholder') || '';
  };
  const describe = (el) => `<${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? ` data-testid=${el.getAttribute('data-testid')}` : ''}${el.className && typeof el.className === 'string' ? ` class="${el.className.slice(0, 50)}"` : ''}>`;

  if (!document.documentElement.lang) out.push('the page has no language (html lang)');
  const vp = document.querySelector('meta[name=viewport]')?.getAttribute('content') ?? '';
  if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/.test(vp)) out.push('zooming is disabled in the viewport tag');
  if (document.scrollingElement && document.scrollingElement.scrollWidth > window.innerWidth + 1) out.push(`the page scrolls sideways (${document.scrollingElement.scrollWidth} > ${window.innerWidth})`);

  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]):not([hidden]), select, textarea, [role=button], [role=tab], [role=radio], [role=switch], [role=checkbox]')) {
    if (!visible(el)) continue;
    if (!nameOf(el)) out.push(`no accessible name: ${describe(el)}`);
    const r = el.getBoundingClientRect();
    const isCheckbox = el.tagName === 'INPUT' && ['checkbox', 'radio'].includes(el.type);
    if ((r.width < 44 || r.height < 44) && !isCheckbox && !el.closest('label') && !el.closest('svg') && !(el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.parentElement && text(el.parentElement).length > text(el).length + 3)) {
      out.push(`small tap target ${Math.round(r.width)}x${Math.round(r.height)}: ${describe(el)} "${nameOf(el).slice(0, 30)}"`);
    }
  }
  for (const img of document.querySelectorAll('img')) if (visible(img) && img.getAttribute('alt') === null && img.getAttribute('role') !== 'presentation') out.push(`image with no alt: ${describe(img)}`);
  for (const svg of document.querySelectorAll('svg[role=img]')) if (visible(svg) && !svg.getAttribute('aria-label') && !svg.querySelector('title')) out.push(`svg image with no label: ${describe(svg)}`);
  let last = 0;
  for (const h of document.querySelectorAll('h1, h2, h3, h4')) {
    if (!visible(h)) continue;
    const level = Number(h.tagName[1]);
    if (last && level > last + 1) out.push(`heading jumps from h${last} to h${level}: "${text(h).slice(0, 30)}"`);
    last = level;
  }
  if (document.querySelectorAll('h1').length === 0 && !document.querySelector('[role=alert]')) out.push('no h1 on this screen');
  return out;
};

const routes = [
  '/', '/history', '/progress/exercises', '/progress/muscles', '/progress/balance', '/progress/weight', '/progress/records', '/progress/photos', '/progress/recaps', '/progress/feed',
  '/settings', '/settings/gym', '/settings/profile', '/settings/targets', '/report', '/start/push', '/start/other', '/exercise/new', '/muscle/lats',
  '/welcome', '/welcome?step=train', '/welcome?step=kit&mode=both', '/welcome?step=goal&mode=both', '/welcome?step=days&mode=both&goal=handstand', '/cali/plans', '/settings/calisthenics', '/cali/gtg', '/welcome?step=days&mode=both&goal=push_ups_30', '/help/glossary',
];

for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.VW ?? 390), height: Number(process.env.VH ?? 844) }, colorScheme: scheme });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => note(`${scheme} page error`, e.message));
  await page.goto(`${prod}/settings`);
  await page.locator('input[type=file][accept*="json"]').setInputFiles(backup);
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await page.getByText(/Restored \d+ workouts/).waitFor({ timeout: 60_000 });

  // ids for the screens that need one
  const ids = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('gym-app');
    r.onsuccess = () => {
      const db = r.result;
      const out = {};
      db.transaction('sessions').objectStore('sessions').getAll().onsuccess = (e) => {
        const s = e.target.result.filter((x) => x.status === 'finished').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
        out.session = s?.id;
        db.transaction('entries').objectStore('entries').getAll().onsuccess = (e2) => { out.entry = e2.target.result.find((x) => x.sessionId === s.id)?.id; res(out); };
      };
    };
  }));
  const all = [...routes, `/session/${ids.session}/summary`, `/session/${ids.session}`, `/session/${ids.session}/log/${ids.entry}`];
  const month = new Date().toISOString().slice(0, 7);
  all.push(`/recap/${month}`);
  for (const route of all) {
    await page.goto(prod + route);
    await page.waitForTimeout(700);
    for (const p of await page.evaluate(scan)) note(`${scheme} ${route}`, p);
  }

  // A calisthenics plan, its editor and the editor's sheets (C4b).
  const look = async (name) => { await page.waitForTimeout(500); for (const p of await page.evaluate(scan)) note(`${scheme} ${name}`, p); };
  await page.goto(prod + '/cali/plan/new?goal=handstand&days=3&min=45&practice=1&step=3');
  await page.getByTestId('plan-result').waitFor();
  await look('plan result');
  await page.getByRole('button', { name: 'Start using this plan' }).click();
  await page.getByTestId('safety-note').waitFor();
  await look('safety note');
  await page.getByRole('button', { name: 'I understand' }).click();
  await page.waitForURL(prod + '/');
  await page.goto(prod + '/cali/plans');
  await page.getByTestId('plan-row').first().waitFor();
  await look('plans list');
  await page.goto(prod + '/cali/plan');
  await page.getByRole('link', { name: 'Edit plan' }).click();
  await page.getByTestId('edit-slot').first().waitFor();
  await look('plan editor');
  await page.getByTestId('edit-slot').first().getByRole('button').last().click();
  await page.getByTestId('slot-sheet').waitFor();
  await look('exercise sheet');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add exercise' }).first().click();
  await page.getByTestId('add-slot').waitFor();
  await look('add exercise');
  await page.getByRole('radio', { name: 'Exercise' }).click();
  await look('add a fixed exercise');

  // A timed workout: format choice, warm-up card and player, the interval timer and the sets to confirm (C5).
  await page.goto(prod + '/cali/start/full');
  await page.getByLabel('Search exercises').fill('Push-Up');
  await page.locator('li:has(button[aria-label="About Push-Up"]) button[aria-pressed]').first().click();
  await page.getByTestId('format-choice').click();
  await page.locator('[data-format="emom"]').click();
  await look('format choice');
  await page.locator('[data-help="EMOM"]').click();
  await page.getByTestId('help-text').waitFor();
  await look('a glossary word over the format choice (C8)');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: /^Start workout/ }).click();
  await page.getByTestId('warmup-card').waitFor();
  await look('timed workout');
  await page.getByRole('button', { name: 'Start warm-up timer' }).click();
  await look('warm-up player');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Start timer' }).click();
  await page.getByTestId('timer-ready').waitFor();
  await look('timer: ready');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.locator('[data-testid="interval-timer"][data-phase="work"]').waitFor({ timeout: 15_000 });
  await look('timer: work');
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await page.getByRole('button', { name: 'End timer' }).click();
  await page.getByTestId('timer-end').waitFor();
  await look('timer: sets to confirm');

  // Keyboard: focus moves, is visible, and a sheet keeps it.
  await page.goto(prod + `/session/${ids.session}/log/${ids.entry}`);
  await page.waitForTimeout(700);
  const seen = new Set();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      return { key: `${el.tagName}${el.getAttribute('aria-label') ?? el.textContent?.slice(0, 20)}`, ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' };
    });
    if (!info) { note(`${scheme} keyboard`, `focus is lost after ${i} Tab presses`); break; }
    seen.add(info.key);
    if (!info.ring) note(`${scheme} keyboard`, `no visible focus ring on ${info.key}`);
  }
  if (seen.size < 8) note(`${scheme} keyboard`, `Tab visited only ${seen.size} different controls in 14 presses`);

  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  let escaped = false;
  for (let i = 0; i < 40 && !escaped; i++) {
    await page.keyboard.press('Tab');
    escaped = await page.evaluate(() => !document.activeElement?.closest('[role=dialog]') && document.activeElement !== document.body);
  }
  if (escaped) note(`${scheme} sheet`, 'Tab moved focus out of the open sheet');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' }).catch(() => note(`${scheme} sheet`, 'Escape did not close the sheet'));
  const back = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? document.activeElement?.tagName);
  if (back === 'BODY') note(`${scheme} sheet`, 'focus was not given back after the sheet closed');

  // Calisthenics on Progress, the exercise page, the report and the recap (C6), with a mixed history.
  await page.goto(prod + '/settings');
  await page.locator('input[type=file][accept*="json"]').setInputFiles(mixed);
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await page.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 60_000 });
  // Last week's report: on a Monday this week's is still empty.
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7);
  const lastMonday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (const [path, ready] of [
    ['/progress/exercises', '[data-testid="kind-chips"]'], ['/progress/ladders', '[data-testid="ladder-card"]'], ['/progress/tests', '[data-testid="tests-tab"]'], ['/progress/balance', '.recharts-wrapper'], ['/progress/weight', '[data-testid="added-weight"]'],
    ['/progress/records', '[data-testid="newest-steps"]'], ['/progress/feed', 'text=/^Week of /'], ['/progress/exercise/pull_up', '[data-testid="detail-bests"] .recharts-wrapper'], ['/progress/exercise/plank', '[data-testid="detail-bests"] .recharts-wrapper'],
    [`/report/${lastMonday}`, '[data-testid="report-ladders"] a'], ['/recap/' + new Date().toISOString().slice(0, 7), '[data-testid="recap-poster"]'],
  ]) {
    await page.goto(prod + path);
    await page.locator(ready).first().waitFor();
    await look('mixed ' + path);
  }
  for (const [path, ready] of [['/', '[data-testid="suggestion"]'], ['/cali/ladder/planche_ladder', '[data-testid="prereqs"]']]) {
    await page.goto(prod + path);
    await page.locator(ready).first().waitFor();
    await look('C7 ' + path);
  }
  // C10: the calisthenics screens with a history behind them (SPEC 21): Home, a ladder, the skill tree, the plan, the test, the kit.
  for (const [path, ready] of [
    ['/', '[data-testid="next-up"]'], ['/cali/ladder/pull_up_ladder', '[data-testid="ladder-steps"]'], ['/cali/skills', '[data-testid="skill-tree"]'],
    ['/cali/plan', '[data-testid="week-strip"]'], ['/cali/test', '[data-testid="intro-tests"]'], ['/settings/kit', 'h1'], ['/settings/calisthenics', 'h1'], ['/cali/gtg', 'h1'],
  ]) {
    await page.goto(prod + path);
    await page.locator(ready).first().waitFor();
    await look('C10 ' + path);
  }
  // C8: an info sheet with a skill pose, the ladder chips and the words used.
  await page.goto(prod + '/cali/start/pull');
  await page.getByLabel('Search exercises').fill('Tuck Front Lever');
  await page.getByRole('button', { name: 'About Tuck Front Lever', exact: true }).first().click();
  await page.getByTestId('cali-words').waitFor();
  await look('C8 info sheet');
  await page.keyboard.press('Escape');

  // The hold timer: with reduced motion the ring is gone and only the numbers show; one live line says start, target and stop.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(prod + '/cali/start/core');
  await page.getByLabel('Search exercises').fill('Hollow Body Hold');
  await page.locator('li:has(button[aria-label="About Hollow Body Hold"]) button[aria-pressed]').first().click();
  await page.getByRole('button', { name: /^Start workout/ }).click();
  await page.waitForURL(/\/session\/[^/]+$/);
  await page.getByRole('link', { name: /Hollow Body Hold/ }).first().click();
  await page.getByTestId('open-hold-timer').click();
  await page.getByTestId('hold-timer').waitFor();
  await look('C10 hold timer');
  if (await page.getByTestId('hold-ring').isVisible()) note(`${scheme} hold timer`, 'the moving ring still shows with reduced motion');
  await page.getByTestId('hold-timer').getByRole('button', { name: 'Start' }).click();
  const said = await page.getByTestId('hold-announce').textContent();
  if (said !== 'Count-in started') note(`${scheme} hold timer`, `the live line says "${said}" at the start`);
  if ((await page.locator('[data-testid="hold-timer"] [aria-live]').count()) !== 1) note(`${scheme} hold timer`, 'more than one live region in the hold timer');
  await page.getByTestId('hold-timer').getByRole('button', { name: 'Stop' }).click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ctx.close();
}

await browser.close();
const all = [...new Set(problems)];
const unique = all;
if (unique.length) {
  console.log(`${unique.length} accessibility problem(s):`);
  for (const p of unique) console.log(' - ' + p);
  process.exit(1);
}
console.log('no accessibility problems found');

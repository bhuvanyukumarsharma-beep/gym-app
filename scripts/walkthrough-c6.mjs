// The C6 stories of the walkthrough: calisthenics on Progress, the records wall, the feed, the weekly report and the recap.
// walkthrough.mjs runs them. They restore a made-up mixed history (scripts/sample-backup.ts) into the production build.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function c6Stories({ story, ok, base, root }) {
  const file = join(tmpdir(), 'gym-mixed-backup.json');
  execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/sample-backup.ts', file], { stdio: 'inherit' });
  // Which of the last 10 workouts had sloppy reps depends on the day this runs, so mark the last set of the one before last.
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  const pullUps = backup.tables.entries.filter((e) => e.exerciseId === 'pull_up' && backup.tables.sets.some((x) => x.entryId === e.id && !x.gtg)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const sloppy = backup.tables.sets.filter((x) => x.entryId === pullUps.at(-2).id).sort((a, b) => a.order - b.order).at(-1);
  sloppy.formBroke = true;
  writeFileSync(file, JSON.stringify(backup));

  const restore = async (p) => {
    await p.goto(base + '/settings');
    await p.locator('input[type=file][accept*="json"]').setInputFiles(file);
    await p.getByRole('button', { name: 'Replace', exact: true }).click();
    await p.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 60_000 });
  };
  const chip = (p, name) => p.getByTestId('kind-chips').getByRole('radio', { name, exact: true });
  const tab = (p, name) => p.getByRole('tab', { name, exact: true });
  const today = new Date();
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  await story('calisthenics on Progress', async ({ p, snap, wait, narrow }) => {
    await restore(p);
    await p.goto(base + '/progress/exercises');
    await chip(p, 'All').waitFor();
    ok((await p.getByRole('tab').allInnerTexts()).slice(0, 4).join(', ') === 'Exercises, Ladders, Tests, Muscles', 'Progress has the Ladders and Tests tabs after Exercises');
    const pull = p.locator('li a[href^="/progress/exercise/pull_up"]');
    await wait(async () => /\+[\d.]+ kg × \d+/.test(await pull.innerText()) && /kg added/.test(await pull.innerText()) && /added weight/.test(await pull.innerText()), 'Exercises: weighted pull-ups show the added weight and follow it in the trend');
    const plank = p.locator('li a[href^="/progress/exercise/plank"]');
    ok(/\d+ s\b/.test(await plank.innerText()) && /longest hold/.test(await plank.innerText()) && !/1RM/.test(await plank.innerText()), 'a hold shows its longest clean hold, not a 1RM');
    await snap('c6-exercises');
    await chip(p, 'Gym').click();
    await wait(async () => (await p.locator('li a[data-kind="cali"]').count()) === 0 && (await p.locator('li a[href^="/progress/exercise/"]').count()) > 5, 'the Gym chip shows gym numbers only');
    ok(/show=gym/.test(p.url()), 'the chip is in the address');
    await chip(p, 'Calisthenics').click();
    await wait(async () => (await p.locator('li a[data-kind="cali"]').count()) > 5 && (await p.locator('li a[href*="bench_press"]').count()) === 0, 'the Calisthenics chip leaves the bench press out');

    await tab(p, 'Ladders').click();
    await p.getByTestId('ladder-card').first().waitFor();
    const cards = await p.getByTestId('ladder-card').allInnerTexts();
    ok(cards.length === 6 && cards.every((t) => /Step \d of \d · \d+%/.test(t)), 'Ladders: one card per ladder trained, with the step and the percentage');
    ok(cards.some((t) => /Last moved up \d+ \w+/.test(t)) && cards.some((t) => /No step up yet/.test(t)), 'each card says when you last moved up');
    await snap('c6-ladders', true);
    await narrow('c6-ladders-360', 'Ladders tab');
    await p.locator('[data-ladder="push_up_ladder"]').click();
    await p.getByRole('heading', { name: 'Push-up ladder' }).waitFor();
    await p.getByRole('button', { name: 'Back', exact: true }).click();
    await wait(async () => /\/progress\/ladders/.test(p.url()), 'Back from a ladder returns to the Ladders tab');

    await tab(p, 'Balance').click();
    await p.locator('.recharts-wrapper').first().waitFor();
    ok(/Full body, conditioning/.test(await p.getByRole('list', { name: 'Colour key', exact: true }).first().innerText()), 'Balance: the colour key names calisthenics kinds');
    await snap('c6-balance');
    await chip(p, 'Gym').click();
    await wait(async () => !/Full body/.test(await p.getByRole('list', { name: 'Colour key', exact: true }).first().innerText()), 'Balance: the Gym chip brings the gym chart back');
    await chip(p, 'All').click();

    await tab(p, 'Body weight').click();
    await p.getByTestId('added-weight').scrollIntoViewIfNeeded();
    ok(/Pull-Up[\s\S]*\+[\d.]+ kg × \d+/.test(await p.getByTestId('added-weight').innerText()), 'Body weight: pull-ups with their heaviest set under Added weight');
  });

  await story('calisthenics exercise page', async ({ p, snap, wait, narrow }) => {
    await restore(p);
    await p.goto(base + '/progress/exercise/pull_up');
    await p.getByTestId('detail-ladder').locator('.recharts-wrapper').waitFor();
    const y = async (id) => (await p.getByTestId(id).boundingBox()).y;
    ok((await y('detail-ladder')) < (await y('detail-bests')) && (await y('detail-bests')) < (await y('detail-records')), 'the ladder chart comes first, then the bests, then the records');
    ok((await p.getByText('Best est. 1RM').count()) === 0, 'no estimated 1RM on a calisthenics exercise');
    ok(/Grey dots: greasing the groove/.test(await p.getByTestId('detail-bests').innerText()), 'greasing the groove days are grey dots');
    ok(/form broke\)/.test(await p.getByTestId('detail-recent').innerText()), 'recent sessions say where the form broke');
    await p.getByTestId('detail-bests').locator('[role="button"][aria-label$="show sets"]').last().dispatchEvent('click');
    await wait(async () => /\+[\d.]+ kg × /.test(await p.getByTestId('picked-sets').innerText()), 'tapping a point shows its sets');
    await snap('c6-detail', true);
    await narrow('c6-detail-360', 'calisthenics exercise page');
    await p.getByTestId('detail-bests').getByRole('radio', { name: 'Weight' }).click();
    await p.getByRole('heading', { name: 'Added weight' }).waitFor();
    ok((await p.getByTestId('detail-bests').locator('.recharts-wrapper').count()) === 1, 'the added weight has its own chart');
    await snap('c6-detail-added');
    await p.getByTestId('detail-ladder').getByRole('link', { name: 'All steps' }).click();
    await p.waitForURL(/\/cali\/ladder\/pull_up_ladder$/);
    await p.getByRole('button', { name: 'Back', exact: true }).click();
    await wait(async () => /\/progress\/exercise\/pull_up$/.test(p.url()), 'Back from All steps returns to the exercise');
  });

  await story('records, feed, report and recap with calisthenics', async ({ p, snap, wait, narrow }) => {
    await restore(p);
    await p.goto(base + '/progress/records');
    await p.getByTestId('newest-steps').waitFor();
    const all = await p.getByTestId('pr-card').count();
    ok((await p.locator('[data-testid="pr-card"][data-kind="cali"]').count()) > 5, 'Records: calisthenics cards beside the gym ones');
    await snap('c6-records');
    await chip(p, 'Gym').click();
    await wait(async () => (await p.getByTestId('pr-card').count()) < all && (await p.getByTestId('newest-steps').count()) === 0 && (await p.locator('[data-kind="cali"]').count()) === 0, 'Records: the Gym chip is the gym wall');

    await tab(p, 'Feed').click();
    await p.getByRole('radio', { name: 'Calisthenics', exact: true }).click();
    await p.getByText('Week of').first().waitFor();
    const earlier = p.getByRole('button', { name: /Show earlier weeks/ });
    if (await earlier.count()) await earlier.click();
    const feed = await p.locator('main, body').first().innerText();
    for (const [re, what] of [[/New step: .+ladder\)/, 'a new step'], [/Moved back to /, 'a step back'], [/Started the .+ladder/, 'a ladder started'], [/Level test: push \d, pull \d/, 'a level test'], [/Started the plan /, 'the plan'], [/Finished block 1 of /, 'a finished block']]) ok(re.test(feed), `Feed: ${what}`);
    ok(!/Bench Press/.test(feed), 'the Calisthenics filter leaves gym lines out');
    await snap('c6-feed');
    await p.getByRole('link', { name: /New step: / }).first().click();
    await p.waitForURL(/\/cali\/ladder\//);
    await p.getByRole('button', { name: 'Back', exact: true }).click();
    await wait(async () => /\/progress\/feed$/.test(p.url()), 'Back from a feed line returns to the feed');

    await p.goto(base + '/report');
    await p.getByRole('link', { name: 'Previous week' }).click();
    await p.getByTestId('report-ladders').getByRole('link').first().waitFor();
    ok(/Full body/.test(await p.getByTestId('report-cali').innerText()), 'CA-27: the weekly report counts calisthenics workouts by focus');
    ok(/Pull-up ladder\s+Step \d/.test(await p.getByTestId('report-ladders').innerText()), 'CA-27: and has a Ladders this week section');
    await snap('c6-report', true);
    await narrow('c6-report-360', 'weekly report');

    await p.goto(`${base}/recap/${month}`);
    await p.getByTestId('recap-poster').waitFor();
    const before = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    await p.goto(`${base}/recap/${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, '0')}`);
    await p.getByTestId('recap-cali-days').waitFor();
    ok(/^★ \d+ new records?$/.test((await p.getByTestId('recap-records').innerText()).trim()), 'Recap: "★ N new records"');
    ok(/Longest hold: .+, \d+ s/.test(await p.getByTestId('recap-hold').innerText()) && /\S+ \d+ → \d+/.test(await p.getByTestId('recap-test').innerText()), 'Recap: the longest hold and the best test change');
    await snap('c6-recap', true);
    await narrow('c6-recap-360', 'recap');
  });

  await story('Gym mode with calisthenics history', async ({ p, snap, wait }) => {
    await restore(p);
    await p.goto(base + '/settings');
    await p.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['kv'], 'readwrite');
        const kv = tx.objectStore('kv');
        const get = kv.get('settings');
        get.onsuccess = () => kv.put({ key: 'settings', value: { ...get.result.value, trainingMode: 'gym', homeMode: 'gym' } });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }));
    for (const path of ['/progress/exercises', '/progress/balance', '/progress/records', '/progress/feed', '/progress/exercise/pull_up', '/report']) {
      await p.goto(base + path);
      await p.waitForTimeout(700);
      ok((await p.getByTestId('kind-chips').count()) === 0 && (await p.getByRole('tab', { name: 'Ladders' }).count()) === 0 && (await p.locator('[data-kind="cali"], [data-testid="report-ladders"], [data-testid="detail-ladder"]').count()) === 0, `Gym mode: ${path} has no calisthenics parts`);
    }
    await wait(async () => (await p.getByTestId('report-sessions').count()) === 1, 'Gym mode: the weekly report is the gym one');
    await snap('c6-gym-mode-report');
    await p.goto(root);
  });
}

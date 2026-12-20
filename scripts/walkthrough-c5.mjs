// The C5 stories of the walkthrough: warm-up, timed workouts and greasing the groove. walkthrough.mjs runs them.
// The page clock is moved forward (Playwright's clock), so a 10-minute timer takes a moment.

export async function c5Stories({ story, ok, base, root }) {
  /** A calisthenics phone with this equipment, and the safety note read. */
  const setUp = async (p, kit) => {
    await p.goto(root);
    await p.locator('[data-testid="welcome"]').waitFor();
    await p.getByRole('button', { name: 'Skip', exact: true }).click();
    await p.waitForURL(root);
    await p.evaluate((items) => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['kv'], 'readwrite');
        const kv = tx.objectStore('kv');
        kv.put({ key: 'cali.kit', value: { items, bands: [], addedWeightsKg: [] } });
        kv.put({ key: 'cali.safetyAcknowledgedAt', value: '2026-01-01' });
        const get = kv.get('settings');
        get.onsuccess = () => kv.put({ key: 'settings', value: { ...(get.result?.value ?? {}), trainingMode: 'cali' } });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }), ['floor', 'wall', ...kit]);
  };
  /** A free workout of these exercises in a format. */
  const startFree = async (p, names, format) => {
    await p.goto(base + '/cali/start/full');
    for (const name of names) {
      await p.getByLabel('Search exercises').fill(name);
      const row = p.locator(`li:has(button[aria-label="About ${name}"]) button[aria-pressed]`).first();
      await row.click();
      await p.locator(`li:has(button[aria-label="About ${name}"]) button[aria-pressed="true"]`).first().waitFor();
    }
    await p.getByLabel('Search exercises').fill('');
    if (format) {
      await p.getByTestId('format-choice').click();
      await p.locator(`[data-format="${format}"]`).click();
    }
  };
  const begin = async (p) => {
    await p.getByRole('button', { name: /^Start workout/ }).click();
    await p.waitForURL(/\/session\/[^/]+$/);
    await p.getByTestId('warmup-card').waitFor();
  };
  const headerSets = (p) => p.locator('header').first().innerText();

  await story('plan session with warm-up', async ({ p, snap, wait, narrow }) => {
    await p.clock.install();
    await setUp(p, ['pullup_bar']);
    await p.goto(base + '/cali/plan/new');
    await p.locator('[data-goal="first_pull_up"]').click();
    await p.getByRole('button', { name: 'Next', exact: true }).click();
    const toggle = p.getByTestId('gtg-toggle').getByRole('switch');
    await toggle.click();
    await wait(async () => (await toggle.getAttribute('aria-checked')) === 'true', 'the wizard offers greasing the groove for a pull-up goal');
    await snap('c5-wizard-gtg', true);
    await p.getByRole('button', { name: 'See my plan' }).click();
    await p.getByRole('button', { name: 'Start using this plan' }).click();
    await p.getByTestId('gtg-card').waitFor();
    ok(/0 of 5 sets today/.test(await p.getByTestId('gtg-text').innerText()), 'the plan turned GTG on: its card is on Home');
    await snap('c5-home', true);
    await narrow('c5-home-360', 'calisthenics Home with GTG');

    await p.getByTestId('next-up').getByRole('button', { name: 'Start', exact: true }).click();
    await p.waitForURL(/\/session\/[^/]+$/);
    const card = p.getByTestId('warmup-card');
    await card.waitFor();
    await wait(async () => { const t = await card.innerText(); return /General/.test(t) && /Shoulders/.test(t) && /Scapular Pull-Up/.test(t); }, 'the warm-up card has general work and what today’s exercises need');
    await snap('c5-warmup-card', true);
    await narrow('c5-warmup-360', 'workout with the warm-up card');
    await card.getByRole('checkbox').first().click();
    await wait(async () => (await card.getByRole('checkbox').first().getAttribute('aria-checked')) === 'true', 'a warm-up item can be ticked off');
    const total = await card.getByRole('checkbox').count();

    await card.getByRole('button', { name: 'Start warm-up timer' }).click();
    const player = p.getByTestId('warmup-player');
    await player.waitFor();
    ok(new RegExp(`1 of ${total - 1}\\b`).test(await player.innerText()), 'the guided warm-up plays what you have not ticked');
    await snap('c5-player-reps');
    for (let i = 0; i < 20 && (await player.getByRole('timer').count()) === 0 && (await player.count()) > 0; i++) await player.getByRole('button', { name: /^(Next|Finish)$/ }).click();
    if ((await player.count()) > 0) {
      ok(/Get ready/.test(await player.innerText()), 'a hold counts in first');
      await p.clock.runFor(7000);
      await wait(async () => /Hold/.test(await player.innerText()), 'then counts the hold down');
      await snap('c5-player-hold');
      await player.getByRole('button', { name: 'Pause' }).click();
      const left = await p.getByTestId('phase-clock').innerText();
      await p.clock.runFor(5000);
      ok((await p.getByTestId('phase-clock').innerText()) === left, 'the warm-up timer can be paused');
      await player.getByRole('button', { name: 'Resume' }).click();
    }
    for (let i = 0; i < 20 && (await player.count()) > 0; i++) { await player.getByRole('button', { name: /^(Next|Finish)$/ }).click(); await p.waitForTimeout(60); }
    await wait(async () => (await card.getAttribute('data-done')) === 'true' && /Warm-up done/.test(await card.innerText()), 'the card closes to Warm-up done');
    await p.reload();
    await wait(async () => /Warm-up done/.test(await card.innerText()), 'the ticks are kept');

    // The easy first set, then a normal set.
    await p.locator('a[href*="/log/"]').first().click();
    await p.waitForURL(/\/log\//);
    await p.getByTestId('cali-target-card').waitFor();
    if ((await p.getByTestId('ramp-set').count()) > 0) {
      await snap('c5-ramp');
      await p.getByTestId('ramp-set').getByRole('button', { name: 'Log it' }).click();
      await wait(async () => (await p.getByTestId('ramp-set').count()) === 0 && (await p.getByRole('heading', { name: 'Today' }).count()) === 1, 'the easy first set is logged as a warm-up set');
    } else throw new Error('CHECK FAILED: no easy first set on the first exercise');
    await p.getByRole('button', { name: /^Log set/ }).click();
    await p.waitForTimeout(300);
    await p.goBack();
    const cool = p.getByTestId('cooldown-card');
    await cool.scrollIntoViewIfNeeded();
    await cool.getByRole('button').first().click();
    ok((await cool.getByRole('checkbox').count()) === 3, 'the cool-down has three stretches');
    for (let i = 0; i < 3; i++) { await cool.getByRole('checkbox').nth(i).click(); await p.waitForTimeout(120); }
    await wait(async () => /Cool-down done/.test(await cool.innerText()), 'the cool-down can be ticked off');
    await snap('c5-cooldown', true);
  });

  await story('EMOM', async ({ p, snap, wait, narrow }) => {
    await p.clock.install();
    await setUp(p, []);
    await startFree(p, ['Push-Up', 'Bodyweight Squat'], 'emom');
    await snap('c5-format-sheet');
    await narrow('c5-format-sheet-360', 'format choice');
    const minutes = p.getByLabel('Minutes', { exact: true });
    await minutes.fill('4');
    await p.getByRole('button', { name: 'Done', exact: true }).click();
    ok(/EMOM · 4 minutes/.test(await p.getByTestId('format-choice').innerText()), 'the picker shows the chosen format');
    await p.getByRole('button', { name: /Add your own exercise/ }).click();
    await p.waitForURL(/\/exercise\/new/);
    await p.goBack();
    await wait(async () => /EMOM · 4 minutes/.test(await p.getByTestId('format-choice').innerText()) && (await p.getByRole('button', { name: 'Start workout · 2 exercises' }).count()) === 1, 'the format and ticks are still there after a look at Add your own exercise');
    await snap('c5-picker-format');
    await begin(p);
    ok(/EMOM · 4 minutes/.test(await p.getByTestId('format-card').innerText()) && (await p.getByTestId('card-target').allInnerTexts()).every((t) => /reps, 2 times/.test(t)), 'the workout shows the format, and each target is twice in 4 minutes');
    await snap('c5-emom-session', true);
    await p.getByRole('link', { name: 'Start timer' }).click();
    await p.getByTestId('timer-ready').waitFor();
    await snap('c5-timer-ready');
    await p.getByRole('button', { name: 'Start', exact: true }).click();
    const timer = p.getByTestId('interval-timer');
    await timer.waitFor();
    ok((await timer.getAttribute('data-phase')) === 'countdown', 'ten seconds to get ready');
    await p.clock.runFor(11_000);
    await wait(async () => (await timer.getAttribute('data-phase')) === 'work' && /Minute 1 of 4/.test(await timer.innerText()), 'then minute 1 of 4');
    await snap('c5-timer-work');
    await narrow('c5-timer-work-360', 'interval timer');
    await timer.getByRole('button', { name: 'Done' }).click();
    await wait(async () => (await timer.getAttribute('data-phase')) === 'rest', 'Done logs the set; the rest of the minute is rest');
    await snap('c5-timer-rest');
    await p.clock.runFor(60_000);
    await wait(async () => /Minute 2 of 4/.test(await timer.innerText()), 'minute 2 starts by itself');
    await timer.getByRole('button', { name: 'Fewer…' }).click();
    await p.getByRole('dialog', { name: 'How many did you do?' }).waitFor();
    await snap('c5-timer-fewer');
    await p.getByRole('button', { name: /^Log \d+/ }).click();
    await wait(async () => (await timer.getAttribute('data-phase')) === 'rest', 'Fewer… logs what you did');

    // Pause, and a reload keeps the place, paused.
    await timer.getByRole('button', { name: 'Pause' }).click();
    const clock = await p.getByTestId('phase-clock').innerText();
    await p.clock.runFor(8000);
    ok((await p.getByTestId('phase-clock').innerText()) === clock, 'Pause stops the clock');
    await snap('c5-timer-paused');
    await timer.getByRole('button', { name: 'Resume' }).click();
    await p.waitForTimeout(400);
    await p.reload();
    await timer.waitFor();
    ok((await timer.getAttribute('data-paused')) === 'true' && /Minute 2 of 4/.test(await timer.innerText()), 'a reload pauses the timer and keeps your place');
    await timer.getByRole('button', { name: 'Resume' }).click();
    for (let i = 0; i < 5; i++) await p.clock.runFor(40_000);
    await p.getByTestId('timer-end').waitFor();
    ok(/2 sets logged/.test(await p.getByTestId('timer-end').innerText()) && (await p.getByTestId('open-set').count()) === 2, 'minutes 3 and 4 were not answered: nothing was logged for you, and they are listed');
    await snap('c5-timer-end');
    await narrow('c5-timer-end-360', 'sets to confirm');
    await p.getByTestId('open-set').first().getByRole('button', { name: 'Done', exact: true }).click();
    await wait(async () => (await p.getByTestId('open-set').count()) === 1, 'a listed set can still be logged');
    await p.getByTestId('open-set').first().getByRole('button', { name: 'Not done' }).click();
    await p.getByRole('button', { name: 'Back to workout' }).click();
    await p.getByTestId('format-card').waitFor();
    await wait(async () => /· 3 sets\b/.test(await headerSets(p)), 'the workout has exactly the 3 sets you confirmed');
    await p.getByRole('button', { name: /^Finish/ }).first().click();
    await p.getByRole('button', { name: 'Skip' }).click();
    await wait(async () => /EMOM · 4 minutes/.test(await p.getByTestId('summary-format').innerText()) && /Sets\s*3/.test(await p.getByTestId('summary-tiles').innerText()), 'the summary shows the EMOM and its 3 sets');
    await snap('c5-emom-summary', true);
  });

  await story('AMRAP, circuit and Tabata', async ({ p, snap, wait, narrow }) => {
    await p.clock.install();
    await setUp(p, []);
    await startFree(p, ['Push-Up', 'Bodyweight Squat'], 'amrap');
    await p.getByLabel('Minutes', { exact: true }).fill('5');
    await p.getByRole('button', { name: 'Done', exact: true }).click();
    await begin(p);
    await p.getByRole('link', { name: 'Start timer' }).click();
    await p.getByRole('button', { name: 'Start', exact: true }).click();
    await p.clock.runFor(11_000);
    for (let i = 0; i < 3; i++) await p.getByTestId('round-done').click();
    await p.getByRole('button', { name: 'Undo' }).click();
    ok(/Round done · 2/.test(await p.getByTestId('round-done').innerText()), 'AMRAP counts rounds, and one can be taken back');
    await snap('c5-amrap');
    for (let i = 0; i < 8; i++) await p.clock.runFor(40_000);
    const result = p.getByTestId('amrap-result');
    await result.waitFor();
    ok((await p.getByRole('textbox', { name: 'How many full rounds?' }).inputValue()) === '2', 'the end starts from the rounds you counted');
    await p.getByRole('textbox', { name: 'Extra reps in the next round?' }).fill('12');
    await snap('c5-amrap-result');
    await narrow('c5-amrap-result-360', 'AMRAP result');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByTestId('amrap-line').waitFor();
    await wait(async () => /2 rounds and 12 reps/.test(await p.getByTestId('amrap-line').innerText()) && /· 6 sets\b/.test(await headerSets(p)), 'CA-24: 2 rounds + 12 reps become 3 sets of each exercise');
    await p.getByRole('button', { name: /^Finish/ }).first().click();
    await p.getByRole('button', { name: 'Skip' }).click();
    await p.getByTestId('summary-format').waitFor();

    // A circuit waits for you and goes on after Done.
    await startFree(p, ['Push-Up', 'Bodyweight Squat'], 'circuit');
    await p.getByRole('button', { name: 'Decrease Rounds' }).click();
    await p.getByRole('button', { name: 'Done', exact: true }).click();
    ok(/Circuit · 2 rounds/.test(await p.getByTestId('format-choice').innerText()), 'a circuit of 2 rounds');
    await begin(p);
    await p.getByRole('link', { name: 'Start timer' }).click();
    await p.getByRole('button', { name: 'Start', exact: true }).click();
    await p.clock.runFor(11_000);
    const timer = p.getByTestId('interval-timer');
    await wait(async () => /Round 1 of 2/.test(await timer.innerText()) && /tap Done/.test(await timer.innerText()), 'a circuit set waits for you');
    await snap('c5-circuit');
    await timer.getByRole('button', { name: 'Done' }).click();
    await wait(async () => (await timer.getAttribute('data-phase')) === 'rest', 'then the short rest is timed');
    await timer.getByRole('button', { name: 'Skip rest' }).click();
    await timer.getByRole('button', { name: 'Done' }).click();
    await p.waitForTimeout(200);
    // Leaving pauses it and keeps the place.
    await p.goBack();
    await p.getByRole('link', { name: 'Continue timer' }).click();
    await wait(async () => (await timer.getAttribute('data-paused')) === 'true' && /Rest|Paused/.test(await timer.innerText()), 'leaving the timer pauses it: Continue timer goes on from there');
    await timer.getByRole('button', { name: 'End' }).click();
    await p.getByRole('alertdialog', { name: 'End the timer?' }).waitFor();
    await snap('c5-timer-end-dialog');
    await p.getByRole('button', { name: 'End timer' }).click();
    await p.getByRole('button', { name: 'Back to workout' }).click();
    await wait(async () => /· 2 sets\b/.test(await headerSets(p)), 'ending early keeps the 2 sets you did');
    await p.getByRole('button', { name: /^Finish/ }).first().click();
    await p.getByRole('button', { name: 'Skip' }).click();
    await p.getByTestId('summary-format').waitFor();

    // Tabata: reps for some intervals, the rest is 20 s.
    await startFree(p, ['Bodyweight Squat'], 'tabata');
    await p.getByRole('button', { name: 'Done', exact: true }).click();
    await begin(p);
    await p.getByRole('link', { name: 'Start timer' }).click();
    await p.getByRole('button', { name: 'Start', exact: true }).click();
    await p.clock.runFor(12_000);
    await wait(async () => /Interval 1 of 8/.test(await timer.innerText()), 'Tabata: interval 1 of 8');
    for (let i = 0; i < 7; i++) await p.clock.runFor(40_000);
    await p.getByTestId('tabata-result').waitFor();
    await p.getByRole('textbox').first().fill('14');
    await snap('c5-tabata-result');
    await narrow('c5-tabata-result-360', 'Tabata result');
    await p.getByRole('button', { name: 'Save 8 sets' }).click();
    await p.getByTestId('format-card').waitFor();
    await wait(async () => /· 8 sets\b/.test(await headerSets(p)) && /14 · 20 s/.test(await p.locator('ul').first().locator('..').innerText()), 'Tabata saves 8 sets: the reps you typed, 20 s for the others');
    await snap('c5-tabata-session', true);
  });

  await story('greasing the groove', async ({ p, snap, wait, narrow }) => {
    await p.clock.install();
    await setUp(p, ['pullup_bar']);
    await p.goto(base + '/settings/calisthenics');
    await p.getByTestId('sound-note').scrollIntoViewIfNeeded();
    await snap('c5-settings');
    await p.getByTestId('gtg-row-link').click();
    await p.getByTestId('gtg-setup').waitFor();
    await p.locator('[data-exercise="push_up"]').click();
    await wait(async () => (await p.locator('[data-exercise]').count()) === 1, 'the list folds to the exercise you picked');
    await snap('c5-gtg-setup');
    await narrow('c5-gtg-setup-360', 'GTG setup');
    await p.getByRole('button', { name: 'Decrease Sets a day' }).click();
    await p.getByRole('button', { name: 'Turn on GTG' }).click();
    const text = p.getByTestId('gtg-text');
    await text.waitFor();
    ok(/GTG · Push-ups: 0 of 4 sets today/.test(await text.innerText()), 'the GTG card is on Home');
    const log = p.getByTestId('gtg-card').getByRole('button', { name: 'Log a set' });
    await log.click();
    await wait(async () => /1 of 4/.test(await text.innerText()), 'one tap logs a set');
    await log.click();
    await wait(async () => /2 of 4/.test(await text.innerText()) && /under an hour apart/.test(await p.getByTestId('gtg-card').innerText()), 'two sets close together show a gentle note');
    await p.getByRole('button', { name: 'Undo the last set' }).click();
    await wait(async () => /1 of 4/.test(await text.innerText()), 'the last set can be undone');
    const box = await log.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(900);
    await p.mouse.up();
    await p.getByRole('dialog', { name: 'This set' }).waitFor();
    ok(/1 of 4/.test(await text.innerText()), 'holding the button opens the sheet and logs nothing');
    await p.getByRole('checkbox', { name: 'Form broke down' }).check();
    await snap('c5-gtg-sheet');
    await p.getByRole('button', { name: /^Log \d+ reps?$/ }).click();
    await wait(async () => /2 of 4/.test(await text.innerText()) && /Make them smaller/.test(await p.getByTestId('gtg-card').innerText()), 'a set with broken form shows the second note');
    await p.clock.runFor(1000);
    await p.getByTestId('gtg-card').getByRole('button', { name: 'Log a set' }).click();
    await wait(async () => /3 of 4/.test(await text.innerText()), 'three sets today');
    await snap('c5-gtg-card', true);
    ok((await p.getByTestId('this-week').count()) === 0 || /No workouts yet/.test(await p.getByTestId('this-week').innerText()), 'GTG is not counted as a workout this week');
    await p.goto(base + '/history');
    await wait(async () => /GTG: 3 sets of push-ups/.test(await p.getByTestId('gtg-row').innerText()), 'CA-25: History shows one GTG day with its 3 sets');
    await snap('c5-history-gtg');
    await p.getByTestId('gtg-row').click();
    await p.getByRole('heading', { name: 'GTG practice' }).waitFor();
    await snap('c5-gtg-summary');

    await p.goto(base + '/cali/gtg');
    await p.getByRole('button', { name: 'Turn off GTG' }).click();
    await p.waitForURL(root);
    await wait(async () => (await p.getByTestId('gtg-card').count()) === 0, 'Turn off GTG takes the card away');
  });

  await story('level test warm-up', async ({ p, snap, wait }) => {
    await setUp(p, ['pullup_bar']);
    await p.goto(base + '/cali/test');
    await p.getByRole('button', { name: 'Start test' }).click();
    await p.getByTestId('test-warmup').waitFor();
    await p.getByTestId('warmup-card').getByRole('button', { name: 'Start warm-up timer' }).click();
    await p.getByTestId('warmup-player').waitFor();
    await p.getByTestId('warmup-player').getByRole('button', { name: 'Next' }).click();
    await p.getByRole('button', { name: 'Close' }).click();
    await wait(async () => (await p.getByTestId('test-warmup').locator('[role="checkbox"][aria-checked="true"]').count()) === 1, 'the level test warm-up has the same guided player and ticks');
    await snap('c5-test-warmup');
  });
}

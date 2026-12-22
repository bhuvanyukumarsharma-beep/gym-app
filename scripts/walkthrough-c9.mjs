// The C9 stories of the walkthrough: the Coach for calisthenics, and privacy for other people. walkthrough.mjs runs them.
// CA-32: a fresh phone goes through the welcome flow, a plan workout and the level test while every request is recorded.
// CA-33: the owner's phone (restored from scripts/c9-backups.ts) sends the calisthenics block and shows the reply; the Coach
// function is replaced by a local stub, so no real key and no Gemini.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PRIVATE = 'AI review — private to the app owner. If you were given a passcode, enter it here.';

export async function c9Stories({ story, ok, base, root }) {
  const origin = new URL(base).origin;

  await story('a fresh phone makes no request (CA-32)', async ({ p, snap, wait, narrow, at, next }) => {
    const requests = [];
    p.on('request', (r) => requests.push(r.url()));
    const offSite = () => requests.filter((u) => !(u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')));
    const toFunction = () => requests.filter((u) => u.includes('/.netlify/'));

    // Welcome: calisthenics, a pull-up bar, My first pull-up, no test.
    await p.goto(root);
    await at('hello');
    await p.getByRole('button', { name: 'Get started' }).click();
    await at('train');
    await p.getByRole('radio', { name: /^Calisthenics/ }).click();
    await next();
    await at('kit');
    await p.getByRole('switch', { name: /^Pull-up bar/ }).click();
    await wait(async () => (await p.getByRole('switch', { name: /^Pull-up bar/ }).getAttribute('aria-checked')) === 'true', 'fresh phone: pull-up bar ticked');
    await next();
    await at('goal');
    await p.locator('[data-goal="first_pull_up"]').click();
    await next();
    await at('days');
    await next();
    await at('level');
    await p.getByRole('button', { name: 'Skip the test' }).click();
    await p.getByRole('button', { name: 'I understand' }).click();
    await at('plan');
    await p.getByRole('button', { name: 'Start using this plan' }).click();
    await p.getByTestId('next-up').waitFor();
    ok((await p.getByTestId('coach-card').count()) === 0, 'no Coach card on a fresh phone’s Home');

    // A plan workout: one set, then Finish.
    await p.getByTestId('next-up').getByRole('button', { name: 'Start', exact: true }).click();
    await p.waitForURL(/\/session\/[^/]+$/);
    await p.locator('a[href*="/log/"]').first().click();
    await p.waitForURL(/\/log\//);
    const log = p.getByRole('button', { name: /^Log set 1/ });
    await wait(() => log.isEnabled(), 'the first plan exercise is ready to log');
    await log.click();
    await p.getByRole('button', { name: /^Log set 2/ }).waitFor();
    await p.goBack();
    await p.waitForURL(/\/session\/[^/]+$/);
    await p.getByRole('button', { name: /^Finish/ }).first().click();
    await p.getByRole('button', { name: 'Skip' }).click();
    await p.getByTestId('summary-next-up').waitFor();
    ok(true, 'fresh phone: a plan workout logged and finished');

    // The level test: skip the hang, 0 pull-ups, 5 push-ups, then End test.
    await p.goto(base + '/cali/test');
    await p.getByRole('button', { name: 'Start test' }).click();
    await p.getByTestId('test-warmup').waitFor();
    await p.getByRole('button', { name: 'Skip warm-up' }).click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'Skip warm-up' }).click();
    await p.locator('[data-test="t_dead_hang"]').waitFor();
    await p.getByTestId('skip-test').click();
    await p.locator('[data-test="t_pull_up"]').waitFor();
    await p.getByRole('button', { name: 'Save 0' }).click();
    await p.getByRole('button', { name: 'Skip rest' }).click();
    await p.locator('[data-test="t_push_up"]').waitFor();
    for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Add one rep' }).click();
    await p.getByRole('button', { name: 'Save 5' }).click();
    await p.getByRole('button', { name: 'End test' }).first().click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'End test' }).click();
    await p.waitForURL(/\/cali\/test\/[^/]+$/);
    ok(true, 'fresh phone: the level test saved its results');

    // Settings → Coach says it is private, and asking for a review sends nothing without a passcode.
    await p.goto(base + '/settings');
    const coach = p.locator('section#coach');
    await coach.scrollIntoViewIfNeeded();
    ok((await coach.innerText()).includes(PRIVATE), 'CA-32: Settings says the AI review is private to the app owner, with a place for a passcode');
    ok((await p.getByLabel('Passcode').count()) === 1, 'the passcode box is there without turning anything on');
    await snap('c9-coach-private');
    await narrow('c9-coach-private-360', 'Settings → Coach for someone without a passcode');
    // Even turned on, with no passcode: no card on Home and no request from the Coach screen.
    await p.getByRole('switch', { name: /Daily AI review/ }).click();
    await p.getByRole('button', { name: 'Turn on', exact: true }).click();
    await wait(async () => (await p.getByRole('switch', { name: /Daily AI review/ }).getAttribute('aria-checked')) === 'true', 'the Coach can be turned on');
    await p.goto(root);
    await p.getByTestId('next-up').waitFor();
    await p.waitForTimeout(300);
    ok((await p.getByTestId('coach-card').count()) === 0, 'CA-32: without a passcode the Coach card never appears on Home');
    await p.goto(base + '/coach');
    await p.getByRole('button', { name: 'Get today’s review' }).click();
    await wait(async () => /passcode/i.test((await p.getByTestId('coach-message').innerText().catch(() => '')) ?? ''), 'the Coach screen asks for the passcode instead of sending');

    ok(toFunction().length === 0, 'CA-32: no request to the Coach function, from welcome to the test results');
    ok(offSite().length === 0, `CA-32: no request to any other site (${offSite().slice(0, 3).join(', ') || 'none'})`);
  });

  await story('the owner’s Coach knows calisthenics (CA-33)', async ({ p, snap, wait, narrow }) => {
    const folder = mkdtempSync(join(tmpdir(), 'gym-c9-'));
    execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/c9-backups.ts', folder], { stdio: 'inherit' });
    const PASS = 'walk-pass-c9';
    const calls = [];
    const REPLY = {
      schemaVersion: 2,
      headline: 'Push-ups are climbing: 12, 11, 11 on your last push day',
      summary: 'Four calisthenics workouts in two weeks. Push-ups rose from 9 to 11 on the third set. Negatives are steady at 4 to 5.',
      wins: ['Third set of push-ups up from 9 to 11.'],
      improvements: [
        { title: 'Stay on push-ups', why: 'Your scores were 11 and 9 against a standard of 3 × 15.', action: 'Aim for 3 × 12 next push day before you think about the next step.', area: 'skill' },
        { title: 'Keep GTG easy', why: 'You did 2 GTG sets this week.', action: 'Keep each set well short of failure.', area: 'recovery' },
      ],
      watchOut: null,
      dataNote: null,
    };
    await p.route('**/.netlify/functions/coach', async (route) => {
      const r = route.request();
      const body = r.postDataJSON();
      calls.push(body);
      const json = (status, b) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
      if (r.headers()['x-coach-passcode'] !== PASS) return json(401, { error: 'unauthorized' });
      if (body?.ping === true) return json(200, { ok: true });
      return json(200, { reply: REPLY });
    });

    await p.goto(base + '/settings');
    await p.locator('input[type=file][accept*="json"]').setInputFiles(join(folder, 'c9-owner.json'));
    await p.getByRole('button', { name: 'Replace', exact: true }).click();
    await p.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 60_000 });

    // The passcode is never in a backup: the owner types it again.
    ok((await p.locator('section#coach').innerText()).includes(PRIVATE), 'after a restore there is no passcode yet, so the row says private');
    await p.getByLabel('Passcode').fill(PASS);
    await p.getByRole('button', { name: 'Save passcode' }).click();
    await wait(async () => !(await p.locator('section#coach').innerText()).includes(PRIVATE), 'with the passcode saved, the owner’s usual Coach settings are back');

    // What gets sent: the calisthenics block.
    await p.getByRole('button', { name: 'What gets sent' }).click();
    await p.getByTestId('coach-payload').waitFor();
    const shown = JSON.parse((await p.getByTestId('coach-payload').textContent()) ?? '{}');
    ok(shown.schemaVersion === 2 && shown.cali?.trainingMode === 'both', 'What gets sent: version 2 with the calisthenics block (Both mode)');
    ok(shown.cali.ladders.some((l) => l.name === 'Push-up ladder' && l.step === 'Push-Up' && l.lastScores.length === 2), 'the block lists the push-up ladder with its step and last scores');
    ok(shown.cali.plan?.plannedPerWeek === 3 && shown.cali.plan.block === 1, 'and the plan: block 1, 3 workouts a week');
    ok(shown.last14Days.some((d) => d.day === 'cali'), 'calisthenics workouts are sent as "cali"');
    await p.keyboard.press('Escape');

    // Calisthenics Home: the Coach card, one tap, the reply with a Skills item.
    await p.goto(root);
    const card = p.getByTestId('coach-card');
    await card.waitFor();
    ok((await p.getByTestId('next-up').count()) === 1, 'the Coach card is on calisthenics Home');
    await card.getByRole('button', { name: 'Get today’s review' }).click();
    await p.getByTestId('coach-card-headline').waitFor();
    const sent = calls[calls.length - 1];
    ok(sent?.schemaVersion === 2 && Array.isArray(sent.cali?.ladders) && sent.cali.ladders.length > 0, 'CA-33: the review request carries the calisthenics block');
    ok(!JSON.stringify(sent).includes(PASS), 'the passcode is not in the body');
    ok(/Push-ups are climbing/.test(await p.getByTestId('coach-card-headline').innerText()), 'CA-33: the reply renders on calisthenics Home');
    await card.scrollIntoViewIfNeeded();
    await snap('c9-cali-home-coach');
    await narrow('c9-cali-home-coach-360', 'calisthenics Home with the Coach card');
    await card.getByRole('link', { name: 'Read full review' }).click();
    await p.getByTestId('coach-review').waitFor();
    ok(/Skills/i.test(await p.getByTestId('coach-review').innerText()), 'the full review labels the skill item "Skills"');
    await snap('c9-coach-review', true);
    await narrow('c9-coach-review-360', 'the Coach review with a skill item');
  });
}

// The C7 stories of the walkthrough: calisthenics suggestions, foundations, and pain in a workout. walkthrough.mjs runs them.
// They restore small made-up histories (scripts/c7-backups.ts) into the production build.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function c7Stories({ story, ok, base, root }) {
  const folder = mkdtempSync(join(tmpdir(), 'gym-c7-'));
  execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/c7-backups.ts', folder], { stdio: 'inherit' });

  const restore = async (p, name) => {
    await p.goto(base + '/settings');
    await p.locator('input[type=file][accept*="json"]').setInputFiles(join(folder, `c7-${name}.json`));
    await p.getByRole('button', { name: 'Replace', exact: true }).click();
    await p.getByText(/Restored \d[\d,]* workouts/).waitFor({ timeout: 60_000 });
  };
  const card = (p, rule) => p.locator(`[data-testid="suggestion"][data-rule="${rule}"]`);
  const ids = (p) => p.getByTestId('home-suggestions').getByTestId('suggestion').evaluateAll((xs) => xs.map((x) => x.dataset.rule).join(' '));
  /** Starts a push workout with this exercise and opens its logger. */
  const startPush = async (p, name) => {
    await p.goto(base + '/cali/start/push');
    await p.getByLabel('Search exercises').fill(name);
    const on = p.locator(`li:has(button[aria-label="About ${name}"]) button[aria-pressed]`).first();
    await on.waitFor();
    if ((await on.getAttribute('aria-pressed')) !== 'true') await on.click();
    await p.getByRole('button', { name: /^Start workout/ }).click();
    await p.waitForURL(/\/session\/[^/]+$/);
  };

  await story('suggestions and foundations', async ({ p, snap, wait, narrow }) => {
    await restore(p, 'ready');
    await p.goto(root);
    await card(p, 'C1').waitFor();
    ok(/Push-Up: 3 × 15 clean in your last 2 sessions\. Next time, try close-grip \(diamond\) push-ups\./.test(await card(p, 'C1').innerText()), 'CA-28: Home says you are ready to move up');
    ok(/Planche needs a base first: 30 push-ups, 10 dips\./.test(await card(p, 'C6').innerText()), 'CA-30: Home says what Planche needs first');
    const cali = await ids(p);
    await card(p, 'C1').scrollIntoViewIfNeeded();
    await snap('c7-home', true);
    await narrow('c7-home-360', 'calisthenics Home with suggestions');
    await card(p, 'C1').getByRole('button', { name: 'Why?' }).click();
    await p.getByRole('dialog', { name: 'Why this?' }).waitFor();
    await snap('c7-why');
    await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({ state: 'detached' });

    // Both mode: the two Homes share the cards.
    await p.getByTestId('mode-switch').getByRole('radio', { name: 'Gym' }).click();
    await p.getByText('What are you training?').waitFor();
    await wait(async () => (await ids(p)) === cali, 'Both: the gym Home shows the same cards');
    await p.getByTestId('mode-switch').getByRole('radio', { name: 'Calisthenics' }).click();

    // A ladder waiting for its base.
    await card(p, 'C6').getByRole('link', { name: 'See the ladder' }).click();
    await p.waitForURL(/\/cali\/ladder\/planche_ladder$/);
    const panel = p.getByTestId('prereqs');
    await panel.waitFor();
    const words = await panel.innerText();
    ok(/30 in the push-ups test, or finish the close-grip \(diamond\) push-ups step\./.test(words) && /tendons adapt slower than muscles/.test(words), 'the ladder page says what to manage first and how');
    ok((await p.locator('[data-testid="ladder-steps"] > [data-state="locked"]').count()) === (await p.locator('[data-testid="ladder-steps"] > li').count()), 'every step is locked until then');
    await snap('c7-foundations', true);
    await narrow('c7-foundations-360', 'a locked ladder');
    await p.goto(base + '/cali/skills');
    await p.getByTestId('skill-tree').waitFor();
    ok((await p.locator('[data-testid="lane"][data-ladder="planche_ladder"]').count()) === 0, 'the skill tree keeps Planche put away');
    await p.goto(base + '/cali/ladder/planche_ladder');
    await p.getByRole('button', { name: 'I understand, show it anyway' }).click();
    await wait(async () => (await p.locator('[data-testid="ladder-steps"] > [data-state="locked"]').count()) < 3 && /You chose to see this ladder anyway/.test(await panel.innerText()), 'I understand, show it anyway opens the steps');
    await snap('c7-foundations-open', true);
    await p.goto(base + '/cali/skills');
    await p.locator('[data-testid="lane"][data-ladder="planche_ladder"]').waitFor();
    ok(true, 'and the skill tree shows it among the others');
    await p.goto(base + '/progress/feed');
    await p.getByText('You chose to show the planche ladder before its foundations').waitFor();
    ok(true, 'CA-30: the Feed keeps a line about it');
    await p.goto(root);
    await card(p, 'C1').waitFor();
    ok((await card(p, 'C6').count()) === 0, 'the foundations card is gone');

    // Hide a card; then Gym mode.
    await card(p, 'C1').getByRole('button', { name: 'Hide this suggestion' }).click();
    await wait(async () => (await card(p, 'C1').count()) === 0, 'the ✕ hides a card');
    await p.goto(base + '/settings');
    await p.getByRole('radiogroup', { name: 'Training mode' }).getByRole('radio', { name: 'Gym' }).click();
    await p.getByRole('link', { name: /^My equipment/ }).waitFor({ state: 'detached' });
    await p.goto(root);
    await p.getByText('What are you training?').waitFor();
    await p.waitForTimeout(300);
    ok((await p.locator('[data-testid="suggestion"][data-rule^="C"]').count()) === 0, 'Gym mode: no calisthenics cards');
  });

  await story('pain in a calisthenics workout', async ({ p, snap, wait, narrow }) => {
    await restore(p, 'ready');
    await startPush(p, 'Pseudo Planche Push-Up');
    const session = p.url();
    await p.locator('a[href*="/log/"]', { hasText: 'Pseudo Planche Push-Up' }).first().click();
    await p.waitForURL(/\/log\//);
    const log = p.getByRole('button', { name: /^Log set 1/ });
    await wait(async () => log.isEnabled(), 'the logger is ready');
    await log.click();
    await p.getByRole('button', { name: /^Log set 2/ }).waitFor();
    await p.getByRole('button', { name: /^Done/ }).first().click();
    const sheet = p.getByRole('dialog').first();
    await sheet.getByRole('tab', { name: 'Pain' }).click();
    await p.waitForTimeout(400); // the sheet slides in
    await sheet.getByRole('button', { name: 'Mark pain in right wrist' }).first().click({ force: true });
    const pain = p.getByRole('dialog', { name: /Pain · right wrist/ });
    await pain.getByRole('radio', { name: 'Moderate' }).click();
    await pain.getByRole('button', { name: 'Save pain mark' }).click();
    await pain.waitFor({ state: 'detached' });
    await p.goto(session);
    await p.locator('a[href*="/log/"]', { hasText: 'Pseudo Planche Push-Up' }).first().click();
    await card(p, 'C5').waitFor();
    ok(/You marked right wrist pain after pseudo planche push-ups\. Try incline push-ups \(hands elevated\) instead for now: less load on the wrist\. If it lasts or limits movement, get it checked by a physio or doctor\./.test(await card(p, 'C5').innerText()), 'CA-29: the pain card names a kinder exercise and where to get it checked');
    await snap('c7-pain-logger');
    await narrow('c7-pain-logger-360', 'the logger with a pain card');
    await card(p, 'C5').getByRole('button', { name: /^Switch to .+ for today$/ }).click();
    await p.getByRole('heading', { name: /Incline Push-Up/ }).first().waitFor();
    ok(true, 'CA-29: Switch for today opens the kinder exercise');
    await p.waitForTimeout(400);
    await snap('c7-pain-switched');
    await p.goto(session);
    await p.getByText('Swapped in for Pseudo Planche Push-Up').waitFor();
    await wait(async () => /· 1 set\b/.test(await p.locator('header').first().innerText()), 'the set you did stays in the workout');
    await p.goto(root);
    await card(p, 'C5').waitFor();
    ok((await ids(p)).startsWith('C5'), 'pain comes first on Home');
    await snap('c7-home-pain', true);
  });

  await story('block finished, fewer days', async ({ p, snap, wait, narrow }) => {
    await restore(p, 'block');
    await p.goto(root);
    await card(p, 'C8').waitFor();
    await card(p, 'C11').waitFor();
    ok(/Block 1 done\. Start block 2\?/.test(await card(p, 'C8').innerText()) && /You've done 1 of 4 planned sessions for two weeks\. Want a 2-day plan instead\?/.test(await card(p, 'C11').innerText()), 'Home: the block is finished, and a smaller plan is offered');
    await snap('c7-home-plan', true);
    await narrow('c7-home-plan-360', 'Home with plan suggestions');
    await card(p, 'C8').getByRole('button', { name: 'Start block' }).click();
    await wait(async () => (await card(p, 'C8').count()) === 0 && /Week 1 of 4/.test(await p.getByTestId('next-up-status').innerText()), 'Start block starts block 2');
    await card(p, 'C11').getByRole('link', { name: 'Change plan' }).click();
    await p.waitForURL(/\/cali\/plan\/new\?.*step=2/);
    await p.getByTestId('preferred-days').waitFor();
    ok((await p.getByTestId('preferred-days').locator('button[aria-pressed="true"]').count()) === 2, 'Change plan opens the wizard at its days, with two chosen');
    await snap('c7-change-plan', true);
  });

  await story('welcome back', async ({ p, snap, wait }) => {
    await restore(p, 'back');
    await startPush(p, 'Push-Up');
    await card(p, 'C12').waitFor();
    ok(/Welcome back\. Today's targets match last time with one set fewer, to ease back in\./.test(await card(p, 'C12').innerText()), 'after 12 days off, the workout says Welcome back');
    await snap('c7-welcome-back');
    await card(p, 'C12').getByRole('button', { name: 'Hide this suggestion' }).click();
    await wait(async () => (await card(p, 'C12').count()) === 0, 'and the note can be hidden');
  });
}

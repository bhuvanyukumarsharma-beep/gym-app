// The C8 stories of the walkthrough: drawings, info sheets and the glossary. walkthrough.mjs runs them.
// Also renders the calisthenics contact sheet (scripts/contact-sheet.tsx cali) in this theme and screenshots it.
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function c8Stories({ story, ok, base, root }) {
  /** A calisthenics phone with this equipment, and the safety note read. */
  const setUp = async (p, kit, mode = 'cali') => {
    await p.goto(root);
    await p.locator('[data-testid="welcome"]').waitFor();
    await p.getByRole('button', { name: 'Skip', exact: true }).click();
    await p.waitForURL(root);
    await p.evaluate(([items, trainingMode]) => new Promise((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['kv'], 'readwrite');
        const kv = tx.objectStore('kv');
        kv.put({ key: 'cali.kit', value: { items, bands: [], addedWeightsKg: [] } });
        kv.put({ key: 'cali.safetyAcknowledgedAt', value: '2026-01-01' });
        const get = kv.get('settings');
        get.onsuccess = () => kv.put({ key: 'settings', value: { ...(get.result?.value ?? {}), trainingMode, rirEnabled: true } });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    }), [['floor', 'wall', ...kit], mode]);
  };
  /** Opens the info sheet of an exercise from a picker. */
  const openInfo = async (p, picker, name) => {
    await p.goto(base + picker);
    await p.getByLabel('Search exercises').fill(name);
    await p.getByRole('button', { name: `About ${name}`, exact: true }).first().click();
    const sheet = p.getByRole('dialog', { name, exact: true });
    await sheet.waitFor();
    return sheet;
  };
  const drawing = (where) => where.locator('[data-testid="how-it-moves"] svg').getAttribute('data-drawing');
  const closeAll = async (p) => {
    while (await p.getByRole('dialog').count()) {
      await p.keyboard.press('Escape');
      await p.waitForTimeout(150);
    }
  };

  await story('drawings and info sheets', async ({ p, snap, wait, narrow }) => {
    await setUp(p, ['pullup_bar', 'parallettes', 'rings']);

    // Tuck front lever: its own pose, a hold, the ladder chips and the word Tuck.
    let sheet = await openInfo(p, '/cali/start/pull', 'Tuck Front Lever');
    ok((await drawing(sheet)) === 'cali.tuck_fl', 'CA-31: Tuck Front Lever shows the tuck front lever pose, not the pattern');
    ok(/position to hold/.test(await sheet.getByTestId('pictogram-caption').innerText()), 'a hold says the figure shows the position to hold');
    ok((await sheet.locator('[data-testid="how-it-moves"] .ghost').count()) === 0, 'a hold has no faint start figure');
    ok(/pull-up bar/i.test(await sheet.getByTestId('equipment-text').innerText()), 'the equipment text follows the coaching');
    const chip = sheet.getByTestId('ladder-harder').first();
    await chip.waitFor();
    ok((await chip.boundingBox()).height >= 48, 'the Easier / Harder chips are 48 px tall');
    await snap('c8-info-tuck-fl');
    await sheet.getByTestId('cali-words').scrollIntoViewIfNeeded();
    await snap('c8-info-tuck-fl-words');
    await sheet.locator('[data-help="Tuck"]').click();
    const help = p.getByRole('dialog', { name: 'Tuck', exact: true });
    await help.waitFor();
    ok(/Knees pulled in to the chest/.test(await help.getByTestId('help-text').innerText()), 'the Tuck "?" opens what tuck means');
    await snap('c8-help-tuck');
    await help.getByRole('link', { name: 'Every word in the glossary' }).click();
    await p.waitForURL(/\/help\/glossary$/);
    ok(true, 'and links to the whole glossary');
    await closeAll(p);

    // Pseudo planche push-up: the push-up picture with no weight, and the wrist note.
    sheet = await openInfo(p, '/cali/start/push', 'Pseudo Planche Push-Up');
    ok((await drawing(sheet)) === 'pushup', 'Pseudo Planche Push-Up shows the push-up movement');
    ok((await sheet.locator('[data-testid="how-it-moves"] .wt').count()) === 0, 'a bodyweight move holds no weight');
    ok(/Solid figure: the end of the rep/.test(await sheet.getByTestId('pictogram-caption').innerText()), 'a movement keeps the start and end caption');
    ok(/Wrists\./.test(await sheet.innerText()), 'the wrist note is there');
    await snap('c8-info-pseudo-planche');
    await narrow('c8-info-pseudo-planche-360', 'pseudo planche push-up info sheet');
    await closeAll(p);

    // Nordic negative: its own drawing (not a leg curl machine), and the word Negative.
    sheet = await openInfo(p, '/cali/start/legs', 'Nordic Curl Negative');
    ok((await drawing(sheet)) === 'ex.nordic', 'Nordic Curl Negative shows a Nordic curl, not a leg curl machine');
    await sheet.getByTestId('cali-words').scrollIntoViewIfNeeded();
    ok((await sheet.locator('[data-help="Negative"]').count()) === 1, 'the word Negative gets a "?"');
    await snap('c8-info-nordic');
    await closeAll(p);

    // Equipment: the rings have their own drawing now.
    sheet = await openInfo(p, '/cali/start/pull', 'Ring Muscle-Up');
    ok((await drawing(sheet)) === 'ex.ring_muscle_up', 'the ring muscle-up is drawn on rings');
    ok((await sheet.getByRole('img', { name: 'Gymnastic rings' }).count()) === 1, 'CA-31: the rings tile is the rings drawing');
    await snap('c8-info-ring-mu');
    await closeAll(p);

    // In a workout: the pose in the logger, the word in its header, and RIR with a "?".
    await p.goto(base + '/cali/start/pull');
    await p.getByLabel('Search exercises').fill('Tuck Front Lever');
    const row = p.locator('li:has(button[aria-label="About Tuck Front Lever"]) button[aria-pressed]').first();
    await row.click();
    await p.getByRole('button', { name: /^Start workout/ }).click();
    await p.waitForURL(/\/session\/[^/]+$/);
    await p.locator('a[href*="/log/"]', { hasText: 'Tuck Front Lever' }).first().click();
    await p.waitForURL(/\/log\//);
    await p.locator('[data-testid="how-it-moves"] svg[data-drawing="cali.tuck_fl"]').waitFor();
    ok(true, 'the logger shows the same pose');
    ok((await p.locator('[data-help="Tuck"]').count()) === 1, 'the logger header has a "?" for Tuck');
    await p.getByRole('button', { name: /^Log set/ }).first().click();
    const rir = p.locator('[data-help="RIR"]');
    await rir.waitFor();
    await rir.click();
    await p.getByRole('dialog', { name: 'RIR', exact: true }).waitFor();
    ok(/Reps in reserve/.test(await p.getByTestId('help-text').innerText()), 'the RIR "?" opens reps in reserve');
    await snap('c8-help-rir');
    await closeAll(p);
    await snap('c8-logger', true);
    await narrow('c8-logger-360', 'the calisthenics logger with "?" buttons');
    await p.setViewportSize({ width: 360, height: 740 });
    const four = await p.getByRole('button', { name: 'RIR 4 or more' }).boundingBox();
    ok(four && four.x + four.width <= 360 - 16, 'at 360 px every RIR chip fits, 4+ included');
    await p.setViewportSize({ width: 390, height: 844 });
  });

  await story('glossary and formats', async ({ p, snap, narrow }) => {
    await setUp(p, ['pullup_bar']);
    await p.goto(base + '/help/glossary');
    await p.getByLabel('Search the glossary').fill('EMOM');
    const first = p.getByTestId('glossary').locator('dt').first();
    await first.waitFor();
    ok((await first.innerText()) === 'EMOM', 'glossary search "EMOM" finds EMOM first');
    await snap('c8-glossary-emom');
    await narrow('c8-glossary-360', 'glossary');

    await p.goto(base + '/cali/start/full');
    await p.getByTestId('format-choice').click();
    await p.locator('[data-help="AMRAP"]').waitFor();
    for (const t of ['EMOM', 'AMRAP', 'Tabata']) ok((await p.locator(`[data-help="${t}"]`).count()) === 1, `the format sheet has a "?" for ${t}`);
    await p.locator('[data-help="EMOM"]').click();
    await p.getByRole('dialog', { name: 'EMOM', exact: true }).waitFor();
    ok(/Every minute on the minute/.test(await p.getByTestId('help-text').innerText()), 'the EMOM "?" opens EMOM');
    await snap('c8-help-emom');
    await p.keyboard.press('Escape');
    await p.getByRole('dialog', { name: 'EMOM', exact: true }).waitFor({ state: 'detached' });
    ok((await p.getByRole('dialog', { name: 'How do you want to train?' }).count()) === 1, 'closing the word keeps the format sheet open');
  });

  await story('gym side keeps its drawings', async ({ p }) => {
    await setUp(p, [], 'gym');
    const sheet = await openInfo(p, '/start/push', 'Pike Push-Up');
    ok((await drawing(sheet)) === 'press_vertical', 'in Gym mode a shared exercise keeps its gym drawing');
    ok((await sheet.getByTestId('cali-info').count()) === 0, 'and no calisthenics section');
  });

  await story('contact sheet', async ({ p, snap }) => {
    const theme = (await p.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)) ? 'dark' : 'light';
    execFileSync(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/contact-sheet.tsx', theme, 'cali', '6'], { stdio: 'ignore' });
    await p.setViewportSize({ width: 1320, height: 900 });
    await p.goto(pathToFileURL(join(tmpdir(), `contact-cali-${theme}.html`)).href);
    const svgs = await p.locator('.cell svg').count();
    ok(svgs >= 7 + 12 + 32 + 25, `CA-31: the contact sheet shows ${svgs} calisthenics drawings (${theme})`);
    const poses = await p.locator('svg[data-drawing^="cali."]').evaluateAll((xs) => xs.map((x) => x.outerHTML.replace(/ data-[a-z]+="[^"]*"/g, '').replace(/aria-label="[^"]*"/, '')));
    ok(poses.length === 32 && new Set(poses).size === 32, 'CA-31: the 32 skill poses are all different');
    await snap(`c8-contact-${theme}`, true);
  });
}

// C7 through the repo: suggestions stored and cleared as you train, locked steps, the open workout, and the faster start.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { buildCoachPayload } from '@/domain/coach';
import { homeSuggestions } from '@/domain/rules/engine';
import { computeTarget } from '@/domain/rules/target';
import type { IsoDate } from '@/types';
import { caliSession, gtg, reps, resetIds, saveFixture, hold } from '../fixtures/cali/builders';

const P = ['P1', 'P2', 'P3', 'P4', 'P5'] as const;
let db: GymDB;
let repo: Repo;
const on = (m: number, d: number, h = 18, min = 0) => new Date(2026, m - 1, d, h, min);
const rows = async (rule: RegExp) => (await db.suggestions.toArray()).filter((s) => rule.test(s.ruleId)).map((s) => s.id).sort();
const home = async (today: IsoDate) => homeSuggestions(await db.suggestions.toArray(), today).map((s) => s.ruleId);
const plan = { goalId: 'planche', days: 3, minutes: 45 as number, preferredDays: [1, 3, 5], mode: 'cali' as const };
const FULL = { items: ['floor', 'wall', 'pullup_bar', 'dip_bars', 'raised_surface', 'low_bar'] as never, bands: [], addedWeightsKg: [] };

beforeEach(async () => {
  resetIds();
  db = new GymDB(`c7-${Math.random()}`);
  repo = createRepo(db);
  await repo.init();
  await repo.cali.saveKit(FULL);
});
afterEach(async () => {
  await repo.refreshSuggestions([]); // let the last refresh finish
  db.close();
});

describe('cards follow your training', () => {
  it('C1 after the workout that finishes a step; gone once you train the next one', async () => {
    await saveFixture(db, repo, caliSession('2026-12-14', 'push', [reps('push_up', [15, 15, 15])]));
    expect(await rows(/^C/)).toEqual([]);
    await saveFixture(db, repo, caliSession('2026-12-17', 'push', [reps('push_up', [15, 15, 15])]));
    expect(await rows(/^C/)).toEqual(['C1:push_up_ladder']);
    expect(await home('2026-12-17')).toEqual(['C1']);
    await saveFixture(db, repo, caliSession('2026-12-19', 'push', [reps('diamond_push_up', [6, 6, 6])]));
    expect(await rows(/^C1/)).toEqual([]);
  });
  it('C5 the moment you mark pain in the open workout, with S1 before it; gone when the mark goes', async () => {
    const id = await repo.cali.startCaliSession('push', ['pseudo_planche_push_up'], on(12, 20));
    const [entry] = await db.entries.where('sessionId').equals(id).toArray();
    const mark = await repo.addPain({ kind: 'joint', locationId: 'wrist', side: 'r', severity: 2 } as never, { sessionId: id, entryId: entry.id }, on(12, 20, 18, 5));
    const [c5] = await db.suggestions.where('id').startsWith('C5').toArray();
    expect(c5).toMatchObject({ exerciseId: 'pseudo_planche_push_up', swapTo: 'incline_push_up', priority: 1 });
    await repo.deletePain(mark);
    expect(await rows(/^C5/)).toEqual([]);
  });
  it('C6 when the plan is made; gone after "I understand, show it anyway", which also opens the steps', async () => {
    await repo.cali.createPlan(plan, on(12, 14));
    const [c6] = await db.suggestions.where('id').startsWith('C6').toArray();
    expect(c6.message).toContain('Planche needs a base first: 30 push-ups, 10 dips. Your plan trains the push-up ladder and the dip ladder until then.');
    const locked = await repo.cali.ladderStatuses(on(12, 14));
    expect(locked.open.has('planche_ladder')).toBe(false);
    expect(locked.statuses.get('planche_ladder')!.available.some(Boolean)).toBe(false);
    await repo.cali.setPrereqOverride('planche_ladder', on(12, 14, 19));
    expect(await rows(/^C6/)).toEqual([]);
    const open = await repo.cali.ladderStatuses(on(12, 14, 20));
    expect(open.open.has('planche_ladder')).toBe(true);
    expect(open.statuses.get('planche_ladder')!.lockedReasons[0]).toBeNull();
  });
  it('"Show advanced skills" opens the ladders but the plan still waits for the base', async () => {
    await repo.cali.createPlan(plan, on(12, 14));
    const s = await repo.getSettings();
    await repo.saveSettings({ cali: { ...s.cali!, showAdvanced: true } });
    expect((await repo.cali.ladderStatuses(on(12, 14))).open.has('planche_ladder')).toBe(true);
    expect((await repo.cali.planView(on(12, 14)))!.sessions.flatMap((x) => x.slots).some((x) => x.ladderId === 'planche_ladder')).toBe(false);
    expect(await rows(/^C6/)).toHaveLength(1);
  });
  it('C8 once the block is over, and Start block clears it', async () => {
    const p = await repo.cali.createPlan({ ...plan, goalId: 'general_strength' }, on(11, 16));
    await repo.openedApp(on(12, 13));
    expect(await rows(/^C8/)).toEqual([]);
    await repo.openedApp(on(12, 14));
    expect(await rows(/^C8/)).toEqual([`C8:${p.id}`]);
    await repo.cali.startNewBlock(p.id, on(12, 14, 19));
    expect(await rows(/^C8/)).toEqual([]);
  });
  it('C12 on the first workout after a break only, and it clears when that workout is finished', async () => {
    await saveFixture(db, repo, caliSession('2026-12-08', 'push', [reps('push_up', [8, 8, 8])]));
    const id = await repo.cali.startCaliSession('push', ['push_up'], on(12, 18));
    expect(await rows(/^C12/)).toEqual([`C12:${id}`]);
    expect(await home('2026-12-18')).toEqual([]);
    const [entry] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(entry.id, { weightKg: null, reps: 8 }, on(12, 18, 18, 5));
    await repo.finishSession(id, on(12, 18, 19));
    expect(await rows(/^C12/)).toEqual([]);
    await repo.cali.startCaliSession('push', ['push_up'], on(12, 20));
    expect(await rows(/^C12/)).toEqual([]);
  });
});

describe('the other sides stay as they were', () => {
  it('a phone with gym workouts only gets no calisthenics data or cards', async () => {
    const id = await repo.startSession('push', ['push_up', 'barbell_bench_press'], on(12, 10));
    for (const e of await db.entries.where('sessionId').equals(id).toArray()) await repo.logSet(e.id, { weightKg: 40, reps: 15 }, on(12, 10, 18, 5));
    await repo.finishSession(id, on(12, 10, 19));
    await repo.refreshAll(on(12, 20));
    expect(await rows(/^C/)).toEqual([]);
  });
  it('calisthenics workouts raise no gym plateau, record or deload card', async () => {
    const days = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
    await saveFixture(db, repo, ...days.map((d) => caliSession(d as IsoDate, 'pull', [reps('pull_up', [6, 6, 6])])));
    await repo.refreshAll(on(12, 16));
    expect(await rows(/^(G|I|F)/)).toEqual([]);
    expect(await rows(/^C3/)).toEqual(['C3:pull_up_ladder']);
  });
  it('suggestions, with their new fields, are never in a backup', async () => {
    await saveFixture(db, repo, ...['2026-12-14', '2026-12-17'].map((d) => caliSession(d as IsoDate, 'push', [reps('push_up', [15, 15, 15])])));
    expect(await db.suggestions.count()).toBeGreaterThan(0);
    expect(JSON.stringify(await repo.exportBackup())).not.toContain('C1:push_up_ladder');
  });
  it('the Coach gets no calisthenics cards yet (C9)', async () => {
    await saveFixture(db, repo, ...['2026-12-14', '2026-12-17'].map((d) => caliSession(d as IsoDate, 'push', [reps('push_up', [15, 15, 15])])));
    const input = await repo.coachPayloadInputs();
    expect(input.suggestions.some((s) => /^C\d/.test(s.ruleId))).toBe(true);
    expect(JSON.stringify(buildCoachPayload(input, '2026-12-17'))).not.toContain('Next time, try');
  });
});

describe('the faster start gives the same past workouts', () => {
  it('per exercise and all at once, with GTG days left out and the open workout counted', async () => {
    await saveFixture(db, repo,
      ...Array.from({ length: 10 }, (_, i) => caliSession(`2026-11-${String(i * 2 + 1).padStart(2, '0')}` as IsoDate, 'full', [reps('push_up', [8 + i, 8]), hold('plank', [30 + i])])),
      caliSession('2026-11-19', 'pull', [reps('pull_up', [5])], { time: '07:00' }),
      caliSession('2026-11-19', 'push', [reps('push_up', [20, 19])], { time: '21:00' }),
      gtg('pull_up', '2026-11-20T09:00', 3),
    );
    const open = await repo.startSession('push', ['push_up'], on(11, 25));
    const [e] = await db.entries.where('sessionId').equals(open).toArray();
    await repo.logSet(e.id, { weightKg: null, reps: 3 }, on(11, 25, 18, 5));
    const library = (await db.exercises.toArray()).map((x) => x.id);
    const ids = [...new Set(['push_up', 'pull_up', 'plank', 'dead_hang', ...library.slice(0, 20)])];
    const targets = async () => (await db.suggestions.toArray()).filter((s) => /^P\d/.test(s.ruleId)).map((s) => [s.id, s.target, s.why]).sort();
    await repo.refreshSuggestions(P, { exerciseIds: ids, now: on(11, 26) }); // all at once
    const together = await targets();
    expect(together.map(([id]) => String(id).split(':')[1])).toEqual(expect.arrayContaining(['push_up', 'plank']));
    await db.suggestions.clear();
    for (const id of ids) await repo.refreshSuggestions(P, { exerciseIds: [id], now: on(11, 26) }); // one by one
    expect(await targets()).toEqual(together);
    const t = computeTarget({ exercise: (await db.exercises.get('push_up'))!, entries: await repo.pastEntries('push_up'), gym: await repo.getGym(), today: '2026-11-26' });
    expect(together.find(([id]) => String(id).endsWith(':push_up'))?.[1]).toEqual(t.status === 'target' ? t.target : null);
  });
});

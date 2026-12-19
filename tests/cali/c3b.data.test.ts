// C3b data checks: what the Tests tab and the Home card read through the repo (SPEC 13.5, 4.5, 16.1).
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, DEFAULT_CALI_SETTINGS, type Repo } from '@/data/repo';
import { caliSession, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c3b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});
const on = (month: number, day: number, min = 0) => new Date(2026, month - 1, day, 18, min);
async function runTest(when: (min: number) => Date, results: Record<string, number>): Promise<string> {
  const id = await repo.cali.startTestSession(Object.keys(results), when(0));
  let min = 0;
  for (const [t, v] of Object.entries(results)) await repo.cali.saveTestResult(id, t, v, undefined, when(++min));
  await repo.finishSession(id, when(20));
  await repo.cali.endTestRun();
  return id;
}

describe('testProgress (SPEC 13.5)', () => {
  it('is empty before a first test', async () => {
    expect(await repo.cali.testProgress(on(12, 19))).toEqual({ report: null, trends: [], sessions: [] });
  });
  it('gives the latest profile with the one before, a line per test and the test workouts, latest first', async () => {
    const a = await runTest((m) => on(11, 10, m), { t_push_up: 9, t_hollow: 20 });
    const b = await runTest((m) => on(12, 15, m), { t_push_up: 17 });
    const p = await repo.cali.testProgress(on(12, 19));
    expect(p.sessions.map((s) => [s.sessionId, s.date, s.results.length])).toEqual([[b, '2026-12-15', 1], [a, '2026-11-10', 2]]);
    expect(p.report!.profile.push.level).toBe(3);
    expect(p.report!.before!.push.level).toBe(2);
    expect(p.report!.profile.core).toEqual({ level: 2, from: 'test' }); // skipped last time: keeps its earlier result
    expect(p.trends.map((t) => [t.test.id, t.values])).toEqual([['t_push_up', [9, 17]], ['t_hollow', [20]]]);
    expect(p.report).toEqual(await repo.cali.testReport(b, on(12, 19)));
  });
});

describe('testCard (SPEC 4.5, LOGIC 9.7)', () => {
  it('first test → nothing while testing → nothing after → retest after 28 days → off', async () => {
    expect(await repo.cali.testCard(on(11, 10))).toEqual({ kind: 'first', lastTestDate: null });
    const id = await repo.cali.startTestSession(['t_push_up'], on(11, 10));
    expect(await repo.cali.testCard(on(11, 10, 5))).toBeNull();
    await repo.cali.saveTestResult(id, 't_push_up', 9, undefined, on(11, 10, 6));
    await repo.finishSession(id, on(11, 10, 9));
    await repo.cali.endTestRun();
    expect(await repo.cali.testCard(on(12, 7))).toBeNull(); // 27 days
    expect(await repo.cali.testCard(on(12, 8))).toEqual({ kind: 'retest', lastTestDate: '2026-11-10' });
    await repo.saveSettings({ cali: { ...DEFAULT_CALI_SETTINGS, retest: 'off' } });
    expect(await repo.cali.testCard(on(12, 8))).toBeNull();
  });
});

describe('hasTrained (SPEC 16.1)', () => {
  it('is true once a calisthenics workout is finished; an open one does not count', async () => {
    expect(await repo.cali.hasTrained()).toBe(false);
    await repo.cali.startTestSession(['t_push_up'], on(12, 1));
    expect(await repo.cali.hasTrained()).toBe(false);
    await saveFixture(db, repo, caliSession('2026-12-02', 'push', [reps('push_up', [8, 8])]));
    expect(await repo.cali.hasTrained()).toBe(true);
  });
});

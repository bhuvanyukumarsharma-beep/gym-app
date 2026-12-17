// C3 data checks: a level test through the repo (SPEC 13.3), placement in the ladder statuses, the results report, the heat map
// weight of test sets, and the test run surviving a reload.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';
import { workoutLabel } from '@/domain/cali/focus';
import { caliSession, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c3-${++n}`);
  repo = createRepo(db);
  await repo.init();
  await repo.cali.saveKit({ items: ['floor', 'pullup_bar', 'wall'] });
});
const at = (day: number, min = 0) => new Date(2026, 11, day, 18, min);

/** The LOGIC 14.7 test, run through the repo the way the screens do. */
async function runExampleTest(day = 19): Promise<string> {
  const id = await repo.cali.startTestSession(['t_dead_hang', 't_pull_up', 't_push_up', 't_squat_step', 't_hollow'], at(day));
  await repo.cali.saveTestResult(id, 't_dead_hang', 35, undefined, at(day, 5));
  await repo.cali.saveTestResult(id, 't_pull_up', 0, undefined, at(day, 9));
  await repo.cali.saveTestResult(id, 't_push_up', 9, undefined, at(day, 13));
  await repo.cali.saveTestResult(id, 't_squat_step', 0, 'bw_split_squat', at(day, 17));
  await repo.cali.saveTestResult(id, 't_hollow', 20, undefined, at(day, 21));
  expect(await repo.finishSession(id, at(day, 25))).toBe(true);
  await repo.cali.endTestRun();
  return id;
}

describe('a level test through the repo (SPEC 13.3)', () => {
  it('stores one entry with the test id and one working set per test; highest-step tests store the step reached', async () => {
    const id = await runExampleTest();
    const session = await db.sessions.get(id);
    expect(session).toMatchObject({ day: 'cali', caliFocus: 'test', status: 'finished' });
    const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
    expect(entries.map((e) => [e.exerciseId, e.testId])).toEqual([
      ['dead_hang', 't_dead_hang'], ['pull_up', 't_pull_up'], ['push_up', 't_push_up'], ['bw_split_squat', 't_squat_step'], ['hollow_hold', 't_hollow'],
    ]);
    expect(entries[3].ladderId).toBe('pistol_ladder');
    const sets = await Promise.all(entries.map((e) => db.sets.where('entryId').equals(e.id).toArray()));
    expect(sets.map((s) => s.length)).toEqual([1, 1, 1, 1, 1]);
    expect(sets.map((s) => [s[0].type, s[0].reps, s[0].seconds ?? null])).toEqual([
      ['working', null, 35], ['working', 0, null], ['working', 9, null], ['working', 5, null], ['working', null, 20],
    ]);
  });
  it('saving the same test again replaces it', async () => {
    const id = await repo.cali.startTestSession(['t_push_up'], at(19));
    await repo.cali.saveTestResult(id, 't_push_up', 9, undefined, at(19, 2));
    await repo.cali.saveTestResult(id, 't_push_up', 11, undefined, at(19, 3));
    expect((await repo.cali.openTestResults(id)).get('t_push_up')).toEqual({ value: 11 });
    expect(await db.entries.where('sessionId').equals(id).count()).toBe(1);
  });
  it('the latest results and the test history read the stored tests', async () => {
    await runExampleTest(10);
    const id2 = await repo.cali.startTestSession(['t_push_up'], at(19));
    await repo.cali.saveTestResult(id2, 't_push_up', 14, undefined, at(19, 2));
    await repo.finishSession(id2, at(19, 5));
    const latest = await repo.cali.latestTestResults(at(20));
    expect(latest.get('t_push_up')?.value).toBe(14);
    expect(latest.get('t_hollow')?.value).toBe(20); // skipped this time: the earlier result stays
    expect((await repo.cali.testHistory(at(20))).map((s) => s.results.length)).toEqual([1, 5]);
  });
  it('a test workout with nothing saved is discarded on finish', async () => {
    const id = await repo.cali.startTestSession(['t_push_up'], at(19));
    expect(await repo.finishSession(id, at(19, 5))).toBe(false);
    expect(await db.sessions.get(id)).toBeUndefined();
  });
});

describe('the test run (survives a reload, never backed up)', () => {
  it('keeps the picked and skipped tests while the workout is open', async () => {
    const id = await repo.cali.startTestSession(['t_push_up', 't_hollow'], at(19));
    await repo.cali.updateTestRun({ skipped: ['t_hollow'], warmupDone: true });
    expect(await repo.cali.getTestRun()).toEqual({ sessionId: id, picked: ['t_push_up', 't_hollow'], skipped: ['t_hollow'], warmupDone: true });
    const backup = await repo.exportBackup();
    expect(JSON.stringify(backup)).not.toContain('cali.testRun');
    await repo.deleteSession(id);
    expect(await repo.cali.getTestRun()).toBeNull();
  });
});

describe('placement in the ladder statuses (LOGIC 4.1 rule 4, CA-17)', () => {
  it('a test places ladders you have not logged; logging takes over', async () => {
    await runExampleTest();
    const { ladders, statuses } = await repo.cali.ladderStatuses(at(20));
    const step = (id: string) => {
      const st = statuses.get(id)!;
      return [ladders.find((l) => l.id === id)!.steps[st.workingIdx].exerciseId, st.source];
    };
    expect(step('push_up_ladder')).toEqual(['push_up', 'placement']);
    expect(step('pull_up_ladder')).toEqual(['negative_pull_up', 'placement']);
    expect(step('row_ladder')[0]).toBe('incline_row');
    expect(step('core_anti_extension_ladder')).toEqual(['hollow_hold', 'placement']);
    // Bulgarian split squats need a raised surface; the split squat is what the test reached anyway.
    expect(step('pistol_ladder')).toEqual(['bw_split_squat', 'placement']);

    await saveFixture(db, repo, caliSession('2026-12-20', 'push', [reps('incline_push_up', [12, 12, 12])]));
    const after = await repo.cali.ladderStatuses(at(21));
    expect(after.statuses.get('push_up_ladder')!.source).toBe('recent');
  });
  it('the free-workout prescription follows the placement', async () => {
    await runExampleTest();
    const rx = await repo.cali.nextPrescriptions(['push_up'], at(20));
    expect(rx.get('push_up')).toBeTruthy();
  });
});

describe('the results report (SPEC 13.4)', () => {
  it('a first test: profile, lines, starting steps and a beginner training level', async () => {
    const id = await runExampleTest();
    const report = (await repo.cali.testReport(id, at(19, 30)))!;
    expect([report.profile.push.level, report.profile.pull.level, report.profile.legs.level, report.profile.core.level]).toEqual([2, 2, 2, 2]);
    expect(report.before).toBeNull();
    expect(report.level).toBe('beginner');
    expect(report.typicalSets).toBe(3);
    expect(report.lines.map((l) => l.text)).toContain('Push-ups: 9, level 2');
    expect(report.starting.find((s) => s.ladder.id === 'push_up_ladder')?.action).toBe('start');
    expect(report.isLatest).toBe(true);
  });
  it('a retest shows changes and offers Move up only upwards (CA-18)', async () => {
    await saveFixture(db, repo, caliSession('2026-12-01', 'pull', [reps('negative_pull_up', [5, 5, 5])]), caliSession('2026-12-03', 'push', [reps('diamond_push_up', [8, 8, 8])]));
    await runExampleTest(10);
    const id = await repo.cali.startTestSession(['t_pull_up', 't_push_up'], at(19));
    await repo.cali.saveTestResult(id, 't_pull_up', 4, undefined, at(19, 2));
    await repo.cali.saveTestResult(id, 't_push_up', 12, undefined, at(19, 6));
    await repo.finishSession(id, at(19, 10));
    const report = (await repo.cali.testReport(id, at(19, 30)))!;
    expect(report.lines.map((l) => l.text)).toEqual(['Pull-ups 0 → 4, level 1 → 2', 'Push-ups 9 → 12, level 2']);
    expect(report.before?.pull.level).toBe(2);
    const pull = report.starting.find((s) => s.ladder.id === 'pull_up_ladder')!;
    expect(pull.action).toBe('move_up');
    expect(report.starting.find((s) => s.ladder.id === 'push_up_ladder')!.action).toBe('ahead');

    // Move up sets your step (SPEC 4.7); nothing ever moved down.
    await repo.cali.setStepOverride('pull_up_ladder', pull.ladder.steps[pull.placedIdx].exerciseId, at(19, 31));
    const { statuses } = await repo.cali.ladderStatuses(at(19, 32));
    expect(statuses.get('pull_up_ladder')).toMatchObject({ source: 'override' });
    expect(pull.ladder.steps[statuses.get('pull_up_ladder')!.workingIdx].exerciseId).toBe('pull_up');
    expect(statuses.get('push_up_ladder')!.workingIdx).toBe(3); // still diamond push-ups
  });
});

describe('test workouts in the shared analytics (LOGIC 7.1, 9.3)', () => {
  it('count at weight 1 for the heat map, and a zero result counts nothing', async () => {
    const id = await runExampleTest();
    const entries = await db.entries.where('sessionId').equals(id).toArray();
    const stat = async (ex: string) => db.entryStats.get(entries.find((e) => e.exerciseId === ex)!.id);
    expect((await stat('push_up'))!.volumeSets ?? (await stat('push_up'))!.workingSets).toBe(1);
    expect((await stat('pull_up'))!.volumeSets).toBe(0);
  });
  it('are labelled "Test · Calisthenics" in History', () => {
    expect(workoutLabel('cali', 'test', (d) => DAY_LABEL[d])).toBe('Test · Calisthenics');
  });
});

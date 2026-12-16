// C2 data checks: calisthenics records and the new-step record in the stored stats, prescription snapshots (refreshed while
// open, frozen when finished), the transition's "finish with" entry, Set my step, and Same as last time on your current step.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { planSessionRx, type RxEntry } from '@/domain/cali/sessionRx';
import { STATS_VERSION } from '@/domain/constants';
import type { EntryStat } from '@/types';
import { caliSession, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c2-${++n}`);
  repo = createRepo(db);
  await repo.init();
  await repo.cali.saveKit({ items: ['pullup_bar', 'wall'], bands: [], addedWeightsKg: [] });
});
const at = (day: number, h = 18, m = 0) => new Date(2026, 11, day, h, m);
const byEntry = (rows: EntryStat[]) => Object.fromEntries(rows.map((r) => [r.entryId, r]));

const graduation = () => [
  caliSession('2026-12-01', 'push', [reps('push_up', [15, 15, 14])]),
  caliSession('2026-12-03', 'push', [reps('push_up', [15, 15, 15])]),
  caliSession('2026-12-05', 'push', [reps('push_up', [15, 15, 15])]),
];

describe('records in the stored stats', () => {
  it('14.1: the third push-up workout carries the new-step record; the first carries no flags', async () => {
    const ids = await saveFixture(db, repo, ...graduation());
    const stats = await db.entryStats.where('exerciseId').equals('push_up').toArray();
    const of = async (sid: string) => {
      const entry = (await db.entries.where('sessionId').equals(sid).first())!;
      return stats.find((s) => s.entryId === entry.id)!;
    };
    expect((await of(ids[0])).cali).toMatchObject({ flags: [], repsBest: { '0|': 15 } });
    expect((await of(ids[1])).cali?.newStep).toBeUndefined();
    expect((await of(ids[2])).cali?.newStep).toEqual({ ladderId: 'push_up_ladder', stepExerciseId: 'push_up' });
    // Gym-side record flags are untouched by the calisthenics numbers.
    expect((await of(ids[0])).prFlags).toEqual([]);
  });

  it('rebuildAllStats gives the same stats, new step included, and the stats version is 3', async () => {
    await saveFixture(db, repo, ...graduation(), caliSession('2026-12-08', 'push', [reps('push_up', [16, 15, 15], { addedKg: 5 })]));
    const before = byEntry(await db.entryStats.toArray());
    await db.entryStats.clear();
    await repo.rebuildAllStats();
    expect(byEntry(await db.entryStats.toArray())).toEqual(before);
    expect(STATS_VERSION).toBe(3);
  });

  it('deleting the qualifying workout moves the new step away', async () => {
    const ids = await saveFixture(db, repo, ...graduation());
    await repo.deleteSession(ids[2]);
    const flagged = (await db.entryStats.toArray()).filter((s) => s.cali?.newStep);
    expect(flagged).toHaveLength(0);
  });
});

describe('prescription snapshots', () => {
  it('a new workout stores the prescription on each ladder entry; after Finish it is frozen', async () => {
    await saveFixture(db, repo, caliSession('2026-12-01', 'push', [reps('push_up', [10, 9, 8])]));
    const id = await repo.cali.startCaliSession('push', ['push_up'], at(3));
    const [entry] = await db.entries.where('sessionId').equals(id).toArray();
    expect(entry.prescription).toMatchObject({ ruleId: 'C2', sets: 3, targets: [10, 9, 9], range: { min: 5, max: 15 }, restS: 120 });
    await repo.logSet(entry.id, { weightKg: null, reps: 10 }, at(3, 18, 5));
    await repo.finishSession(id, at(3, 19));
    const frozen = (await db.entries.get(entry.id))!.prescription;
    // A later workout changes the live prescription, never the finished one's snapshot.
    await saveFixture(db, repo, caliSession('2026-12-05', 'push', [reps('push_up', [14, 14, 14])]));
    await repo.cali.refreshSessionRx(id, at(6));
    expect((await db.entries.get(entry.id))!.prescription).toEqual(frozen);
    expect((await repo.cali.prescriptionFor(entry.id, at(6)))!.prescription!.targets).toEqual([10, 9, 9]);
  });

  it('14.2: diamond push-ups below range after push-ups were finished get a linked "finish with" push-ups entry', async () => {
    await saveFixture(db, repo, ...graduation(), caliSession('2026-12-08', 'push', [reps('diamond_push_up', [4, 3, 3])]));
    const id = await repo.cali.startCaliSession('push', ['diamond_push_up'], at(10));
    const rows = await db.entries.where('sessionId').equals(id).sortBy('order');
    expect(rows.map((r) => r.exerciseId)).toEqual(['diamond_push_up', 'push_up']);
    expect(rows[1]).toMatchObject({ transitionOf: rows[0].id, prescription: { ruleId: 'TRANSITION', sets: 1, targets: [15] } });
    expect(rows[0].prescription).toMatchObject({ ruleId: 'TRANSITION', sets: 2, targets: [5, 5] });
    // Opening it again changes nothing.
    await repo.cali.refreshSessionRx(id, at(10, 18, 5));
    expect(await db.entries.where('sessionId').equals(id).count()).toBe(2);
    const live = await repo.cali.prescriptionFor(rows[1].id, at(10));
    expect(live!.prescription).toMatchObject({ exerciseId: 'push_up', targets: [15] });
  });

  it('the planner removes an empty "finish with" entry no longer wanted, and keeps one with sets as an ordinary entry', () => {
    const main: RxEntry = { id: 'm', exerciseId: 'diamond_push_up', order: 0, setCount: 0 };
    const linkedEmpty: RxEntry = { id: 't', exerciseId: 'push_up', order: 1, transitionOf: 'm', setCount: 0 };
    expect(planSessionRx([main, linkedEmpty], () => null).remove).toEqual(['t']);
    expect(planSessionRx([main, { ...linkedEmpty, setCount: 2 }], () => null).detach).toEqual(['t']);
    expect(planSessionRx([{ ...linkedEmpty, transitionOf: 'gone' }], () => null).remove).toEqual(['t']);
  });
});

describe('Set my step and Same as last time', () => {
  it('Set my step changes the working step and the next prescription starts at the bottom of its range (CA-15)', async () => {
    await saveFixture(db, repo, caliSession('2026-12-01', 'push', [reps('push_up', [10, 10, 10])]));
    await repo.cali.setStepOverride('push_up_ladder', 'diamond_push_up', at(2));
    const { statuses } = await repo.cali.ladderStatuses(at(3));
    expect(statuses.get('push_up_ladder')).toMatchObject({ workingExerciseId: 'diamond_push_up', source: 'override' });
    const id = await repo.cali.startCaliSession('push', ['diamond_push_up'], at(3));
    const [entry] = await db.entries.where('sessionId').equals(id).toArray();
    expect(entry.prescription).toMatchObject({ ruleId: 'CALIBRATE', targets: [5, 5, 5] });
  });

  it('Same as last time uses your current step and says so', async () => {
    await saveFixture(db, repo, caliSession('2026-12-01', 'push', [reps('push_up', [10, 10, 10])]), caliSession('2026-12-03', 'pull', [reps('pull_up', [5, 5, 5])]));
    await saveFixture(db, repo, caliSession('2026-12-05', 'push', [reps('diamond_push_up', [6, 6, 6])]));
    // The last Push workout had diamond push-ups; go back one to a workout of push-ups only.
    await saveFixture(db, repo, caliSession('2026-12-07', 'push', [reps('incline_push_up', [12, 12])]));
    const r = (await repo.cali.startLikeWithSteps('push', at(9)))!;
    const rows = await db.entries.where('sessionId').equals(r.id).sortBy('order');
    expect(rows.map((x) => x.exerciseId)).toEqual(['diamond_push_up']);
    expect(r.note).toBe('Using close-grip (diamond) push-ups instead of incline push-ups (hands elevated): you moved up.');
  });
});

describe('summary', () => {
  it('shows ladder progress, the first time on a step, and next time', async () => {
    await saveFixture(db, repo, caliSession('2026-12-01', 'push', [reps('push_up', [10, 10, 10])]));
    const [id] = await saveFixture(db, repo, caliSession('2026-12-03', 'push', [reps('push_up', [12, 12, 12]), reps('incline_push_up', [15, 15, 15])]));
    const sum = await repo.cali.sessionSummary(id, at(4));
    expect(sum.progress.map((l) => l.text)).toEqual(['Push-up ladder: 50% → 70%']);
    const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
    expect(sum.startedStep.has(entries[1].id)).toBe(true); // incline push-ups: first time
    expect(sum.startedStep.has(entries[0].id)).toBe(false);
    expect(sum.next.get(entries[0].id)).toMatchObject({ ruleId: 'C2', targets: [13, 12, 12] });
  });
});

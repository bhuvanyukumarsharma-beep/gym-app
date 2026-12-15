// C1a data checks: training mode on app start, the Home card flags, Your usual and Same as last time per focus.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { caliSession, hold, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c1a-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (day: number, h = 18) => new Date(2026, 11, day, h, 0);

describe('training mode on app start', () => {
  it("an owner with gym data and no mode gets 'gym' and the What's new card, once", async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], at(1));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 10 }, at(1));
    await repo.finishSession(id, at(1, 19));
    await repo.cali.applyStartupMode();
    expect((await repo.getSettings()).trainingMode).toBe('gym');
    expect((await repo.cali.getHomeFlags()).whatsNew).toBe('pending');
    await repo.cali.dismissWhatsNew();
    await repo.cali.applyStartupMode();
    expect((await repo.cali.getHomeFlags()).whatsNew).toBe('dismissed');
  });

  it('a fresh install keeps no mode; once it has data it becomes gym without the What\'s new card', async () => {
    await repo.cali.applyStartupMode();
    expect((await repo.getSettings()).trainingMode).toBeUndefined();
    await repo.saveBodyWeight(80, at(2));
    await repo.cali.applyStartupMode();
    expect((await repo.getSettings()).trainingMode).toBe('gym');
    expect((await repo.cali.getHomeFlags()).whatsNew).toBeUndefined();
  });

  it('keeps the rest of your settings when it sets the mode', async () => {
    await repo.saveSettings({ theme: 'dark', rirEnabled: true });
    await repo.saveBodyWeight(80, at(2));
    await repo.cali.applyStartupMode();
    const s = await repo.getSettings();
    expect(s).toMatchObject({ theme: 'dark', rirEnabled: true, trainingMode: 'gym' });
  });

  it('the Try calisthenics link can be dismissed', async () => {
    expect((await repo.cali.getHomeFlags()).tryDismissed).toBe(false);
    await repo.cali.dismissTryLink();
    expect((await repo.cali.getHomeFlags()).tryDismissed).toBe(true);
  });
});

describe('free workouts per focus (spec 5)', () => {
  async function pullHistory() {
    await saveFixture(db, repo,
      caliSession('2026-12-01', 'pull', [reps('negative_pull_up', [5, 5]), reps('incline_row', [10]), hold('hollow_hold', [20])]),
      caliSession('2026-12-03', 'push', [reps('push_up', [10, 10])]),
      caliSession('2026-12-05', 'pull', [reps('incline_row', [10]), reps('negative_pull_up', [5, 4])]),
      caliSession('2026-12-08', 'pull', [reps('negative_pull_up', [6]), reps('scapular_pull_up', [8])]),
    );
  }

  it('the picker\'s last-time line reads the newest finished workout of each exercise, in set order', async () => {
    await pullHistory();
    await repo.startSession('cali', ['negative_pull_up'], at(12)); // open workouts never count
    const last = await repo.cali.lastSets();
    expect(last.get('negative_pull_up')?.date).toBe('2026-12-08');
    expect(last.get('negative_pull_up')?.sets.map((x) => x.reps)).toEqual([6]);
    expect(last.get('incline_row')?.date).toBe('2026-12-05');
    expect(last.get('hollow_hold')?.sets.map((x) => x.seconds)).toEqual([20]);
    expect(last.has('pull_up')).toBe(false);
  });

  it('Your usual is 2 of the last 4 workouts of that focus, by median position', async () => {
    await pullHistory();
    expect(await repo.cali.usualFor('pull')).toEqual(['negative_pull_up', 'incline_row']);
    expect(await repo.cali.usualFor('push')).toEqual([]); // only one push workout
    expect(await repo.usualFor('pull')).toEqual([]); // the gym Pull day never sees calisthenics workouts
  });

  it('Same as last time starts a calisthenics workout with the last one of that focus', async () => {
    await pullHistory();
    expect(await repo.cali.lastSessionExercises('pull')).toEqual(['negative_pull_up', 'scapular_pull_up']);
    const id = (await repo.cali.startLike('pull', at(10)))!;
    const s = (await db.sessions.get(id))!;
    expect(s).toMatchObject({ day: 'cali', caliFocus: 'pull', status: 'active' });
    expect((await db.entries.where('sessionId').equals(id).sortBy('order')).map((e) => e.exerciseId)).toEqual(['negative_pull_up', 'scapular_pull_up']);
    await expect(repo.cali.startLike('pull', at(10))).rejects.toThrow(/already open/);
  });

  it('nothing to repeat: null', async () => {
    expect(await repo.cali.startLike('legs', at(10))).toBeNull();
  });
});

// C2b data checks: "Put it on a ladder" and Remove through the repo, and a deleted exercise leaving its ladder.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { blankCaliForm } from '@/domain/cali/custom';
import type { ExerciseForm } from '@/domain/exercises';
import { caliSession, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c2b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});
const at = (day: number) => new Date(2026, 11, day, 18, 0);
const form = (name: string): ExerciseForm => ({ ...blankCaliForm(name), primary: ['chest_lower'], caliForm: { family: 'push_horizontal', addLoadOk: false, needs: [] } });

async function mine(name: string): Promise<string> {
  const r = await repo.createCustomExercise(form(name));
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.id;
}
const steps = async () => (await repo.cali.ladderStatuses(at(20))).ladders.find((l) => l.id === 'push_up_ladder')!.steps.map((s) => s.exerciseId);

describe('your exercise on a ladder', () => {
  it('goes in after the chosen step, can be moved, and Remove takes it off', async () => {
    const id = await mine('Ring push-up');
    await repo.cali.putOnLadder(id, 'push_up_ladder', 'push_up');
    expect((await steps()).slice(2, 5)).toEqual(['push_up', id, 'diamond_push_up']);
    await repo.cali.putOnLadder(id, 'push_up_ladder', 'diamond_push_up');
    expect((await steps()).filter((s) => s === id)).toHaveLength(1);
    expect((await steps()).indexOf(id)).toBe(4);
    await repo.cali.takeOffLadder(id);
    expect(await steps()).not.toContain(id);
    expect(await repo.cali.getLadderEdits()).toEqual({});
  });

  it('its sets move you along the ladder like a seed step', async () => {
    const id = await mine('Ring push-up');
    await repo.cali.putOnLadder(id, 'push_up_ladder', 'push_up');
    await saveFixture(db, repo, caliSession('2026-12-01', 'push', [reps(id, [15, 15, 15])]), caliSession('2026-12-03', 'push', [reps(id, [15, 15, 15])]));
    const { statuses } = await repo.cali.ladderStatuses(at(5));
    expect(statuses.get('push_up_ladder')).toMatchObject({ workingIdx: 3, workingExerciseId: id, readyToMoveUp: true });
  });

  it('a deleted exercise drops out of the ladder', async () => {
    const id = await mine('Ring push-up');
    await repo.cali.putOnLadder(id, 'push_up_ladder', 'push_up');
    const res = await repo.deleteCustomExercise(id);
    expect(res.ok).toBe(true);
    expect(await steps()).not.toContain(id);
  });
});

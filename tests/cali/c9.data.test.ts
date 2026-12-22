// C9 through the repo: the Coach payload in each training mode, from a real database, and what is never sent.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { buildCoachPayload } from '@/domain/coach';
import { CUSTOM_EXERCISE_NAME } from '@/domain/cali/coachBlock';
import { blankCaliForm } from '@/domain/cali/custom';
import { validatePayload } from '@/domain/coachSchema';
import type { TrainingMode } from '@/types';
import { caliSession, gtg, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let db: GymDB;
let repo: Repo;
const NOW = new Date(2026, 11, 16, 20, 0); // Wednesday 16 December 2026
const TODAY = '2026-12-16';
const FULL = { items: ['floor', 'wall', 'pullup_bar', 'dip_bars', 'raised_surface', 'low_bar'] as never, bands: [], addedWeightsKg: [] };

beforeEach(async () => {
  resetIds();
  db = new GymDB(`c9-${Math.random()}`);
  repo = createRepo(db);
  await repo.init();
  await repo.cali.saveKit(FULL);
  await saveFixture(
    db, repo,
    caliSession('2026-12-07', 'push', [reps('push_up', [10, 10, 9])]),
    caliSession('2026-12-11', 'push', [reps('push_up', [12, 11, 11])]),
    caliSession('2026-12-14', 'push', [reps('push_up', [13, 12, 12])]),
    gtg('pull_up', '2026-12-15T09:00', 3),
  );
});
afterEach(async () => {
  await repo.refreshSuggestions([]);
  db.close();
});

const payloadIn = async (mode: TrainingMode) => {
  await repo.saveSettings({ trainingMode: mode });
  return buildCoachPayload(await repo.coachPayloadInputs(NOW), TODAY);
};

describe('Coach payload from the database (CA-33)', () => {
  it('Gym mode sends no calisthenics block', async () => {
    const p = await payloadIn('gym');
    expect(p.cali).toBeUndefined();
    expect(validatePayload(p).ok).toBe(true);
  });

  it('Calisthenics and Both mode send the block, with the plan, and it validates', async () => {
    await repo.cali.createPlan({ goalId: 'general_strength', days: 3, minutes: 45, preferredDays: [1, 3, 5], mode: 'cali' }, new Date(2026, 11, 14, 9));
    for (const mode of ['cali', 'both'] as const) {
      const p = await payloadIn(mode);
      const check = validatePayload(p);
      expect(check.ok ? 'ok' : check.reason).toBe('ok');
      expect(p.cali?.trainingMode).toBe(mode);
      expect(p.cali?.ladders.map((l) => l.name)).toContain('Push-up ladder');
      expect(p.cali?.ladders.find((l) => l.name === 'Push-up ladder')?.lastScores).toEqual([12, 11, 9]);
      expect(p.cali?.gtgThisWeek).toEqual({ sets: 1, reps: 3, seconds: 0 });
      expect(p.cali?.plan).toMatchObject({ block: 1, week: 1, plannedPerWeek: 3, deload: false });
      expect(p.cali?.plan?.template.length).toBeGreaterThan(0);
      expect(p.last14Days.every((d) => d.day === 'cali')).toBe(true);
    }
  });

  it('a custom calisthenics exercise is sent as "Custom exercise", never by its name', async () => {
    const r = await repo.createCustomExercise({ ...blankCaliForm('Backyard tree hang'), primary: ['lats'], caliForm: { family: 'pull_vertical', addLoadOk: false, needs: [] } });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    const id = r.id;
    await saveFixture(db, repo, caliSession('2026-12-15', 'pull', [reps(id, [8, 8, 8])]));
    const p = await payloadIn('both');
    const text = JSON.stringify(p);
    expect(text).not.toContain('Backyard tree hang');
    expect(p.lastSession?.exercises.map((e) => e.name)).toEqual([CUSTOM_EXERCISE_NAME]);
  });
});

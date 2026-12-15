// Calisthenics sessions added on top of the gym regression history (tests/cali/gymRegression.test.ts). Only
// calisthenics-only exercises, so every per-exercise gym output stays the same; shared weekly sets grow by exactly
// `thisWeek`, worked out here from the seed's muscles and the LOGIC 7.1 weights (GTG 0, mobility 0, circuit 0.5).
import type { GymDB } from '@/data/db';
import type { Repo } from '@/data/repo';
import { addDays, weekStartMonday } from '@/domain/chart';
import { CALI_CONDITIONING_SET_WEIGHT } from '@/domain/cali/constants';
import type { IsoDate } from '@/types';
import { caliSession, gtg, reps, saveFixture, type FixtureSession } from './builders';

export async function addCaliSessions(db: GymDB, repo: Repo, today: IsoDate): Promise<{ thisWeek: Record<string, number> }> {
  const monday = weekStartMonday(today);
  const lastWeek = addDays(monday, -7);
  const sessions: FixtureSession[] = [
    // last week: does not touch this week's numbers
    caliSession(addDays(lastWeek, 2), 'pull', [reps('archer_row', [8, 8, 8])], { time: '07:00' }),
    // this week, Monday morning: straight sets count 1, the mobility drill counts 0
    caliSession(monday, 'upper', [reps('scapular_push_up', [10, 10]), reps('archer_push_up', [8, 8, 8]), reps('feet_elevated_row', [10, 10, 10])], { time: '07:00' }),
    // this week, Tuesday: three grease-the-groove sets count 0
    gtg('negative_pull_up', `${addDays(monday, 1)}T09:00`, 3),
    gtg('negative_pull_up', `${addDays(monday, 1)}T12:00`, 3),
    gtg('negative_pull_up', `${addDays(monday, 1)}T15:00`, 3),
    // this week, today: a circuit counts 0.5 a set
    caliSession(today, 'conditioning', [reps('knee_push_up', [15, 15]), reps('incline_row', [12, 12])], { format: 'circuit', time: '07:00' }),
  ];
  await saveFixture(db, repo, ...sessions);

  const weight = (s: FixtureSession, family: string | undefined, isGtg: boolean) =>
    isGtg || family === 'mobility' ? 0 : s.format === 'circuit' ? CALI_CONDITIONING_SET_WEIGHT : 1;
  const thisWeek: Record<string, number> = {};
  for (const s of sessions) {
    if (s.date < monday || s.date > today) continue;
    for (const e of s.entries) {
      const ex = (await db.exercises.get(e.exerciseId))!;
      const n = e.sets.reduce((sum, set) => sum + weight(s, ex.cali?.family, set.gtg === true), 0);
      if (n === 0) continue;
      for (const m of ex.primary) thisWeek[m] = (thisWeek[m] ?? 0) + n;
      for (const m of ex.secondary) thisWeek[m] = (thisWeek[m] ?? 0) + n * 0.5;
    }
  }
  return { thisWeek };
}

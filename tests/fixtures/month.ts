import { SEED } from '@/data/seed';
import { DEFAULT_GYM } from '@/domain/loads';
import type { RuleContext } from '@/domain/rules/engine';
import type { EntryStat, MuscleId, SessionDay } from '@/types';

/**
 * A month of training, small enough to work out by hand. Today is Thursday 2026-11-12, so this week began Monday 2026-11-09.
 *
 * Every full week (Mon, Tue, Thu) is:
 *   Mon push  Barbell Bench Press   4 sets (main: mid and lower chest; helping: upper chest, front delts, triceps)
 *   Tue pull  Barbell Bent-Over Row 3 sets (main: lats, mid back; helping: rear delts, biceps, lower back, forearms)
 *             Barbell Curl          3 sets (main: biceps; helping: forearms)
 *   Thu legs  Barbell Back Squat    4 sets (main: quads, glutes; helping: inner thigh, hamstrings, lower back)
 *             Lying Leg Curl        2 sets (main: hamstrings; helping: calves)
 * The week of 9 Nov has only Mon and Tue so far.
 *
 * A set on a main muscle counts 1, on a helping muscle 0.5 (logic 6).
 */
export const TODAY = '2026-11-12';
export const BENCH = 'barbell_bench_press';
export const ROW = 'barbell_row';
export const CURL = 'barbell_curl';
export const SQUAT = 'back_squat';
export const LEG_CURL = 'lying_leg_curl';

export const MONDAYS = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'] as const;

let n = 0;
const stat = (exerciseId: string, date: string, workingSets: number, bestE1rm: number, prFlags: EntryStat['prFlags'] = []): EntryStat => ({
  entryId: `m${++n}`, exerciseId, date, workingSets, topLoadKg: 60, bestE1rm, volumeKg: workingSets * 600, bestReps: 10, repsBySet: Array(workingSets).fill(10), bestRepsByLoad: {}, prFlags,
});

const addDays = (d: string, k: number) => new Date(Date.parse(`${d}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);

/** e1RM by week: bench 80, 82, 84, 86 (rising 2 a week); curl 30, 31, 32, 33; row 70 flat; squat 100, 98, 96 (falling); leg curl 40 flat. */
export function monthFixture() {
  const stats: EntryStat[] = [];
  const sessions: { id: string; date: string; day: SessionDay; isDeload: boolean }[] = [];
  MONDAYS.forEach((monday, i) => {
    const day = (k: number, d: SessionDay) => {
      const date = addDays(monday, k);
      sessions.push({ id: `s${i}${k}`, date, day: d, isDeload: false });
      return date;
    };
    const mon = day(0, 'push');
    stats.push(stat(BENCH, mon, 4, 80 + 2 * i, i === 0 ? [] : ['e1rm']));
    const tue = day(1, 'pull');
    stats.push(stat(ROW, tue, 3, 70), stat(CURL, tue, 3, 30 + i, i === 0 ? [] : ['e1rm']));
    if (i < 3) {
      const thu = day(3, 'legs');
      stats.push(stat(SQUAT, thu, 4, 100 - 2 * i), stat(LEG_CURL, thu, 2, 40));
    }
  });
  return { stats, sessions };
}

/** What one full week adds up to, worked out by hand from the comment at the top. Regions not listed have 0. */
export const FULL_WEEK_SETS: Partial<Record<MuscleId, number>> = {
  chest_lower: 4, chest_upper: 2, delt_front: 2, triceps: 2,
  lats: 3, upper_back: 3, delt_rear: 1.5, biceps: 4.5, lower_back: 3.5, forearms: 3,
  quads: 4, glutes: 4, adductors: 2, hamstrings: 4, calves: 1,
};

const muscleName = (id: MuscleId) => SEED.muscleRegions.find((r) => r.id === id)?.label ?? id;

/** A rule context over the month, as of `today`. */
export function monthContext(over: { today?: string; stats?: EntryStat[]; sessions?: ReturnType<typeof monthFixture>['sessions']; logs?: RuleContext['history']['logs']; profile?: RuleContext['profile'] } = {}): RuleContext {
  const base = monthFixture();
  const stats = over.stats ?? base.stats;
  const byEx = new Map<string, EntryStat[]>();
  for (const s of [...stats].sort((a, b) => (a.date < b.date ? -1 : 1))) byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) ?? []), s]);
  return {
    today: over.today ?? TODAY,
    exercises: new Map(SEED.exercises.map((e) => [e.id, e])),
    regions: SEED.muscleRegions,
    history: { stats, statsByExercise: byEx, sessions: over.sessions ?? base.sessions, entries: [], felt: [], pain: [], logs: over.logs ?? [], past: new Map() },
    gym: DEFAULT_GYM,
    stackSteps: new Map(),
    settings: {},
    profile: over.profile ?? null,
    labels: { muscle: muscleName },
    focus: null,
  };
}

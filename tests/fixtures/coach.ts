// Small, hand-made training history for the coach tests.
import { MUSCLES } from '@/data/seed';
import type { CoachInput } from '@/domain/coach';
import type { CoachReply } from '@/domain/coachSchema';
import type { EntryStat, Exercise, FeltMark, PainMark, SetRow, Suggestion } from '@/types';

type Ex = Pick<Exercise, 'name' | 'primary' | 'secondary' | 'category'>;

export const EXERCISES = new Map<string, Ex>([
  ['bench', { name: 'Barbell Bench Press', primary: ['chest_lower'], secondary: ['chest_upper', 'delt_front', 'triceps'], category: 'compound' }],
  ['row', { name: 'Barbell Row', primary: ['lats', 'upper_back'], secondary: ['biceps', 'delt_rear'], category: 'compound' }],
  ['squat', { name: 'Back Squat', primary: ['quads', 'glutes'], secondary: ['adductors', 'lower_back'], category: 'compound' }],
  ['curl', { name: 'Dumbbell Curl', primary: ['biceps'], secondary: ['forearms'], category: 'isolation' }],
  ['press', { name: 'Overhead Press', primary: ['delt_front'], secondary: ['triceps', 'delt_side'], category: 'compound' }],
  ['dl', { name: 'Deadlift', primary: ['hamstrings', 'glutes', 'lower_back'], secondary: ['upper_back'], category: 'compound' }],
  ['lp', { name: 'Leg Press', primary: ['quads'], secondary: ['glutes'], category: 'compound' }],
  ['pull', { name: 'Pull-up', primary: ['lats'], secondary: ['biceps'], category: 'compound' }],
]);

interface Plan {
  date: string;
  day: 'push' | 'pull' | 'legs' | 'other';
  /** exercise id → sets as [kg, reps] */
  work: [string, [number, number][]][];
}

/** Builds sessions, entries, sets and stats (simple numbers: e1RM = kg × (1 + reps / 30), as Epley). */
export function history(plans: Plan[], extra: Partial<CoachInput> = {}): CoachInput {
  const sessions: CoachInput['sessions'][number][] = [];
  const entries: CoachInput['entries'][number][] = [];
  const sets: (SetRow & { note?: string })[] = [];
  const stats: EntryStat[] = [];
  plans.forEach((p, i) => {
    const sid = `s${i + 1}`;
    sessions.push({ id: sid, date: p.date, startedAt: `${p.date}T18:00:00+05:30`, day: p.day });
    p.work.forEach(([ex, rows], j) => {
      const eid = `${sid}e${j + 1}`;
      entries.push({ id: eid, sessionId: sid, exerciseId: ex, order: j });
      rows.forEach(([kg, reps], k) =>
        sets.push({ id: `${eid}x${k}`, entryId: eid, order: k, type: 'working', typeSource: 'auto', weightKg: kg, reps, completedAt: `${p.date}T18:${String(10 + k).padStart(2, '0')}:00+05:30`, note: 'secret note text' }),
      );
      const top = Math.max(...rows.map((r) => r[0]));
      stats.push({
        entryId: eid,
        exerciseId: ex,
        date: p.date,
        workingSets: rows.length,
        totalSets: rows.length,
        topLoadKg: top,
        bestE1rm: Math.max(...rows.map(([kg, reps]) => kg * (1 + reps / 30))),
        volumeKg: rows.reduce((n, [kg, reps]) => n + kg * reps, 0),
        bestReps: Math.max(...rows.map((r) => r[1])),
        repsBySet: rows.map((r) => r[1]),
        bestRepsByLoad: { [String(top)]: Math.max(...rows.filter((r) => r[0] === top).map((r) => r[1])) },
        prFlags: [],
      });
    });
  });
  return {
    sessions,
    entries,
    stats,
    sets,
    felt: [],
    pain: [],
    logs: [],
    exercises: EXERCISES,
    regions: MUSCLES,
    goal: 'gain',
    suggestions: [],
    ...extra,
  };
}

/** Three weeks of push / pull / legs ending on Wednesday 18 November 2026. */
export const PPL: Plan[] = [
  { date: '2026-10-29', day: 'push', work: [['bench', [[60, 10], [60, 10], [60, 9]]], ['press', [[40, 8], [40, 8]]]] },
  { date: '2026-10-31', day: 'pull', work: [['row', [[60, 10], [60, 10]]], ['curl', [[12, 12], [12, 11]]]] },
  { date: '2026-11-02', day: 'legs', work: [['squat', [[80, 8], [80, 8], [80, 7]]], ['lp', [[120, 12]]]] },
  { date: '2026-11-05', day: 'push', work: [['bench', [[62.5, 8], [62.5, 8], [62.5, 7]]], ['press', [[40, 9], [40, 8]]]] },
  { date: '2026-11-09', day: 'pull', work: [['row', [[62.5, 9], [62.5, 9]]], ['pull', [[0, 8], [0, 7]]]] },
  { date: '2026-11-12', day: 'legs', work: [['squat', [[82.5, 8], [82.5, 7]]], ['dl', [[100, 5], [100, 5]]]] },
  { date: '2026-11-16', day: 'push', work: [['bench', [[62.5, 10], [62.5, 9], [62.5, 9]]], ['press', [[42.5, 6]]]] },
];

export const TODAY = '2026-11-18';

export const felt = (entryId: string, muscleId: FeltMark['muscleId'], level: 1 | 2, source: FeltMark['source'] = 'edited'): FeltMark => ({ entryId, muscleId, level, source });

export function painMark(id: string, over: Partial<PainMark> = {}): PainMark {
  return {
    id,
    sessionId: 's7',
    entryId: 's7e1',
    kind: 'joint',
    locationId: 'shoulder',
    side: 'r',
    severity: 2,
    type: 'joint',
    note: 'private pain note',
    createdAt: '2026-11-16T18:30:00+05:30',
    ...over,
  };
}

export function suggestion(id: string, over: Partial<Suggestion> = {}): Suggestion {
  return {
    id,
    ruleId: 'G1',
    targetId: id,
    priority: 3,
    message: 'Bench press has stalled for 4 workouts.',
    why: [{ label: 'Last 4', value: '62.5 × 8, 8, 9, 10' }],
    fingerprint: id,
    createdAt: '2026-11-16T19:00:00+05:30',
    ...over,
  };
}

export const VALID_REPLY: CoachReply = {
  schemaVersion: 1,
  headline: 'Bench press is moving: 62.5 kg × 10 on Monday',
  summary: 'Three weeks of steady push, pull and legs. Bench went from 60 kg to 62.5 kg for 10. Legs got two sessions in 14 days.',
  wins: ['Bench press 62.5 kg × 10, up from 8 reps on 5 November.'],
  improvements: [
    { title: 'Add a hamstring movement', why: 'Hamstrings had 2 sets this week against a target of 6 to 12.', action: 'Add 3 sets of Romanian deadlifts on your next legs day.', area: 'volume' },
  ],
  watchOut: null,
  dataNote: null,
};

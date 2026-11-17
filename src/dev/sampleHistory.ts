// SAMPLE_DATA_DEV_ONLY — this folder is imported only behind `import.meta.env.DEV` (Settings), so it never reaches a production build.
// scripts/check-no-sample.mjs fails the build check if the marker above shows up in dist/.
import { addDays, weekStartMonday } from '@/domain/chart';
import type { BodyLog, Entry, Exercise, FeltMark, IsoDate, MuscleId, PainMark, Session, SessionDay, SetRow } from '@/types';

export interface SampleData {
  sessions: Session[];
  entries: Entry[];
  sets: SetRow[];
  felt: FeltMark[];
  pain: PainMark[];
  bodyLogs: BodyLog[];
}

/** Small deterministic random numbers, so the same call always gives the same sample. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** One exercise per distinct main muscle for a day, compound ones first, using plain kg-and-reps lifts only. */
function pick(exercises: readonly Exercise[], day: 'push' | 'pull' | 'legs', count: number): Exercise[] {
  const ok = exercises.filter((e) => e.day === day && !e.hidden && e.measure === 'reps' && (e.loadType === 'total' || e.loadType === 'per_hand') && !e.unilateral);
  const sorted = [...ok.filter((e) => e.category === 'compound'), ...ok.filter((e) => e.category === 'isolation')];
  const seen = new Set<string>();
  const out: Exercise[] = [];
  for (const e of sorted) {
    const key = e.primary[0];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
    if (out.length === count) break;
  }
  return out;
}

const startLoad = (e: Exercise): number => (e.category === 'compound' ? (e.loadType === 'per_hand' ? 22.5 : 50) : e.loadType === 'per_hand' ? 10 : 25);

/**
 * Twelve weeks of push, pull and legs ending on `today`: loads that rise with noise, two stalled lifts, one deload week,
 * felt marks, a few pain marks and a weigh-in every second day with a measurement each week. Deterministic.
 * Returns raw rows; the caller stores them and rebuilds the statistics.
 */
export function generateSample(exercises: readonly Exercise[], today: IsoDate, weeks = 12): SampleData {
  const rand = rng(2026);
  const plan: Record<'push' | 'pull' | 'legs', Exercise[]> = { push: pick(exercises, 'push', 6), pull: pick(exercises, 'pull', 6), legs: pick(exercises, 'legs', 5) };
  const stalled = new Set([plan.push[0]?.id, plan.legs[1]?.id]);
  const firstMonday = addDays(weekStartMonday(today), -7 * (weeks - 1));
  const deloadWeek = weeks - 4;
  const out: SampleData = { sessions: [], entries: [], sets: [], felt: [], pain: [], bodyLogs: [] };
  const timesDone = new Map<string, number>();
  const id = (kind: string, n: number) => `sample-${kind}-${n}`;
  let sn = 0;
  let en = 0;
  let setN = 0;

  // Mon push, Tue pull, Thu legs, and on odd weeks a Saturday push.
  const week: [number, SessionDay][] = [[0, 'push'], [1, 'pull'], [3, 'legs']];
  for (let w = 0; w < weeks; w++) {
    const days: [number, SessionDay][] = w % 2 === 1 ? [...week, [5, 'push']] : week;
    for (const [offset, day] of days) {
      const date = addDays(firstMonday, w * 7 + offset);
      if (date > today) continue;
      const isDeload = w === deloadWeek;
      const sid = id('s', ++sn);
      out.sessions.push({ id: sid, day, startedAt: `${date}T18:00:00+05:30`, endedAt: `${date}T19:05:00+05:30`, status: 'finished', isDeload });
      (plan[day as 'push' | 'pull' | 'legs'] ?? []).forEach((ex, order) => {
        const n = timesDone.get(ex.id) ?? 0;
        timesDone.set(ex.id, n + 1);
        // Five years of sample data would climb past any real weight, so the progression starts over every 90 workouts of a lift.
        const grown = stalled.has(ex.id) ? Math.min(n, 4) : n % 90;
        let load = startLoad(ex) + Math.floor(grown / 2) * 2.5 + (rand() < 0.3 ? 2.5 : 0);
        if (isDeload) load = Math.max(5, Math.round((load * 0.85) / 2.5) * 2.5);
        const eid = id('e', ++en);
        out.entries.push({ id: eid, sessionId: sid, exerciseId: ex.id, order, date });
        const reps = [10, 9, 8].map((r) => Math.max(5, r - (rand() < 0.25 ? 1 : 0) - (stalled.has(ex.id) ? 1 : 0)));
        reps.forEach((r, i) => {
          out.sets.push({ id: id('x', ++setN), entryId: eid, order: i + 1, type: 'working', typeSource: 'auto', weightKg: load, reps: r, completedAt: `${date}T18:${String(10 + order * 8 + i * 2).padStart(2, '0')}:00+05:30` });
        });
        // Felt: the main muscles most of the time, a secondary sometimes; some maps are left on the default.
        const edited = rand() < 0.75;
        const marks: [MuscleId, 1 | 2][] = [...ex.primary.map((m): [MuscleId, 1 | 2] => [m, 2]), ...ex.secondary.filter(() => rand() < 0.5).map((m): [MuscleId, 1 | 2] => [m, 1])];
        for (const [muscleId, level] of marks) {
          if (edited && rand() < 0.15) continue; // sometimes you did not feel it
          out.felt.push({ entryId: eid, muscleId, level, source: edited ? 'edited' : 'default' });
        }
      });
    }
  }

  // A few pain marks, on recent workouts so the Pain heat map has something to show.
  const recent = out.sessions.slice(-6);
  const painAt = (i: number, mark: Omit<PainMark, 'id' | 'sessionId' | 'entryId' | 'createdAt'>, n: number) => {
    const s = recent[i];
    if (s) out.pain.push({ ...mark, id: id('p', n), sessionId: s.id, entryId: null, createdAt: `${s.startedAt.slice(0, 10)}T18:40:00+05:30` });
  };
  painAt(1, { kind: 'muscle', locationId: 'delt_front', side: 'r', severity: 1 }, 1);
  painAt(3, { kind: 'muscle', locationId: 'delt_front', side: 'r', severity: 2 }, 2);
  painAt(2, { kind: 'joint', locationId: 'knee', side: 'l', severity: 2, type: 'joint' }, 3);

  // Weigh-ins every second day, drifting up about 0.2 kg a week, and the four measurements each Monday.
  const days = weeks * 7;
  for (let i = 0; i < days; i += 2) {
    const date = addDays(firstMonday, i);
    if (date > today) break;
    const log: BodyLog = { id: id('b', i), date, weightKg: Math.round((74 + (i / 7) * 0.2 + (rand() - 0.5) * 1.2) * 10) / 10 };
    if (i % 14 === 0) Object.assign(log, { waistCm: 82 + Math.round((rand() - 0.5) * 2), chestCm: 100 + Math.round(i / 28), armCm: 35 + Math.round(i / 56), thighCm: 58 });
    out.bodyLogs.push(log);
  }
  return out;
}

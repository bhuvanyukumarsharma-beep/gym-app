import { countsAsSet, setVolumeKg, type CalcExercise, type CalcSet } from './calc';
import { PICKER_COLLAPSE_OVER, STALE_SESSION_HOURS, USUAL_LOOKBACK_SESSIONS, USUAL_MIN_APPEARANCES, USUAL_MIN_SESSIONS, WARMUP_PCT } from './constants';
import type { Day, Exercise, IsoDate, IsoDateTime, SessionDay, SetRow } from '@/types';

export interface SessionStats {
  /** Counted sets (working and failure; a left/right pair is one). Warm-ups and drop sets are left out. */
  workingSets: number;
  /** Every set you logged, warm-ups included; a left/right pair is one. */
  totalSets: number;
  exercises: number;
  volumeKg: number;
}

/**
 * Totals for a workout. Volume uses the load-type rules in calc.ts (so `bodyweightKg`, your weight that day, matters for
 * bodyweight and assisted lifts).
 */
export function sessionStats(
  entries: { exerciseId: string; sets: CalcSet[] }[],
  exerciseById: ReadonlyMap<string, CalcExercise>,
  bodyweightKg: number | null = null,
): SessionStats {
  let workingSets = 0;
  let totalSets = 0;
  let volumeKg = 0;
  let exercises = 0;
  for (const e of entries) {
    if (e.sets.length === 0) continue;
    exercises++;
    const ex = exerciseById.get(e.exerciseId) ?? { measure: 'reps' as const };
    for (const s of e.sets) {
      volumeKg += setVolumeKg(s, ex, bodyweightKg);
      workingSets += countsAsSet(s);
      if (s.side !== 'r') totalSets++;
    }
  }
  return { workingSets, totalSets, exercises, volumeKg };
}

/** A finished workout's totals from the stored statistics of its exercises (the same numbers sessionStats gives from the raw sets). */
export function rowStats(stats: readonly { workingSets: number; volumeKg: number; totalSets?: number }[]): SessionStats {
  return {
    workingSets: stats.reduce((n, s) => n + s.workingSets, 0),
    totalSets: stats.reduce((n, s) => n + (s.totalSets ?? s.workingSets), 0),
    exercises: stats.length,
    volumeKg: stats.reduce((n, s) => n + s.volumeKg, 0),
  };
}

/** "Set 3" for the next set: a left/right pair counts once. */
export function nextSetNumber(sets: readonly Pick<SetRow, 'side'>[]): number {
  return sets.filter((s) => s.side !== 'r').length + 1;
}

const SET_TYPE_CYCLE: SetRow['type'][] = ['working', 'warmup', 'drop', 'failure'];

/** The set type chip: Working -> Warm-up -> Drop -> Failure -> Working. */
export function nextSetType(t: SetRow['type']): SetRow['type'] {
  return SET_TYPE_CYCLE[(SET_TYPE_CYCLE.indexOf(t) + 1) % SET_TYPE_CYCLE.length];
}

export type EntryStatus = 'not_started' | 'in_progress' | 'done';

/** Shown on each card in the workout. A done mark without any sets does not count. */
export function entryStatus(e: { sets: readonly unknown[]; doneAt?: IsoDateTime }): EntryStatus {
  if (e.sets.length === 0) return 'not_started';
  return e.doneAt ? 'done' : 'in_progress';
}

/**
 * The automatic warm-up rule: an automatic set lighter than WARMUP_PCT of the exercise's heaviest set is a warm-up.
 * Sets whose type you chose by hand are never touched, and sets with no weight are skipped.
 * Returns only the sets that have to change, including warm-ups that should go back to working (the heaviest set was removed).
 */
export function autoWarmups(sets: readonly Pick<SetRow, 'id' | 'type' | 'typeSource' | 'weightKg'>[]): { id: string; type: 'warmup' | 'working' }[] {
  const heaviest = sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0);
  if (heaviest <= 0) return [];
  const changes: { id: string; type: 'warmup' | 'working' }[] = [];
  for (const s of sets) {
    if (s.typeSource !== 'auto' || s.weightKg == null) continue;
    if (s.type !== 'working' && s.type !== 'warmup') continue;
    const want = s.weightKg < heaviest * WARMUP_PCT - 1e-9 ? 'warmup' : 'working';
    if (want !== s.type) changes.push({ id: s.id, type: want });
  }
  return changes;
}

const ROTATION: Day[] = ['push', 'pull', 'legs'];

/** Push, Pull or Legs: a gym day with a plate disc. False for 'other', 'cali' and anything else. */
export const isDay = (d: string | undefined): d is Day => ROTATION.includes(d as Day);

/**
 * The day after your last finished Push, Pull or Legs workout (Push -> Pull -> Legs -> Push).
 * Other and calisthenics workouts do not move it. Null when there is no Push/Pull/Legs workout yet.
 */
export function suggestNextDay(finishedDaysNewestFirst: readonly SessionDay[]): Day | null {
  const last = finishedDaysNewestFirst.find(isDay);
  return last ? ROTATION[(ROTATION.indexOf(last) + 1) % ROTATION.length] : null;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * "Your usual" (spec 1.2): exercises that were in at least 2 of your last 4 sessions of this day type,
 * in the median position you do them. Empty until there are 2 sessions of that type.
 * `entriesBySession` lists, per session, the exercises that had sets, in session order.
 * An exercise that belongs to another day counts like any other, so face pulls on Push show up.
 */
export function usualExercises(
  sessionsNewestFirst: readonly { id: string; day: SessionDay }[],
  entriesBySession: ReadonlyMap<string, readonly string[]>,
  day: SessionDay,
): string[] {
  const recent = sessionsNewestFirst.filter((s) => s.day === day).slice(0, USUAL_LOOKBACK_SESSIONS);
  if (recent.length < USUAL_MIN_SESSIONS) return [];
  const positions = new Map<string, number[]>();
  for (const s of recent) {
    (entriesBySession.get(s.id) ?? []).forEach((exerciseId, i) => {
      positions.set(exerciseId, [...(positions.get(exerciseId) ?? []), i]);
    });
  }
  return [...positions.entries()]
    .filter(([, p]) => p.length >= USUAL_MIN_APPEARANCES)
    .map(([id, p]) => ({ id, med: median(p), count: p.length }))
    .sort((a, b) => a.med - b.med || b.count - a.count || a.id.localeCompare(b.id))
    .map((x) => x.id);
}

/** Select usual / Clear usual: ticks the missing usual exercises after the ticked ones, or unticks only the usual ones. */
export function toggleUsual(picked: readonly string[], usual: readonly string[]): string[] {
  if (usual.length === 0) return [...picked];
  const have = new Set(picked);
  if (usual.every((id) => have.has(id))) {
    const drop = new Set(usual);
    return picked.filter((id) => !drop.has(id));
  }
  return [...picked, ...usual.filter((id) => !have.has(id))];
}

/** True when the last set (or the start, if no set) is more than STALE_SESSION_HOURS before `nowMs`. */
export function isStaleSession(startedAt: IsoDateTime, lastSetAt: IsoDateTime | null, nowMs: number): boolean {
  return nowMs - Date.parse(lastSetAt ?? startedAt) > STALE_SESSION_HOURS * 3_600_000;
}

export interface PickerStat {
  /** Sessions in the last PICKER_RECENT_DAYS days that included the exercise. */
  recentSessions: number;
  lastDate: IsoDate | null;
}

/**
 * Order inside a muscle group: recent frequency, then last date, then library order.
 * With no history, compound lifts come first, then library order.
 */
export function sortForPicker(
  list: readonly Exercise[],
  stats: ReadonlyMap<string, PickerStat>,
  libraryIndex: ReadonlyMap<string, number>,
): Exercise[] {
  const lib = (id: string) => libraryIndex.get(id) ?? 9999;
  return [...list].sort((a, b) => {
    const sa = stats.get(a.id);
    const sb = stats.get(b.id);
    const byFreq = (sb?.recentSessions ?? 0) - (sa?.recentSessions ?? 0);
    if (byFreq) return byFreq;
    const da = sa?.lastDate ?? '';
    const db = sb?.lastDate ?? '';
    if (da !== db) return da < db ? 1 : -1;
    if (a.category !== b.category) return a.category === 'compound' ? -1 : 1;
    return lib(a.id) - lib(b.id) || a.name.localeCompare(b.name);
  });
}

/** Which muscle groups start open: short ones, the first, and the one holding the most-used exercise. */
export function initialOpenGroups(
  groups: readonly { id: string; ids: readonly string[] }[],
  stats: ReadonlyMap<string, PickerStat>,
): Set<string> {
  const open = new Set<string>();
  let best = 0;
  let bestGroup: string | undefined;
  groups.forEach((g, i) => {
    if (i === 0 || g.ids.length <= PICKER_COLLAPSE_OVER) open.add(g.id);
    for (const id of g.ids) {
      const n = stats.get(id)?.recentSessions ?? 0;
      if (n > best) {
        best = n;
        bestGroup = g.id;
      }
    }
  });
  if (bestGroup) open.add(bestGroup);
  return open;
}

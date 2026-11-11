import { bestE1rm } from './e1rm';
import { PICKER_COLLAPSE_OVER, STALE_SESSION_HOURS, USUAL_LOOKBACK_SESSIONS, USUAL_MIN_APPEARANCES, USUAL_MIN_SESSIONS } from './constants';
import type { Day, Exercise, IsoDate, IsoDateTime, SessionDay, SetRow } from '@/types';

/** Weight x reps for rep-based sets. Pure bodyweight sets count as 0 kg until a body weight is known (later milestone). */
export function setVolumeKg(s: Pick<SetRow, 'weightKg' | 'reps' | 'type'>, ex?: Pick<Exercise, 'measure'>): number {
  if (s.type === 'warmup') return 0;
  if (ex && ex.measure !== 'reps') return 0;
  return (s.weightKg ?? 0) * (s.reps ?? 0);
}

export interface SessionStats {
  workingSets: number;
  totalSets: number;
  exercises: number;
  volumeKg: number;
}

export function sessionStats(
  entries: { exerciseId: string; sets: Pick<SetRow, 'weightKg' | 'reps' | 'type'>[] }[],
  exerciseById: ReadonlyMap<string, Pick<Exercise, 'measure'>>,
): SessionStats {
  let workingSets = 0;
  let totalSets = 0;
  let volumeKg = 0;
  let exercises = 0;
  for (const e of entries) {
    if (e.sets.length === 0) continue;
    exercises++;
    const ex = exerciseById.get(e.exerciseId);
    for (const s of e.sets) {
      totalSets++;
      if (s.type !== 'warmup') workingSets++;
      volumeKg += setVolumeKg(s, ex);
    }
  }
  return { workingSets, totalSets, exercises, volumeKg };
}

/** Exercises where today's best e1RM beats everything logged before today (and there was something to beat). */
export function findNewBests(
  today: ReadonlyMap<string, Pick<SetRow, 'weightKg' | 'reps' | 'rir' | 'type'>[]>,
  priorBestE1rm: ReadonlyMap<string, number>,
): { exerciseId: string; e1rm: number; previous: number }[] {
  const out: { exerciseId: string; e1rm: number; previous: number }[] = [];
  for (const [exerciseId, sets] of today) {
    const now = bestE1rm(sets);
    const before = priorBestE1rm.get(exerciseId);
    if (now != null && before != null && now > before + 0.05) out.push({ exerciseId, e1rm: now, previous: before });
  }
  return out;
}

const ROTATION: Day[] = ['push', 'pull', 'legs'];

/**
 * The day after your last finished Push, Pull or Legs workout (Push -> Pull -> Legs -> Push).
 * Other workouts do not move it. Null when there is no Push/Pull/Legs workout yet.
 */
export function suggestNextDay(finishedDaysNewestFirst: readonly SessionDay[]): Day | null {
  const last = finishedDaysNewestFirst.find((d): d is Day => d !== 'other');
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

import type { FeltLevel, FeltMap, FeltMark, MuscleId } from '@/types';

/** not felt → light → strong → not felt */
export function nextFeltLevel(level: FeltLevel | undefined): FeltLevel | undefined {
  return level === undefined ? 1 : level === 1 ? 2 : undefined;
}

/** Tap on a muscle. Left and right are one muscle here, so both sides change together. */
export function cycleFelt(map: FeltMap, muscle: MuscleId): FeltMap {
  const next = nextFeltLevel(map[muscle]);
  const out: FeltMap = { ...map };
  if (next === undefined) delete out[muscle];
  else out[muscle] = next;
  return out;
}

/** What "Looks right" saves: primary muscles strong, secondary light (primary wins if a muscle is in both). */
export function defaultFelt(expected: { primary: readonly MuscleId[]; secondary: readonly MuscleId[] }): FeltMap {
  const out: FeltMap = {};
  for (const m of expected.secondary) out[m] = 1;
  for (const m of expected.primary) out[m] = 2;
  return out;
}

export function toFeltMarks(entryId: string, map: FeltMap, source: FeltMark['source']): FeltMark[] {
  return (Object.entries(map) as [MuscleId, FeltLevel][]).map(([muscleId, level]) => ({ entryId, muscleId, level, source }));
}

export function feltMapFromMarks(marks: readonly FeltMark[]): FeltMap {
  const out: FeltMap = {};
  for (const m of marks) out[m.muscleId] = m.level;
  return out;
}

/**
 * Your personal map for an exercise: the average of your last few edited felt maps (strong = 2, light = 1, not felt = 0),
 * rounded to the nearest level. A muscle you felt in only a small share of the entries drops out.
 */
export function personalFelt(maps: readonly FeltMap[]): FeltMap {
  if (maps.length === 0) return {};
  const sum = new Map<MuscleId, number>();
  for (const m of maps) for (const [id, level] of Object.entries(m) as [MuscleId, FeltLevel][]) sum.set(id, (sum.get(id) ?? 0) + level);
  const out: FeltMap = {};
  for (const [id, total] of sum) {
    const avg = total / maps.length;
    const level = avg >= 1.5 ? 2 : avg >= 0.5 ? 1 : 0;
    if (level) out[id] = level as FeltLevel;
  }
  return out;
}

/** An exercise needs this many edited felt entries before "Count volume by what I feel" trusts your own map for it. */
export const FELT_PERSONAL_MIN_ENTRIES = 3;
const FELT_PERSONAL_RECENT = 5;

/**
 * For "Count volume by what I feel" (logic 8): per exercise, how much of each set goes to each muscle by your own felt maps
 * (strong 1, light 0.5). Only exercises with at least FELT_PERSONAL_MIN_ENTRIES edited entries appear; the rest keep the database split.
 */
export function personalMuscleWeights(
  felt: readonly FeltMark[],
  stats: readonly { entryId: string; exerciseId: string; date: string }[],
): Map<string, Partial<Record<MuscleId, number>>> {
  const marksByEntry = new Map<string, FeltMark[]>();
  for (const f of felt) if (f.source === 'edited') marksByEntry.set(f.entryId, [...(marksByEntry.get(f.entryId) ?? []), f]);
  const byExercise = new Map<string, { entryId: string; date: string }[]>();
  for (const s of stats) if (marksByEntry.has(s.entryId)) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
  const out = new Map<string, Partial<Record<MuscleId, number>>>();
  for (const [exerciseId, entries] of byExercise) {
    if (entries.length < FELT_PERSONAL_MIN_ENTRIES) continue;
    const recent = [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, FELT_PERSONAL_RECENT);
    const map = personalFelt(recent.map((e) => feltMapFromMarks(marksByEntry.get(e.entryId) as FeltMark[])));
    const weights: Partial<Record<MuscleId, number>> = {};
    for (const [m, level] of Object.entries(map) as [MuscleId, FeltLevel][]) weights[m] = level === 2 ? 1 : 0.5;
    out.set(exerciseId, weights);
  }
  return out;
}

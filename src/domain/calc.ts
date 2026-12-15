// The calculations every screen and rule reads from. Pure: no React, no database, no clock.
// Formulas: docs/logic.md section 5 (load types) and section 6 (calculations).
import {
  DROP_COUNTS_AS_SET,
  E1RM_MAX_REPS,
  IMPROVING_PCT_PER_WEEK,
  TREND_MIN_POINTS,
  TREND_SESSIONS,
} from './constants';
import type { EntryStat, Exercise, IsoDate, MuscleId, PrFlag, SetRow } from '@/types';

/** What the calculations read from a set. */
export type CalcSet = Pick<SetRow, 'weightKg' | 'reps' | 'type'> & Partial<Pick<SetRow, 'seconds' | 'metres' | 'side' | 'rir' | 'gtg'>>;
/** What they read from an exercise. Missing load type means total; missing bwFactor means unknown. */
export type CalcExercise = Pick<Exercise, 'measure'> & Partial<Pick<Exercise, 'loadType' | 'bwFactor' | 'unilateral'>>;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- load ----------

/**
 * The load a set is worth, per the load-type table (logic 5):
 * total and per_hand use the entered weight; bodyweight is factor x body weight + added weight;
 * assisted is factor x body weight - assistance; band has no load. Null when something needed is missing.
 */
export function effectiveLoadKg(set: Pick<CalcSet, 'weightKg'>, ex: Pick<CalcExercise, 'loadType' | 'bwFactor'>, bodyweightKg: number | null): number | null {
  switch (ex.loadType ?? 'total') {
    case 'total':
    case 'per_hand':
      return set.weightKg;
    case 'bodyweight':
      return ex.bwFactor == null || bodyweightKg == null ? null : ex.bwFactor * bodyweightKg + (set.weightKg ?? 0);
    case 'assisted':
      return ex.bwFactor == null || bodyweightKg == null ? null : ex.bwFactor * bodyweightKg - (set.weightKg ?? 0);
    case 'band':
      return null;
  }
}

/**
 * Load x reps. Warm-ups give 0; drop and failure sets count. Time and distance exercises give 0.
 * Per-hand lifts count both hands when they work together; one-side exercises logged without a side count both sides.
 * A row with a side counts once.
 */
export function setVolumeKg(set: CalcSet, ex: CalcExercise, bodyweightKg: number | null = null): number {
  if (set.type === 'warmup' || ex.measure !== 'reps') return 0;
  const load = effectiveLoadKg(set, ex, bodyweightKg);
  if (load == null || load <= 0) return 0;
  const bothHands = ex.loadType === 'per_hand' && !ex.unilateral ? 2 : 1;
  const bothSides = ex.unilateral && !set.side ? 2 : 1;
  return load * (set.reps ?? 0) * bothHands * bothSides;
}

// ---------- estimated 1RM ----------

/**
 * Epley: load x (1 + (reps + RIR) / 30). Valid only when reps + RIR is from 1 to E1RM_MAX_REPS.
 * A single rep with nothing in reserve is just the load.
 */
export function epley(load: number | null, reps: number | null, rir = 0): number | null {
  if (load == null || reps == null || load <= 0 || reps < 1) return null;
  const effective = reps + Math.max(0, rir);
  if (effective > E1RM_MAX_REPS) return null;
  return effective === 1 ? load : load * (1 + effective / 30);
}

/** Working and failure sets are what progress is measured on. Warm-ups and drop sets are not. */
const isProgressSet = (s: Pick<CalcSet, 'type'>) => s.type === 'working' || s.type === 'failure';

/** Best e1RM among working and failure sets, or null (no weight, too many reps, or a time/distance exercise). */
export function bestE1rm(sets: readonly CalcSet[], ex: CalcExercise, bodyweightKg: number | null = null): number | null {
  if (ex.measure !== 'reps') return null;
  let best: number | null = null;
  for (const s of sets) {
    if (!isProgressSet(s)) continue;
    const v = epley(effectiveLoadKg(s, ex, bodyweightKg), s.reps, s.rir ?? 0);
    if (v != null && (best == null || v > best)) best = v;
  }
  return best;
}

/** The heaviest entered weight among sets that are not warm-ups (ties broken by more reps). For headlines like "Last: 60 kg × 10". */
export function topSet<T extends Pick<SetRow, 'weightKg' | 'reps' | 'type'>>(sets: T[]): T | null {
  let top: T | null = null;
  for (const s of sets) {
    if (s.type === 'warmup' || s.weightKg == null) continue;
    if (top == null || s.weightKg > (top.weightKg ?? 0) || (s.weightKg === top.weightKg && (s.reps ?? 0) > (top.reps ?? 0))) top = s;
  }
  return top;
}

// ---------- counted sets ----------

/**
 * How many sets a row counts as: working and failure 1, drop DROP_COUNTS_AS_SET, warm-up 0.
 * The right row of a left/right pair is 0, because the pair is one set.
 */
export function countsAsSet(set: Pick<CalcSet, 'type' | 'side'>): number {
  if (set.side === 'r') return 0;
  if (set.type === 'warmup') return 0;
  if (set.type === 'drop') return DROP_COUNTS_AS_SET ? 1 : 0;
  return 1;
}

// ---------- entry statistics ----------

const amountOf = (s: CalcSet, ex: CalcExercise): number | null =>
  ex.measure === 'time_s' ? s.seconds ?? null : ex.measure === 'distance_m' ? s.metres ?? null : s.reps;

const max = (xs: (number | null)[]): number | null => xs.reduce<number | null>((m, x) => (x == null ? m : m == null || x > m ? x : m), null);

/**
 * The statistics for one exercise in one workout. `earlier` are the stats of that exercise's earlier workouts
 * (strictly earlier by date, then by session start); PR flags compare against them. The first workout of an exercise gets no flags.
 * `volumeWeight` is how much one counted set is worth for muscle volume (calisthenics logic 7.1, see domain/cali/volume.ts); when it
 * changes the count, the stat gets `volumeSets`. Without it (or for any gym workout) volume uses workingSets.
 */
export function entryStat(
  entry: { id: string; exerciseId: string; date: IsoDate },
  sets: readonly CalcSet[],
  ex: CalcExercise,
  bodyweightKg: number | null,
  earlier: readonly EntryStat[],
  volumeWeight?: (set: CalcSet) => number,
): EntryStat {
  const progress = sets.filter(isProgressSet);
  const loads = progress.map((s) => effectiveLoadKg(s, ex, bodyweightKg));
  const amounts = progress.map((s) => amountOf(s, ex));

  const bestRepsByLoad: Record<string, number> = {};
  if (ex.measure === 'reps') {
    progress.forEach((s, i) => {
      const load = loads[i];
      if (load == null || s.reps == null) return;
      const key = String(round2(load));
      bestRepsByLoad[key] = Math.max(bestRepsByLoad[key] ?? 0, s.reps);
    });
  }

  const stat: EntryStat = {
    entryId: entry.id,
    exerciseId: entry.exerciseId,
    date: entry.date,
    workingSets: sets.reduce((n, s) => n + countsAsSet(s), 0),
    totalSets: sets.reduce((n, s) => n + (s.side !== 'r' ? 1 : 0), 0),
    topLoadKg: max(loads),
    bestE1rm: bestE1rm(sets, ex, bodyweightKg),
    volumeKg: sets.reduce((n, s) => n + setVolumeKg(s, ex, bodyweightKg), 0),
    bestReps: max(amounts),
    repsBySet: amounts.filter((a): a is number => a != null),
    bestRepsByLoad,
    prFlags: [],
  };
  if (volumeWeight) {
    const weighted = sets.reduce((n, s) => n + countsAsSet(s) * volumeWeight(s), 0);
    if (weighted !== stat.workingSets) stat.volumeSets = weighted;
  }
  stat.prFlags = earlier.length === 0 ? [] : prFlags(stat, earlier);
  return stat;
}

const beats = (value: number | null, before: (number | null)[], eps: number): boolean => {
  const prior = max(before);
  return value != null && prior != null && value > prior + eps;
};

/** The four record types (logic 6). Each needs something earlier to beat. */
function prFlags(stat: EntryStat, earlier: readonly EntryStat[]): PrFlag[] {
  const flags: PrFlag[] = [];
  if (beats(stat.topLoadKg, earlier.map((e) => e.topLoadKg), 1e-9)) flags.push('weight');

  // Most reps at exactly a load you have used before; with no load at all (band, time, distance) compare the best amount.
  const loadKeys = Object.keys(stat.bestRepsByLoad);
  const repsPr = loadKeys.length > 0
    ? loadKeys.some((k) => {
        const before = earlier.map((e) => e.bestRepsByLoad[k]).filter((v): v is number => v != null);
        return before.length > 0 && stat.bestRepsByLoad[k] > Math.max(...before);
      })
    : beats(stat.bestReps, earlier.map((e) => e.bestReps), 1e-9);
  if (repsPr) flags.push('reps');

  const e1rm = stat.bestE1rm == null ? null : round1(stat.bestE1rm);
  if (beats(e1rm, earlier.map((e) => (e.bestE1rm == null ? null : round1(e.bestE1rm))), 1e-9)) flags.push('e1rm');
  if (beats(stat.volumeKg, earlier.map((e) => e.volumeKg), 1e-9) && Math.max(...earlier.map((e) => e.volumeKg)) > 0) flags.push('volume');
  return flags;
}

// ---------- effective sets per muscle ----------

/** How many sets a stored stat gives to muscle volume: the weighted count for calisthenics (logic 7.1), else the counted sets. */
export const volumeSetsOf = (s: Pick<EntryStat, 'workingSets' | 'volumeSets'>): number => s.volumeSets ?? s.workingSets;

/**
 * Fractional effective sets (logic 6): each counted set gives 1 to every primary muscle and 0.5 to every secondary one.
 * Muscles with no sets are left out (read them as 0).
 */
export function effectiveSetsByMuscle(
  entries: readonly { exercise: Pick<Exercise, 'primary' | 'secondary'>; sets: readonly Pick<CalcSet, 'type' | 'side'>[] }[],
): Partial<Record<MuscleId, number>> {
  const out: Partial<Record<MuscleId, number>> = {};
  for (const { exercise, sets } of entries) {
    const n = sets.reduce((total, s) => total + countsAsSet(s), 0);
    if (n === 0) continue;
    for (const m of exercise.primary) out[m] = (out[m] ?? 0) + n;
    for (const m of exercise.secondary) out[m] = (out[m] ?? 0) + n * 0.5;
  }
  return out;
}

// ---------- trend ----------

export interface Trend {
  pctPerWeek: number;
  label: 'improving' | 'flat' | 'dropping';
}

const DAY_MS = 86_400_000;
const dayNumber = (d: IsoDate) => Date.parse(`${d}T12:00:00Z`) / DAY_MS;

/**
 * Slope of a straight line fitted to the last TREND_SESSIONS points (value against days), as a % of the mean value per week.
 * Null with fewer than TREND_MIN_POINTS points. Points after `today` are ignored.
 */
export function trend(points: readonly { date: IsoDate; e1rm: number }[], today: IsoDate): Trend | null {
  const pts = points
    .filter((p) => p.date <= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-TREND_SESSIONS);
  if (pts.length < TREND_MIN_POINTS) return null;
  const xs = pts.map((p) => dayNumber(p.date) - dayNumber(pts[0].date));
  const ys = pts.map((p) => p.e1rm);
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  if (meanY <= 0) return null;
  const sxx = xs.reduce((a, x) => a + (x - meanX) ** 2, 0);
  const slopePerDay = sxx === 0 ? 0 : xs.reduce((a, x, i) => a + (x - meanX) * (ys[i] - meanY), 0) / sxx;
  const pctPerWeek = ((slopePerDay * 7) / meanY) * 100;
  const label = pctPerWeek > IMPROVING_PCT_PER_WEEK ? 'improving' : pctPerWeek < -IMPROVING_PCT_PER_WEEK ? 'dropping' : 'flat';
  return { pctPerWeek, label };
}

/** The series a trend is fitted to: session e1RM, or best reps/seconds/metres for exercises with no e1RM. */
export function trendPoints(stats: readonly Pick<EntryStat, 'date' | 'bestE1rm' | 'bestReps'>[]): { date: IsoDate; e1rm: number }[] {
  const out: { date: IsoDate; e1rm: number }[] = [];
  for (const s of stats) {
    const v = s.bestE1rm ?? s.bestReps;
    if (v != null) out.push({ date: s.date, e1rm: v });
  }
  return out;
}

import { FELT_HIGH_PCT, FELT_LOW_PCT, HEAT_WINDOW_DAYS, PAIN_RECURRING_MARKS } from './constants';
import { addDays, weekStartMonday } from './chart';
import { volumeSetsOf } from './calc';
import type { HeatLevel } from './bodymap';
import type { EntryStat, Exercise, FeltMark, IsoDate, MuscleId, MuscleRegion, PainMark } from '@/types';

export type HeatMode = 'volume' | 'felt' | 'pain';
export type HeatWeek = 'this' | 'last' | 'avg4';

export const HEAT_WEEKS: { key: HeatWeek; label: string }[] = [
  { key: 'this', label: 'This week' },
  { key: 'last', label: 'Last week' },
  { key: 'avg4', label: '4-week average' },
];

export interface Window {
  from: IsoDate;
  to: IsoDate;
  /** Totals are divided by this: 1 for a week, 4 for the 4-week average. */
  divisor: number;
}

/** This week = Monday to today; last week = the Monday-to-Sunday before; 4-week average = the 28 days ending today, per week. */
export function weekWindow(week: HeatWeek, today: IsoDate): Window {
  const monday = weekStartMonday(today);
  if (week === 'this') return { from: monday, to: today, divisor: 1 };
  if (week === 'last') return { from: addDays(monday, -7), to: addDays(monday, -1), divisor: 1 };
  return { from: addDays(today, -(HEAT_WINDOW_DAYS - 1)), to: today, divisor: 4 };
}

type ExMuscles = Pick<Exercise, 'primary' | 'secondary'>;
type StatLike = Pick<EntryStat, 'date' | 'exerciseId' | 'workingSets' | 'volumeSets'>;

/** Effective sets per muscle (primary 1, secondary 0.5) for stats dated within the window, divided by its divisor. */
/** Per exercise: your own muscle split, from "Count volume by what I feel". Exercises not in the map use the database split. */
export type PersonalWeights = ReadonlyMap<string, Partial<Record<MuscleId, number>>>;

export function weeklySetsByMuscle(stats: readonly StatLike[], exById: ReadonlyMap<string, ExMuscles>, w: Window, personal?: PersonalWeights): Partial<Record<MuscleId, number>> {
  const out: Partial<Record<MuscleId, number>> = {};
  for (const s of stats) {
    if (s.date < w.from || s.date > w.to) continue;
    const ex = exById.get(s.exerciseId);
    if (!ex) continue;
    const n = volumeSetsOf(s);
    const mine = personal?.get(s.exerciseId);
    if (mine) {
      for (const [m, share] of Object.entries(mine) as [MuscleId, number][]) out[m] = (out[m] ?? 0) + n * share;
      continue;
    }
    for (const m of ex.primary) out[m] = (out[m] ?? 0) + n;
    for (const m of ex.secondary) out[m] = (out[m] ?? 0) + n * 0.5;
  }
  if (w.divisor !== 1) for (const m of Object.keys(out) as MuscleId[]) out[m] = (out[m] as number) / w.divisor;
  return out;
}

/** Spec 3.6, Volume: 0 sets grey, below the target range 1, inside it 2, above it 3. */
export function volumeLevel(sets: number, min: number, max: number): HeatLevel {
  if (sets <= 0) return 0;
  if (sets < min) return 1;
  return sets <= max ? 2 : 3;
}

/** Spec 3.6, Felt: never felt 0, under 25% of the sessions that trained it 1, 25 to 60% 2, over 60% 3. */
export function feltLevel(felt: number, trained: number): HeatLevel {
  if (felt <= 0 || trained <= 0) return 0;
  const pct = (felt / trained) * 100;
  if (pct < FELT_LOW_PCT) return 1;
  return pct <= FELT_HIGH_PCT ? 2 : 3;
}

/** Spec 3.6, Pain: no marks 0, one mark 1, two 2, three or more 3. */
export function painLevel(marks: number): HeatLevel {
  if (marks <= 0) return 0;
  return Math.min(marks, PAIN_RECURRING_MARKS) as HeatLevel;
}

export interface HeatInput {
  regions: readonly Pick<MuscleRegion, 'id' | 'targetMin' | 'targetMax'>[];
  exById: ReadonlyMap<string, ExMuscles>;
  stats: readonly (StatLike & { entryId: string })[];
  /** Felt marks. Only marks you edited count as evidence (logic.md 8). */
  felt: readonly Pick<FeltMark, 'entryId' | 'muscleId' | 'source'>[];
  pain: readonly Pick<PainMark, 'kind' | 'locationId' | 'createdAt'>[];
  today: IsoDate;
  week: HeatWeek;
  personal?: PersonalWeights;
}

/** The level of every region for one heat map mode. Felt and Pain always look at the last 4 weeks. */
export function heatLevels(mode: HeatMode, h: HeatInput): Record<MuscleId, HeatLevel> {
  const out = {} as Record<MuscleId, HeatLevel>;
  if (mode === 'volume') {
    const sets = weeklySetsByMuscle(h.stats, h.exById, weekWindow(h.week, h.today), h.personal);
    for (const r of h.regions) out[r.id] = volumeLevel(sets[r.id] ?? 0, r.targetMin, r.targetMax);
    return out;
  }
  const from = addDays(h.today, -(HEAT_WINDOW_DAYS - 1));
  if (mode === 'pain') {
    const count = new Map<string, number>();
    for (const p of h.pain) {
      const d = p.createdAt.slice(0, 10);
      if (p.kind === 'muscle' && d >= from && d <= h.today) count.set(p.locationId, (count.get(p.locationId) ?? 0) + 1);
    }
    for (const r of h.regions) out[r.id] = painLevel(count.get(r.id) ?? 0);
    return out;
  }
  const inWindow = h.stats.filter((s) => s.date >= from && s.date <= h.today);
  const entryIds = new Set(inWindow.map((s) => s.entryId));
  const feltEntries = new Map<string, Set<string>>();
  for (const f of h.felt) {
    if (f.source !== 'edited' || !entryIds.has(f.entryId)) continue;
    const set = feltEntries.get(f.muscleId) ?? new Set<string>();
    set.add(f.entryId);
    feltEntries.set(f.muscleId, set);
  }
  const trained = new Map<string, number>();
  for (const s of inWindow) {
    const ex = h.exById.get(s.exerciseId);
    if (!ex) continue;
    for (const m of [...ex.primary, ...ex.secondary]) trained.set(m, (trained.get(m) ?? 0) + 1);
  }
  for (const r of h.regions) out[r.id] = feltLevel(feltEntries.get(r.id)?.size ?? 0, trained.get(r.id) ?? 0);
  return out;
}

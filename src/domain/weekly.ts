// The weekly report (spec Home item 3, docs/logic.md 9): one Monday-to-Sunday week, worked out from history. Never stored.
import { addDays, weekStartMonday } from './chart';
import { trend, trendPoints } from './calc';
import { weightChange, weightRate, windowAverage, type WeightChange, type WeightRate } from './bodytrend';
import type { HeatLevel } from './bodymap';
import { volumeLevel, weeklySetsByMuscle, type PersonalWeights } from './heat';
import { caliBadges } from './cali/records';
import { rateStatus, type Goal, type Profile, type RateStatus } from './profile';
import type { BodyLog, EntryStat, Exercise, IsoDate, MuscleId, MuscleRegion, PainMark, PrFlag, SessionDay, Suggestion } from '@/types';

export interface ReportInput {
  stats: readonly EntryStat[];
  /** Finished workouts that have sets. `date` is the local day the workout started. */
  sessions: readonly { id: string; date: IsoDate; day: SessionDay; isDeload?: boolean }[];
  pain: readonly PainMark[];
  logs: readonly BodyLog[];
  exById: ReadonlyMap<string, Pick<Exercise, 'primary' | 'secondary'>>;
  regions: readonly MuscleRegion[];
  profile: Profile | null;
  /** The stored findings, for the weekly findings and the stalled list. */
  suggestions: readonly Suggestion[];
  today: IsoDate;
  personal?: PersonalWeights;
  /** Entries logged in calisthenics workouts, so their records are the calisthenics ones. Left out in Gym mode. */
  caliEntries?: ReadonlySet<string>;
}

export interface ReportRegion {
  id: MuscleId;
  label: string;
  group: MuscleRegion['group'];
  sets: number;
  min: number;
  max: number;
  level: HeatLevel;
}

export interface WeeklyReport {
  weekStart: IsoDate;
  weekEnd: IsoDate;
  /** The week still in progress. */
  isCurrent: boolean;
  /** `cali` = calisthenics workouts; `total` counts both kinds. */
  sessions: { push: number; pull: number; legs: number; other: number; cali: number; total: number; deload: number };
  regions: ReportRegion[];
  levels: Record<MuscleId, HeatLevel>;
  /** Up to 3 exercises done this week whose estimated 1RM line is rising fastest. */
  fastest: { exerciseId: string; pctPerWeek: number }[];
  stalled: string[];
  /** `badge`: a calisthenics record in words ("Most reps: 14"). A new step is in the report's ladders section instead. */
  prs: { exerciseId: string; date: IsoDate; flags: PrFlag[]; badge?: string }[];
  pain: PainMark[];
  weight: { avg: number | null; change: WeightChange | null; rate: WeightRate | null; goal: Goal | null; status: RateStatus | null };
  /** W1–W4 and B1 findings, and the calisthenics C findings from C7. Shown for this week and last week only, because they describe now. */
  findings: Suggestion[];
}

const FASTEST = 3;

export const isWeekStart = (d: IsoDate): boolean => weekStartMonday(d) === d;

/** The report for the week that starts on `weekStart` (a Monday). */
export function buildWeeklyReport(input: ReportInput, weekStart: IsoDate): WeeklyReport {
  const weekEnd = addDays(weekStart, 6);
  const thisMonday = weekStartMonday(input.today);
  const inWeek = <T extends { date: IsoDate }>(x: T) => x.date >= weekStart && x.date <= weekEnd;

  const sessions = { push: 0, pull: 0, legs: 0, other: 0, cali: 0, total: 0, deload: 0 };
  for (const s of input.sessions.filter(inWeek)) {
    sessions[s.day]++;
    sessions.total++;
    if (s.isDeload) sessions.deload++;
  }

  const stats = input.stats.filter(inWeek);
  const sets = weeklySetsByMuscle(stats, input.exById, { from: weekStart, to: weekEnd, divisor: 1 }, input.personal);
  const regions: ReportRegion[] = input.regions.map((r) => ({
    id: r.id, label: r.label, group: r.group, sets: sets[r.id] ?? 0, min: r.targetMin, max: r.targetMax, level: volumeLevel(sets[r.id] ?? 0, r.targetMin, r.targetMax),
  }));
  const levels = Object.fromEntries(regions.map((r) => [r.id, r.level])) as Record<MuscleId, HeatLevel>;

  const byExercise = new Map<string, EntryStat[]>();
  for (const s of input.stats) if (s.date <= weekEnd) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
  const fastest: WeeklyReport['fastest'] = [];
  for (const exerciseId of new Set(stats.map((s) => s.exerciseId))) {
    const t = trend(trendPoints(byExercise.get(exerciseId) ?? []), weekEnd);
    if (t && t.label === 'improving') fastest.push({ exerciseId, pctPerWeek: t.pctPerWeek });
  }
  fastest.sort((a, b) => b.pctPerWeek - a.pctPerWeek || (a.exerciseId < b.exerciseId ? -1 : 1));

  const recent = weekStart >= addDays(thisMonday, -7);
  const live = recent && weekStart <= thisMonday ? input.suggestions : [];
  const asOf = weekEnd < input.today ? weekEnd : input.today;
  const goal = input.profile?.goal ?? null;
  const rate = weightRate(input.logs, asOf);

  return {
    weekStart,
    weekEnd,
    isCurrent: weekStart === thisMonday,
    sessions,
    regions,
    levels,
    fastest: fastest.slice(0, FASTEST),
    stalled: live.filter((s) => s.ruleId === 'G1' && s.exerciseId).map((s) => s.exerciseId as string),
    prs: stats.flatMap((s): WeeklyReport['prs'] => {
      if (s.cali && input.caliEntries?.has(s.entryId)) {
        const [badge] = caliBadges(s.cali, null);
        return badge ? [{ exerciseId: s.exerciseId, date: s.date, flags: [], badge }] : [];
      }
      return s.prFlags.length > 0 ? [{ exerciseId: s.exerciseId, date: s.date, flags: s.prFlags }] : [];
    }).sort((a, b) => (a.date < b.date ? 1 : -1)),
    pain: input.pain.filter((p) => p.createdAt.slice(0, 10) >= weekStart && p.createdAt.slice(0, 10) <= weekEnd).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    weight: {
      avg: windowAverage(input.logs, asOf),
      change: weightChange(input.logs, asOf),
      rate,
      goal,
      status: rate && goal ? rateStatus(goal, rate.ratePct) : null,
    },
    // Reminders (retest, next block) and the open workout's note are no findings about a week.
    findings: live.filter((s) => (/^(W\d|C\d+)$/.test(s.ruleId) && !['C7', 'C8', 'C12'].includes(s.ruleId)) || s.ruleId === 'B1'),
  };
}

/** Weeks to pick from, newest first: from the week of your first workout to this week. */
export function reportWeeks(sessions: readonly { date: IsoDate }[], today: IsoDate): { weekStart: IsoDate; sessions: number }[] {
  const thisMonday = weekStartMonday(today);
  if (sessions.length === 0) return [{ weekStart: thisMonday, sessions: 0 }];
  const first = sessions.reduce((m, s) => (s.date < m ? s.date : m), sessions[0].date);
  const counts = new Map<IsoDate, number>();
  for (const s of sessions) counts.set(weekStartMonday(s.date), (counts.get(weekStartMonday(s.date)) ?? 0) + 1);
  const out: { weekStart: IsoDate; sessions: number }[] = [];
  for (let w = thisMonday; w >= weekStartMonday(first); w = addDays(w, -7)) out.push({ weekStart: w, sessions: counts.get(w) ?? 0 });
  return out;
}

/** The week before or after, not past this week. */
export function neighbourWeek(weekStart: IsoDate, delta: -1 | 1, today: IsoDate): IsoDate | null {
  const next = addDays(weekStart, 7 * delta);
  return next > weekStartMonday(today) ? null : next;
}

/**
 * A line under a day on Home when one of its muscles was low last week (W1): the region id for each Push, Pull or Legs day,
 * taken from the stored W1 findings that are not hidden. The day is the day of the exercise W1 suggested.
 */
export function dayHints(suggestions: readonly Suggestion[], dayOf: (exerciseId: string) => string | undefined, today: IsoDate): Partial<Record<'push' | 'pull' | 'legs', MuscleId>> {
  const out: Partial<Record<'push' | 'pull' | 'legs', MuscleId>> = {};
  for (const s of [...suggestions].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (s.ruleId !== 'W1' || !s.exerciseId || (s.dismissedUntil != null && s.dismissedUntil > today)) continue;
    const day = dayOf(s.exerciseId);
    if ((day === 'push' || day === 'pull' || day === 'legs') && !out[day]) out[day] = s.targetId as MuscleId;
  }
  return out;
}

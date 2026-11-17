// Who you are and what you are aiming for (docs/logic.md 11). The goal sets the weekly body weight rate that counts as on track.
import { addDays, daysBetween } from './chart';
import { windowAverage } from './bodytrend';
import type { BodyLog, IsoDate } from '@/types';

export type Goal = 'gain' | 'lose' | 'maintain';
export type Sex = 'male' | 'female' | 'other';

export interface Profile {
  heightCm?: number;
  birthYear?: number;
  sex?: Sex;
  goal: Goal;
  /** The day the current goal was chosen. The goal band on the body weight chart starts here. */
  goalSetOn: IsoDate;
}

/** Target rates in % of body weight a week (logic 11): lean bulk +0.25 to +0.5, cut -0.5 to -1, maintain within 0.25. */
export const GOAL_RATE: Record<Goal, { min: number; max: number; label: string; short: string }> = {
  gain: { min: 0.25, max: 0.5, label: 'Gain muscle (lean bulk)', short: 'a slow bulk' },
  lose: { min: -1, max: -0.5, label: 'Lose fat (cut)', short: 'a cut' },
  maintain: { min: -0.25, max: 0.25, label: 'Maintain', short: 'maintenance' },
};

export const GOALS: Goal[] = ['gain', 'lose', 'maintain'];

export type RateStatus = 'in' | 'below' | 'above';

/** Where a weekly rate (% a week) sits against the goal's range. Exactly on an edge counts as in. */
export function rateStatus(goal: Goal, ratePctPerWeek: number): RateStatus {
  const { min, max } = GOAL_RATE[goal];
  const r = Math.round(ratePctPerWeek * 1000) / 1000;
  return r < min ? 'below' : r > max ? 'above' : 'in';
}

/** "+0.3%", "−0.5%". */
export const formatPct = (n: number, digits = 2): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits).replace(/\.?0+$/, '')}%`;

export function goalRangeText(goal: Goal): string {
  const { min, max } = GOAL_RATE[goal];
  return goal === 'maintain' ? `within ±${formatPct(max).replace('+', '')}` : `${formatPct(min)} to ${formatPct(max)}`;
}

/** What you may enter. Anything out of range is ignored. */
export function cleanProfileInput(p: { heightCm?: unknown; birthYear?: unknown; sex?: unknown }, thisYear: number): Pick<Profile, 'heightCm' | 'birthYear' | 'sex'> {
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : undefined);
  return {
    heightCm: num(p.heightCm, 50, 250),
    birthYear: num(p.birthYear, 1900, thisYear),
    sex: p.sex === 'male' || p.sex === 'female' || p.sex === 'other' ? p.sex : undefined,
  };
}

export interface GoalBandPoint {
  date: IsoDate;
  lo: number;
  hi: number;
}

/**
 * The band your weight should stay inside, drawn forward from the day the goal was set: your 7-day average then, grown by the
 * goal's lowest and highest weekly rate. Null when there was no weigh-in around the day the goal was set.
 */
export function goalBand(profile: Pick<Profile, 'goal' | 'goalSetOn'>, logs: readonly Pick<BodyLog, 'date' | 'weightKg'>[], endDate: IsoDate): GoalBandPoint[] | null {
  if (endDate <= profile.goalSetOn) return null;
  const start = windowAverage(logs, profile.goalSetOn) ?? windowAverage(logs, addDays(profile.goalSetOn, 6));
  if (start == null) return null;
  const { min, max } = GOAL_RATE[profile.goal];
  const at = (date: IsoDate): GoalBandPoint => {
    const weeks = daysBetween(profile.goalSetOn, date) / 7;
    const a = start * (1 + (min * weeks) / 100);
    const b = start * (1 + (max * weeks) / 100);
    return { date, lo: Math.min(a, b), hi: Math.max(a, b) };
  };
  return [at(profile.goalSetOn), at(endDate)];
}

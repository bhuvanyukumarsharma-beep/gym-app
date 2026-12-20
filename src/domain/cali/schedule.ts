// The interval timer's running order (docs/calisthenics/LOGIC.md 10.10): a list of phases for a circuit, EMOM, AMRAP or Tabata.
// Pure: the screen plays it (intervalTimer.ts keeps the place and the time).
import { CALI_CIRCUIT_REST_S, CALI_TABATA_BETWEEN_S, CALI_TABATA_INTERVALS, CALI_TABATA_REST_S, CALI_TABATA_WORK_S, CALI_TIMER_LEAD_S } from './constants';
import type { FormatPlan, SessionFormat } from '@/types';

export type TimedFormat = Extract<SessionFormat, 'circuit' | 'emom' | 'amrap' | 'tabata'>;
const TIMED: readonly SessionFormat[] = ['circuit', 'emom', 'amrap', 'tabata'];
/** Workouts the interval timer runs (SPEC 7.5); straight sets and pairs are logged one set at a time. */
export const isTimed = (f: SessionFormat | undefined): f is TimedFormat => f != null && TIMED.includes(f);

/** One exercise of a timed workout. */
export interface IntervalSlot {
  /** The entry it logs to. */
  key: string;
  /** "Push-ups × 10" */
  label: string;
  /** Circuit: rest after it, before the next exercise. */
  restS?: number;
  /** About how long one set takes, for the time estimate. */
  workS?: number;
}
export interface IntervalParams extends FormatPlan {
  slots: readonly IntervalSlot[];
}
export interface Phase {
  kind: 'countdown' | 'work' | 'rest';
  label: string;
  /** Null: as long as you need (a circuit set). */
  seconds: number | null;
  slotKey?: string;
  /** Round, minute or interval number, and how many there are. */
  round?: number;
  of?: number;
}

export function intervalSchedule(format: TimedFormat, p: IntervalParams): Phase[] {
  const { slots } = p;
  if (slots.length === 0) return [];
  const out: Phase[] = [{ kind: 'countdown', label: 'Get ready', seconds: CALI_TIMER_LEAD_S }];
  const rest = (seconds: number, round: number, of: number) => {
    if (seconds > 0) out.push({ kind: 'rest', label: 'Rest', seconds, round, of });
  };
  if (format === 'amrap') return [...out, { kind: 'work', label: 'As many rounds as you can', seconds: (p.minutes ?? 0) * 60 }];
  if (format === 'emom') {
    const of = p.minutes ?? 0;
    for (let m = 0; m < of; m++) {
      const s = slots[m % slots.length];
      out.push({ kind: 'work', label: s.label, seconds: 60, slotKey: s.key, round: m + 1, of });
    }
    return out;
  }
  if (format === 'tabata') {
    const of = CALI_TABATA_INTERVALS;
    slots.forEach((s, i) => {
      for (let n = 1; n <= of; n++) {
        out.push({ kind: 'work', label: s.label, seconds: CALI_TABATA_WORK_S, slotKey: s.key, round: n, of });
        if (n < of) rest(CALI_TABATA_REST_S, n, of);
        else if (i < slots.length - 1) rest(CALI_TABATA_BETWEEN_S, n, of);
      }
    });
    return out;
  }
  const of = p.rounds ?? 0;
  for (let r = 1; r <= of; r++) {
    slots.forEach((s, i) => {
      out.push({ kind: 'work', label: s.label, seconds: null, slotKey: s.key, round: r, of });
      if (i < slots.length - 1) rest(s.restS ?? CALI_CIRCUIT_REST_S, r, of);
      else if (r < of) rest(p.restBetweenRoundsS ?? 0, r, of);
    });
  }
  return out;
}

/** How long the timer runs, without the count-in; a circuit set counts as long as it takes you. */
export function scheduleSeconds(format: TimedFormat, p: IntervalParams): number {
  const workS = new Map(p.slots.map((s) => [s.key, s.workS ?? 0]));
  return intervalSchedule(format, p).reduce((n, x) => n + (x.kind === 'countdown' ? 0 : x.seconds ?? workS.get(x.slotKey ?? '') ?? 0), 0);
}

/** An AMRAP's result as sets (CA-24): each full round is the target, then the extra reps in exercise order (never a whole round more). */
export function amrapToSets(rounds: number, extraReps: number, slots: readonly { key: string; target: number }[]): { key: string; values: number[] }[] {
  let left = Math.min(Math.max(0, extraReps), amrapMaxExtra(slots));
  return slots.map(({ key, target }) => {
    const extra = Math.min(target, left);
    left -= extra;
    return { key, values: [...Array.from({ length: rounds }, () => target), ...(extra > 0 ? [extra] : [])] };
  });
}
/** The most extra reps there can be: one short of another round. */
export const amrapMaxExtra = (slots: readonly { target: number }[]): number => Math.max(0, slots.reduce((n, s) => n + s.target, 0) - 1);

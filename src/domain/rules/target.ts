// computeTarget: what to do next time for one exercise. Follows docs/build-spec.md 5.3 and docs/logic.md 7 from top to bottom
// and stops at the first rule that matches. Pure: the clock is passed in. Every weight goes through nextLoad / roundToAchievable.
import {
  BIG_JUMP_EXTRA_REPS,
  BREAK_DAYS,
  HOLD_STEP_SECONDS,
  MAX_JUMP_PCT,
  RESTART_PCT,
  TARGET_RIR_COMPOUND,
  TARGET_RIR_ISOLATION,
  TOO_LIGHT_EXTRA_REPS,
  TOO_LIGHT_MIN_PCT,
} from '../constants';
import { daysBetween } from '../chart';
import { formatKg } from '../format';
import { nextLoad, roundToAchievable, type GymProfile } from '../loads';
import { MSG, RULE_EXPLAIN, repsList, targetHeadline } from './messages';
import type { PastEntry, RuleId, Target, TargetExercise, TargetResult, WhyItem } from './types';
import type { IsoDate } from '@/types';

type Work = { reps: number; weight: number; rir?: number };
interface Past {
  date: IsoDate;
  work: Work[];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const kg = (n: number) => `${formatKg(n)} kg`;

const isWork = (s: { type: string }) => s.type === 'working' || s.type === 'failure';
const amountOf = (s: PastEntry['sets'][number], measure: TargetExercise['measure']): number => (measure === 'time_s' ? s.seconds ?? 0 : measure === 'distance_m' ? s.metres ?? 0 : s.reps ?? 0);

function readPast(entries: readonly PastEntry[], measure: TargetExercise['measure']): Past[] {
  return entries
    .map((e) => ({
      date: e.date,
      work: [...e.sets]
        .filter(isWork)
        .sort((a, b) => a.order - b.order)
        .map((s) => ({ reps: amountOf(s, measure), weight: s.weightKg ?? 0, rir: s.rir })),
    }))
    .filter((e) => e.work.length > 0);
}

const topLoad = (e: Past) => e.work.reduce((m, s) => Math.max(m, s.weight), 0);
const lastSummary = (e: Past): string => {
  const w = topLoad(e);
  return `${repsList(e.work.map((s) => s.reps))}${w > 0 ? ` at ${kg(w)}` : ''}`;
};

/**
 * The next target for an exercise.
 * @param entries your past workouts of it, newest first (the one being planned is not in the list)
 */
export function computeTarget(input: { exercise: TargetExercise; entries: readonly PastEntry[]; gym: GymProfile; today: IsoDate }): TargetResult {
  const { exercise: ex, gym, today } = input;
  if (ex.measure === 'distance_m') return { status: 'none' };
  const range = ex.repRangeOverride ?? { min: ex.repMin, max: ex.repMax };
  const past = readPast(input.entries, ex.measure);
  const rangeWhy: WhyItem = { label: 'Rep range', value: ex.measure === 'time_s' ? 'hold time' : `${range.min}–${range.max}` };

  // 6. Fewer than 2 sessions: calibrating.
  if (past.length < 2) {
    return {
      status: 'calibrating',
      message: past.length === 0 ? MSG.calibratingFirst : MSG.calibratingSecond,
      why: [{ label: 'Sessions logged', value: String(past.length) }, rangeWhy],
    };
  }
  const last = past[0];
  const prev = past[1];
  const lastWhy: WhyItem = { label: 'Last time', value: lastSummary(last), date: last.date };
  const sets = clamp(last.work.length, 2, 6);

  const make = (ruleId: RuleId, target: Omit<Target, 'reason' | 'sets'> & { sets?: number }, message: string, why: WhyItem[], explainKey: keyof typeof RULE_EXPLAIN, unit: 'reps' | 's' = 'reps'): TargetResult => {
    const full: Target = { sets, ...target, reason: ruleId };
    return { status: 'target', target: full, ruleId, headline: targetHeadline(full, unit), message, why, explain: RULE_EXPLAIN[explainKey] };
  };

  // Timed holds: add 10 seconds (logic 7).
  if (ex.measure === 'time_s') {
    const best = Math.max(...last.work.map((s) => s.reps));
    const to = best + HOLD_STEP_SECONDS;
    return make('P1', { weightKg: null, repsMin: to, repsMax: to, aim: Array(sets).fill(to) }, MSG.hold(to, best), [lastWhy, { label: 'Step', value: `+${HOLD_STEP_SECONDS} s` }], 'P1', 's');
  }

  const assisted = ex.loadType === 'assisted';
  const harder: 'up' | 'down' = assisted ? 'down' : 'up';
  const easier: 'up' | 'down' = assisted ? 'up' : 'down';
  /** Bigger means harder: more kg, or less assistance. */
  const rank = (w: number) => (assisted ? -w : w);
  const w = topLoad(last);
  const hasLoad = ex.loadType !== 'band' && (w > 0 || ex.loadType === 'bodyweight');
  const movable = ex.loadType !== 'band' && w > 0;
  const lastReps = last.work.map((s) => s.reps);
  const first = last.work[0].reps;
  const weightOrNull = (n: number) => (ex.loadType === 'band' ? null : n > 0 ? n : null);

  // 7 (P5). More than 14 days since you last did it: restart at 90%.
  const gap = daysBetween(last.date, today);
  if (gap > BREAK_DAYS && movable) {
    const to = roundToAchievable(w * RESTART_PCT, ex, gym, 'down');
    return make(
      'P5',
      { weightKg: to > 0 ? to : w, repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(range.min) },
      MSG.p5(gap, to > 0 ? to : w, w),
      [lastWhy, { label: 'Days since', value: String(gap) }, { label: 'Restart at', value: `${kg(to)} (${Math.round(RESTART_PCT * 100)}% of ${kg(w)})` }],
      'P5',
    );
  }

  // P4. The first set beat the top of the range by 3 or more reps: too light, jump two steps (at least 5%).
  if (movable && first >= range.max + TOO_LIGHT_EXTRA_REPS) {
    const one = nextLoad(w, ex, gym, harder, 1);
    let to = one;
    if (rank(one) > rank(w) && !(assisted ? false : (one - w) / w > MAX_JUMP_PCT)) {
      to = nextLoad(w, ex, gym, harder, 2);
      for (let n = 3; n <= 8 && rank(to) < rank(w) * (1 + TOO_LIGHT_MIN_PCT) && !assisted; n++) to = nextLoad(w, ex, gym, harder, n);
    }
    if (rank(to) > rank(w)) {
      const mid = Math.round((range.min + range.max) / 2);
      return make(
        'P4',
        { weightKg: to, repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(mid) },
        MSG.p4(first, w, range.min, range.max, to),
        [lastWhy, rangeWhy, { label: 'First set', value: `${first} reps, ${range.max + TOO_LIGHT_EXTRA_REPS} or more means too light` }],
        'P4',
      );
    }
  }

  // P3. Below the range right after a jump: back to the previous weight.
  const prevTop = topLoad(prev);
  if (movable && first < range.min && rank(w) > rank(prevTop) && prevTop > 0) {
    const back = prevTop;
    return make(
      'P3',
      { weightKg: back, repsMin: range.min, repsMax: range.max, aim: prev.work.slice(0, sets).map((s) => clamp(s.reps, range.min, range.max)) },
      MSG.p3Jump(w, back, lastReps, true),
      [lastWhy, { label: 'Before that', value: lastSummary(prev), date: prev.date }, rangeWhy],
      'P3',
    );
  }

  // P3. Below the range twice in a row with no increase: the load e1RM predicts for the middle of the range.
  if (movable && first < range.min && prev.work[0].reps < range.min && rank(w) <= rank(prevTop)) {
    const mid = Math.round((range.min + range.max) / 2);
    const rir = ex.category === 'compound' ? TARGET_RIR_COMPOUND : TARGET_RIR_ISOLATION;
    let to = nextLoad(w, ex, gym, easier, 1);
    if (ex.loadType === 'total' || ex.loadType === 'per_hand') {
      const e1rm = Math.max(...last.work.filter((s) => s.reps >= 1 && s.reps + (s.rir ?? 0) <= 10).map((s) => s.weight * (1 + (s.reps + (s.rir ?? 0)) / 30)), 0);
      if (e1rm > 0) {
        const predicted = roundToAchievable(e1rm / (1 + (mid + rir) / 30), ex, gym, 'down');
        if (predicted > 0 && predicted < w) to = predicted;
      }
    }
    return make(
      'P3',
      { weightKg: to, repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(mid) },
      MSG.p3Twice(w, range.min, to, mid),
      [lastWhy, { label: 'Before that', value: lastSummary(prev), date: prev.date }, rangeWhy],
      'P3',
    );
  }

  // P1. Every working set reached the top of the range.
  if (last.work.every((s) => s.reps >= range.max)) {
    const whyTop: WhyItem[] = [lastWhy, rangeWhy];
    if (!hasLoad || ex.loadType === 'band') {
      return make('P2', { weightKg: weightOrNull(w), repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(range.max) }, MSG.p1NoLoad(range.max), whyTop, 'P2');
    }
    const prevAllTop = prev.work.every((s) => s.reps >= range.max);
    const lastSet = last.work[last.work.length - 1];
    if (lastSet.rir === 0 && !prevAllTop) {
      return make('P2', { weightKg: weightOrNull(w), repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(range.max) }, MSG.p1Rir0(range.max), [...whyTop, { label: 'Last set', value: 'no reps left (RIR 0)' }], 'P1');
    }
    // A step that failed before is made smaller next time (logic 7, row 3).
    const failedJump = past.slice(0, 6).some((e, i) => i + 1 < past.length && e.work[0].reps < range.min && rank(topLoad(e)) > rank(topLoad(past[i + 1])));
    const next = nextLoad(w, ex, gym, harder, 1, { fine: failedJump });
    if (rank(next) <= rank(w)) {
      return make('P2', { weightKg: weightOrNull(w), repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(range.max) }, MSG.p1NoHeavier(w, range.max), whyTop, 'P1');
    }
    const jump = w > 0 && !assisted ? (next - w) / w : 0;
    if (jump > MAX_JUMP_PCT + 1e-9 && !lastReps.every((r) => r >= range.max + BIG_JUMP_EXTRA_REPS)) {
      const need = range.max + BIG_JUMP_EXTRA_REPS;
      return make(
        'P1',
        { weightKg: w, repsMin: need, repsMax: need, aim: Array(sets).fill(need) },
        MSG.p1BigJump(w, next, Math.round(jump * 100), need),
        [...whyTop, { label: 'Next weight', value: `${kg(next)} (+${Math.round(jump * 100)}%)` }, { label: 'Rule', value: `jumps over ${Math.round(MAX_JUMP_PCT * 100)}% need ${BIG_JUMP_EXTRA_REPS} extra reps first` }],
        'P1',
      );
    }
    return make(
      'P1',
      { weightKg: next, repsMin: range.min, repsMax: range.max, aim: Array(sets).fill(range.min) },
      MSG.p1(w, next, range.min, range.max),
      [...whyTop, { label: 'Next weight', value: kg(next) }],
      'P1',
    );
  }

  // P2. Same weight, one more rep on the sets below the top.
  const aim = lastReps.slice(0, 6).map((r) => (r < range.max ? r + 1 : range.max));
  return make(
    'P2',
    { weightKg: weightOrNull(w), repsMin: range.min, repsMax: range.max, aim, sets: aim.length },
    MSG.p2(weightOrNull(w), aim, lastReps),
    [lastWhy, rangeWhy],
    'P2',
  );
}

/**
 * S3: after pain on this exercise twice in a row the next target's weight is cut (the stored S3 finding holds the cut weight).
 * Only ever lowers the weight; a target with no weight, or a calibrating one, is left alone.
 */
export function applyPainCut(result: TargetResult, cut: { weightKg: number } | null | undefined): TargetResult {
  if (result.status !== 'target' || !cut || result.target.weightKg == null || cut.weightKg >= result.target.weightKg) return result;
  const target: Target = { ...result.target, weightKg: cut.weightKg, reason: 'S3' };
  return {
    ...result,
    target,
    ruleId: 'S3',
    headline: targetHeadline(target),
    message: `Pain on this exercise twice in a row, so the weight is cut to ${kg(cut.weightKg)}. ${result.message}`,
    why: [...result.why, { label: 'Pain cut', value: `${kg(result.target.weightKg)} → ${kg(cut.weightKg)}` }],
  };
}

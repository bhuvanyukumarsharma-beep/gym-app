// What to do next session on a ladder exercise (docs/calisthenics/LOGIC.md 5): the calisthenics computeTarget. Pure: the
// history index, kit, pain marks and today are passed in. The decision table (5.3) runs top to bottom; the first row wins.
// Added load hands over to the gym computeTarget / nextLoad (brief rule 7: no second load ladder).
import { formatKg } from '../format';
import { nextLoad, roundToAchievable, type GymProfile } from '../loads';
import { jointLabel } from '../pain';
import { computeTarget } from '../rules/target';
import type { PastEntry } from '../rules/types';
import {
  CALI_ADDED_LOAD_START_PCT,
  CALI_ADDED_LOAD_START_REPS,
  CALI_AFTER_TOP_HOLD_FACTOR,
  CALI_AFTER_TOP_HOLD_STEP_S,
  CALI_AFTER_TOP_REPS_FACTOR,
  CALI_BELOW_RANGE_SESSIONS,
  CALI_DELOAD_SET_FACTOR,
  CALI_FORM_BROKE_SHARE,
  CALI_FORM_TEMPO,
  CALI_FREE_SETS,
  CALI_GRAD_WINDOW_SESSIONS,
  CALI_HOLD_STEP_MAX_S,
  CALI_HOLD_STEP_PCT,
  CALI_HOLD_STEP_S,
  CALI_RANGE_BIAS_LOW_SHARE,
  CALI_REP_STEP,
  CALI_REST_BY_ROLE,
  CALI_TRANSITION_MAX_SESSIONS,
  CALI_WELCOME_BACK_MIN_SETS,
} from './constants';
import { exercisePhrase } from './format';
import { placeOf } from './ladderEdits';
import { painOn } from './safety';
import {
  availableExerciseOf,
  gradSets,
  graduated,
  openExerciseOf,
  qualifies,
  sessionScore,
  stepSessions,
  valueOf,
  workingStep,
  type LadderCtx,
  type StepSession,
} from './ladders';
import type { Exercise, JointId, Ladder, LadderStep, MuscleId, PainMark, PrescriptionSnapshot, TrainingLevel } from '@/types';

export type CaliRuleId = 'C5' | 'DELOAD' | 'C12' | 'OWN' | 'CALIBRATE' | 'TRANSITION' | 'C1' | 'AFTER_TOP' | 'C4' | 'FORM' | 'C2' | 'BAND' | 'LOAD' | 'FORMAT';

export interface Prescription {
  /** May differ from today's exercise when moving up or down. */
  exerciseId: string;
  /** Null for an exercise on no ladder (a plan's fixed exercise). */
  ladderId: string | null;
  /** Index of the prescribed exercise's step on the (effective) ladder. */
  stepIdx: number | null;
  sets: number;
  unit: 'reps' | 's';
  range: { min: number; max: number };
  /** One value per set; per side for a per-side step. */
  targets: number[];
  perSide: boolean;
  addedKg?: number;
  band?: string;
  tempo?: string;
  restS: number;
  /** Transition (R3): finish with the previous step. */
  mixed?: { exerciseId: string; sets: number; targets: number[]; unit: 'reps' | 's'; range: { min: number; max: number } };
  ruleId: CaliRuleId;
  why: string[];
  caution?: string;
  /** Last session on this step, as clean values per set ("10, 9, 8"); empty when none. */
  last: number[];
}

export interface PrescribeInput {
  /** Today's exercise. */
  exercise: Exercise;
  /** The effective ladders (with your edits). */
  ladders: readonly Ladder[];
  ctx: LadderCtx;
  level: TrainingLevel;
  rangeBias: 'low' | 'mid' | 'high';
  deload: boolean;
  pain: readonly PainMark[];
  gym: GymProfile;
  bodyweightKg: number | null;
  /** From a plan slot (C4); without one, free-workout defaults (LOGIC 5.7). */
  slot?: { sets: number; restS: number };
  /** The plan keeps this exercise (a support slot, a fixed exercise): progress in its range, never up or down a step. */
  hold?: boolean;
  /** First session back after a break (LOGIC 10.7): your last numbers, one set fewer. */
  comingBack?: boolean;
  muscleLabel?: (id: MuscleId) => string;
}

const range = (step: LadderStep) => ({ min: step.range.min, max: step.range.max });
const fill = (n: number, v: number) => Array.from({ length: n }, () => v);
const mid = (step: LadderStep) => Math.round((step.range.min + step.range.max) / 2);

/** Rest without a plan slot (LOGIC 5.2): by role. */
export function defaultRest(ex: Pick<Exercise, 'cali'>, ladder: Pick<Ladder, 'kind'> | null): number {
  const fam = ex.cali?.family ?? '';
  if (ex.cali?.skill || ladder?.kind === 'skill') return CALI_REST_BY_ROLE.skill;
  if (fam.startsWith('core_')) return CALI_REST_BY_ROLE.core;
  if (ladder) return CALI_REST_BY_ROLE.strength;
  return CALI_REST_BY_ROLE.accessory;
}

/**
 * Last session's clean value per set (LOGIC 5.4.1): per side for a per-side step, using the lower side of each pair. Sets logged
 * with a band only count on a band exercise.
 */
export function cleanValues(step: LadderStep, s: StepSession | undefined): number[] {
  if (!s) return [];
  const clean = s.sets.map((x) => x.set).filter((x) => !x.formBroke);
  if (!step.standard.perSide) return clean.map((x) => valueOf(step, x));
  const left = clean.filter((x) => x.side !== 'r').map((x) => valueOf(step, x));
  const right = clean.filter((x) => x.side !== 'l').map((x) => valueOf(step, x));
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => Math.min(left[i] ?? Infinity, right[i] ?? Infinity));
}

/** Values for `n` sets: the first n logged; missing sets take the lowest logged value (LOGIC 5.4.1). */
function toSets(values: number[], n: number, fallback: number): number[] {
  if (values.length === 0) return fill(n, fallback);
  const low = Math.min(...values);
  return Array.from({ length: n }, (_, i) => values[i] ?? low);
}

/** Double progression (LOGIC 5.4.1): one more rep on the first lowest set, or a few seconds on every hold; capped at the top. */
export function doubleProgression(step: LadderStep, last: number[], sets: number, bias: 'low' | 'mid' | 'high'): number[] {
  const { min, max } = step.range;
  const cap = bias === 'low' ? Math.min(max, min + Math.ceil((max - min) * CALI_RANGE_BIAS_LOW_SHARE)) : max;
  const base = toSets(last, sets, min);
  let out: number[];
  if (step.range.unit === 's') {
    out = base.map((v) => v + Math.min(CALI_HOLD_STEP_MAX_S, Math.max(CALI_HOLD_STEP_S, Math.round(v * CALI_HOLD_STEP_PCT))));
  } else {
    out = [...base];
    const low = Math.min(...out);
    const i = out.indexOf(low);
    out[i] = low + CALI_REP_STEP;
  }
  return out.map((v) => Math.min(cap, v));
}

/** Sets today: fewer in a deload week, one fewer on the first session back (never under 2, or under what was planned). */
export function setsToday(input: Pick<PrescribeInput, 'deload' | 'comingBack'>, base: number): number {
  if (input.deload) return Math.max(1, Math.round(base * CALI_DELOAD_SET_FACTOR));
  if (input.comingBack) return Math.min(base, Math.max(CALI_WELCOME_BACK_MIN_SETS, base - 1));
  return base;
}

const unitWord = (step: LadderStep) => (step.range.unit === 's' ? ' s' : '');
const listText = (vals: number[], step: LadderStep) => vals.map((v) => `${v}${unitWord(step)}`).join(', ');

/** "in your last 2 sessions", "in 2 of your last 3 sessions", or "in earlier sessions" when it was done longer ago. */
export function windowText(step: LadderStep, list: StepSession[], ctx: Pick<LadderCtx, 'exercises' | 'kit'>): string {
  const recent = list.slice(-CALI_GRAD_WINDOW_SESSIONS);
  const ok = recent.map((s) => qualifies(step, gradSets(s.sets, ctx.exercises, ctx.kit)));
  const n = ok.filter(Boolean).length;
  let tail = 0;
  for (let i = ok.length - 1; i >= 0 && ok[i]; i--) tail++;
  if (n === 0) return 'in earlier sessions';
  return tail === n && n > 1 ? `in your last ${n} sessions` : `in ${n} of your last ${recent.length} sessions`;
}

const progressWhy = (last: number[], step: LadderStep) =>
  step.range.unit === 's' ? `Last time ${listText(last, step)}. A few more seconds on each hold.` : `Last time ${listText(last, step)}. One more rep on your lowest set.`;
const WELCOME_BACK_WHY = 'Welcome back: the same numbers as last time, with one set fewer. Next session goes on from here.';
/** Last time's values for today's sets, never over the top of the range. */
const sameAgain = (last: number[], sets: number, step: LadderStep) => toSets(last, sets, step.range.min).map((v) => Math.min(v, step.range.max));

/** The band you used last on this step (the last banded set), or undefined. */
function lastBand(s: StepSession | undefined): string | undefined {
  if (!s) return undefined;
  for (let i = s.sets.length - 1; i >= 0; i--) if (s.sets[i].set.band) return s.sets[i].set.band;
  return undefined;
}

const DELOAD_WHY = 'Deload week: fewer sets, no pushing to the limit.';

/** "right wrist" or "chest", for a pain mark. */
export const painWhere = (pain: Pick<PainMark, 'kind' | 'locationId' | 'side'>, muscleLabel: (id: MuscleId) => string = (m) => m.replace(/_/g, ' ')): string =>
  pain.kind === 'joint' ? jointLabel(pain.locationId as JointId, pain.side) : muscleLabel(pain.locationId as MuscleId).toLowerCase();

/** R0: the same numbers as last time at most, with the caution line. With `next`: the step you would move up to loads the sore spot. */
function painRx(pain: PainMark, input: Pick<PrescribeInput, 'muscleLabel'>, last: number[], sets: number, step: LadderStep, next?: Exercise): Pick<Prescription, 'targets' | 'ruleId' | 'why' | 'caution'> {
  const where = painWhere(pain, input.muscleLabel);
  return {
    targets: sameAgain(last, sets, step),
    ruleId: 'C5',
    why: [
      next
        ? `You have met the standard, but ${exercisePhrase(next)} would load your ${where}, where you marked pain recently. Stay on this step for now.`
        : `You marked pain in your ${where} recently, so no increase this time: the same numbers as last time at most.`,
    ],
    caution: 'Stop if it hurts. If it lasts or limits movement, get it checked by a physio or doctor.',
  };
}
/**
 * The next prescription for a ladder exercise, or null when the exercise is on no ladder (the logger then shows last time).
 */
export function prescribe(input: PrescribeInput): Prescription | null {
  const { exercise: ex, ladders, ctx, deload, rangeBias } = input;
  const place = placeOf(ex.id, ladders);
  if (!place) return null;
  const { ladder, index: idx } = place;
  const step = ladder.steps[idx];
  const today = ctx.today;
  const sets = setsToday(input, input.slot?.sets ?? CALI_FREE_SETS);
  const restS = input.slot?.restS ?? defaultRest(ex, ladder);
  const list = stepSessions(step, ctx.history);
  const lastS = list[list.length - 1];
  const last = cleanValues(step, lastS);
  const name = exercisePhrase(ex);
  const isBand = ex.loadType === 'band' && ctx.kit.bands.length > 0;
  const bands = ctx.kit.bands;
  const bandNow = isBand ? (lastBand(lastS) && bands.some((b) => b.id === lastBand(lastS)) ? lastBand(lastS) : bands[0]?.id) : undefined;
  const bandLabel = (id: string | undefined) => bands.find((b) => b.id === id)?.label ?? 'band';
  const lastAddedKg = lastS ? Math.max(0, ...lastS.sets.filter((x) => x.exerciseId === ex.id).map((x) => x.set.weightKg ?? 0)) : 0;

  const base = {
    exerciseId: ex.id,
    ladderId: ladder.id,
    stepIdx: idx,
    sets,
    unit: step.range.unit,
    range: range(step),
    perSide: !!step.standard.perSide,
    restS,
    last,
    ...(ex.cali?.tempo ? { tempo: ex.cali.tempo } : {}),
    ...(bandNow ? { band: bandNow } : {}),
    ...(lastAddedKg > 0 ? { addedKg: lastAddedKg } : {}),
  };

  // R0. Pain on a joint this exercise loads, or on its main muscle: keep the step, no increase.
  const pain = painOn(ex, input.pain, today);
  if (pain) return { ...base, ...painRx(pain, input, last, sets, step) };

  // R1. Deload week.
  if (deload) {
    return { ...base, targets: fill(sets, step.range.min), ruleId: 'DELOAD', why: [DELOAD_WHY] };
  }

  // R2. Nothing logged on this step yet, or you set it as your step since: find your level.
  const work = workingStep(ladder, ctx);
  const chosen = work.source === 'override' && work.idx === idx;
  if (list.length === 0 || chosen) {
    const start = rangeBias === 'high' ? mid(step) : step.range.min;
    const why = chosen
      ? ['You set this as your step, so your targets start at the bottom of its range.']
      : [step.range.unit === 's'
          ? 'First time on this step: find your level. Stop each hold before your shape breaks.'
          : 'First time on this step: find your level. Stop each set 1 to 2 reps before your form breaks.'];
    return { ...base, targets: fill(sets, start), ruleId: 'CALIBRATE', why };
  }

  // LOGIC 10.7: the first session back keeps your last numbers, with no increase and no change of step.
  if (input.comingBack) return { ...base, targets: sameAgain(last, sets, step), ruleId: 'C12', why: [WELCOME_BACK_WHY] };

  // A step the plan holds: double progression in its range, nothing else.
  if (input.hold) {
    const atTop = last.length > 0 && last.every((v) => v >= step.range.max);
    const why = atTop ? 'You are at the top of the range. Keep these numbers: your plan keeps this exercise.' : progressWhy(last, step);
    return { ...base, targets: doubleProgression(step, last, sets, 'mid'), ruleId: 'C2', why: [why] };
  }

  const prevStep = idx > 0 ? ladder.steps[idx - 1] : undefined;
  const prevDone = prevStep ? graduated(ladder, idx - 1, ctx).done : false;
  const thisDone = graduated(ladder, idx, ctx);
  const inWindow = prevDone && list.length <= CALI_TRANSITION_MAX_SESSIONS;

  // R3. Transition: the old step is done, this one is new and still below its range.
  const lowest = last.length > 0 ? Math.min(...last) : 0;
  const prevEx = prevStep ? availableExerciseOf(prevStep, ctx) : null;
  if (inWindow && !thisDone.done && lowest < step.range.min && prevStep && prevEx) {
    const own = Math.ceil(sets / 2);
    const rest = sets - own;
    return {
      ...base,
      sets: own,
      targets: fill(own, step.range.min),
      ...(rest > 0 ? { mixed: { exerciseId: prevEx.id, sets: rest, targets: fill(rest, prevStep.range.max), unit: prevStep.range.unit, range: range(prevStep) } } : {}),
      ruleId: 'TRANSITION',
      why: [
        `Last time your lowest clean set was ${lowest}${unitWord(step)}, under the bottom of the range (${step.range.min}${unitWord(step)}).`,
        'Mix the new step with the old one until you can do the new one for the bottom of its range.',
      ],
    };
  }

  // Band mode (LOGIC 5.6): a lighter band once you meet the standard with this one; a stronger one when below range twice.
  if (isBand && bandNow) {
    const withBand = list.slice(-CALI_GRAD_WINDOW_SESSIONS).map((s) => {
      const clean = s.sets.filter((x) => !x.set.formBroke && x.set.band === bandNow).map((x) => x.set);
      return sessionScore(step, clean);
    });
    const bi = bands.findIndex((b) => b.id === bandNow);
    const lighter = bands[bi + 1];
    const stronger = bands[bi - 1];
    if (lighter && withBand.filter((v) => v >= step.standard.value).length >= step.standard.sessions) {
      return {
        ...base, band: lighter.id, targets: fill(sets, step.range.min), ruleId: 'BAND',
        why: [`You hit ${step.standard.sets} × ${step.standard.value} clean with the ${bandLabel(bandNow)} ${windowText(step, list, ctx)}.`, `Next: the ${lighter.label}, starting at the bottom of the range.`],
      };
    }
    const two = withBand.slice(-CALI_BELOW_RANGE_SESSIONS);
    if (stronger && two.length >= CALI_BELOW_RANGE_SESSIONS && two.every((v) => v < step.range.min)) {
      return {
        ...base, band: stronger.id, targets: fill(sets, Math.max(step.range.min, step.range.max - 2)), ruleId: 'BAND',
        why: [`Your last ${CALI_BELOW_RANGE_SESSIONS} sessions with the ${bandLabel(bandNow)} scored ${two.join(' and ')}, under ${step.range.min}.`, `Use the ${stronger.label} for now.`],
      };
    }
  }

  // R4. The standard is met and the next step is available: move up.
  const nextStep = ladder.steps[idx + 1];
  const nextEx = nextStep ? openExerciseOf(ladder, idx + 1, ctx) : null;
  const nextPain = thisDone.done && nextEx ? painOn(nextEx, input.pain, today) : null;
  if (nextEx && nextPain) return { ...base, ...painRx(nextPain, input, last, sets, step, nextEx) };
  if (thisDone.done && nextStep && nextEx) {
    const start = rangeBias === 'high' ? mid(nextStep) : nextStep.range.min;
    const { addedKg: _a, band: _b, tempo: _t, ...rest } = base;
    return {
      ...rest,
      exerciseId: nextEx.id,
      stepIdx: idx + 1,
      unit: nextStep.range.unit,
      range: range(nextStep),
      perSide: !!nextStep.standard.perSide,
      restS: input.slot?.restS ?? defaultRest(nextEx, ladder),
      ...(nextEx.cali?.tempo ? { tempo: nextEx.cali.tempo } : {}),
      targets: fill(sets, start),
      ruleId: 'C1',
      why: [`You hit ${step.standard.sets} × ${step.standard.value}${unitWord(step)} clean ${windowText(step, list, ctx)}. Next: ${exercisePhrase(nextEx)}.`],
    };
  }

  // R4b. The standard is met on the top step you can do: afterTop (LOGIC 5.4.2).
  if (thisDone.done) return afterTop(input, ladder, idx, step, base, last, sets);

  // R5. Below the range twice, outside a transition: step down.
  // Below range counts every working set, form flag or not: R6 deals with form (decision C2a; with the clean-only score a
  // session with half its sets marked would always step down first and R6 could never apply).
  const scores = list.map((s) => sessionScore(step, s.sets.map((x) => x.set)));
  const two = scores.slice(-CALI_BELOW_RANGE_SESSIONS);
  if (!inWindow && two.length >= CALI_BELOW_RANGE_SESSIONS && two.every((v) => v < step.range.min)) {
    for (let j = idx - 1; j >= 0; j--) {
      const down = ladder.steps[j];
      const downEx = availableExerciseOf(down, ctx);
      if (!downEx) continue;
      const aim = Math.max(down.range.min, down.range.max - 2);
      const { addedKg: _a, band: _b, tempo: _t, ...rest } = base;
      return {
        ...rest,
        exerciseId: downEx.id,
        stepIdx: j,
        unit: down.range.unit,
        range: range(down),
        perSide: !!down.standard.perSide,
        restS: input.slot?.restS ?? defaultRest(downEx, ladder),
        ...(downEx.cali?.tempo ? { tempo: downEx.cali.tempo } : {}),
        targets: fill(sets, aim),
        ruleId: 'C4',
        why: [
          `Your last ${CALI_BELOW_RANGE_SESSIONS} sessions on ${name} scored ${two.join(' and ')}, under the bottom of its range (${step.range.min}${unitWord(step)}).`,
          `Step down to ${exercisePhrase(downEx)} for now: ${sets} × ${aim}${unitWord(down)}.`,
        ],
      };
    }
  }

  // R6. Form broke down on half your sets, twice running: same targets, slower.
  const brokeShare = (s: StepSession) => s.sets.filter((x) => x.set.formBroke).length / s.sets.length;
  const lastTwo = list.slice(-2);
  if (lastTwo.length === 2 && lastTwo.every((s) => brokeShare(s) >= CALI_FORM_BROKE_SHARE)) {
    return {
      ...base,
      targets: toSets(last, sets, step.range.min).map((v) => Math.min(v, step.range.max)),
      tempo: CALI_FORM_TEMPO,
      ruleId: 'FORM',
      why: ['Form broke down on half your sets. Same targets, slower and cleaner.'],
    };
  }

  // Added weight on this exercise last time: the gym target logic takes over (LOGIC 5.5).
  if (lastAddedKg > 0 && ex.cali?.addLoadOk) return addedLoad(input, step, base, list, sets);

  // R7. Normal progress: double progression.
  const targets = doubleProgression(step, last, sets, rangeBias);
  const why = [progressWhy(last, step)];
  const lowCap = step.range.min + Math.ceil((step.range.max - step.range.min) * CALI_RANGE_BIAS_LOW_SHARE);
  if (rangeBias === 'low' && lowCap < step.range.max && targets.some((v) => v >= lowCap)) why.push('For strength, moving up a step beats very high reps.');
  return { ...base, targets, ruleId: 'C2', why };
}

/**
 * The target for a plan's exercise that is on no ladder (face pulls, stretches, burpees): its own rep range, one more rep on
 * the lowest set each session up to the top. Null for an exercise measured in metres.
 */
export function prescribeOwnRange(input: Omit<PrescribeInput, 'ladders' | 'level' | 'rangeBias' | 'hold'>): Prescription | null {
  const { exercise: ex, ctx, deload } = input;
  if (ex.measure === 'distance_m') return null;
  const own = ex.repRangeOverride ?? { min: ex.repMin, max: ex.repMax };
  const step: LadderStep = {
    exerciseId: ex.id,
    stage: 'beginner',
    range: { ...own, unit: ex.measure === 'time_s' ? 's' : 'reps' },
    standard: { sets: 1, value: own.max, sessions: 1, ...(ex.unilateral ? { perSide: true } : {}) },
  };
  const sets = setsToday(input, input.slot?.sets ?? CALI_FREE_SETS);
  const list = stepSessions(step, ctx.history);
  const last = cleanValues(step, list[list.length - 1]);
  const base = {
    exerciseId: ex.id, ladderId: null, stepIdx: null, sets, unit: step.range.unit, range: range(step), perSide: ex.unilateral,
    restS: input.slot?.restS ?? defaultRest(ex, null), last, ...(ex.cali?.tempo ? { tempo: ex.cali.tempo } : {}),
  };
  const pain = painOn(ex, input.pain, ctx.today);
  if (pain) return { ...base, ...painRx(pain, input, last, sets, step) };
  if (deload) return { ...base, targets: fill(sets, own.min), ruleId: 'DELOAD', why: [DELOAD_WHY] };
  if (last.length === 0) return { ...base, targets: fill(sets, own.min), ruleId: 'CALIBRATE', why: ['First time on this exercise: start at the bottom of its range and stop before your form breaks.'] };
  if (input.comingBack) return { ...base, targets: sameAgain(last, sets, step), ruleId: 'C12', why: [WELCOME_BACK_WHY] };
  const atTop = last.every((v) => v >= own.max);
  return { ...base, targets: doubleProgression(step, last, sets, 'mid'), ruleId: 'OWN', why: [atTop ? 'You are at the top of the range. Keep these numbers.' : progressWhy(last, step)] };
}

type Base = Omit<Prescription, 'targets' | 'ruleId' | 'why'>;

/** LOGIC 5.4.2: what happens once the top step you can do is met. */
function afterTop(input: PrescribeInput, ladder: Ladder, idx: number, step: LadderStep, base: Base, last: number[], sets: number): Prescription {
  const { ctx } = input;
  const ex = input.exercise;
  let mode = ladder.afterTop;
  const top = idx === ladder.steps.length - 1;
  const lock = top ? null : ctx.lock?.(ladder, idx + 1);
  const lead = top
    ? `You have met the standard on the top step of the ${ladder.name.toLowerCase()}.`
    : lock
      ? `You have met the standard, and the next step is locked. ${lock}.`
      : 'You have met the standard, and the next step needs equipment you have not ticked.';
  if (mode === 'add_load') {
    if (ctx.kit.items.includes('added_weight') && ex.cali?.addLoadOk) return startAddedLoad(input, step, base, sets, lead);
    mode = 'more_reps';
  }
  if (mode === 'none') {
    return { ...base, targets: toSets(last, sets, step.range.max), ruleId: 'AFTER_TOP', why: [lead, 'Keep these numbers: this step is the goal.'] };
  }
  const holds = step.range.unit === 's' || mode === 'more_time';
  if (holds) {
    const cap = Math.round(step.range.max * CALI_AFTER_TOP_HOLD_FACTOR);
    const targets = toSets(last, sets, step.range.max).map((v) => Math.min(cap, v + CALI_AFTER_TOP_HOLD_STEP_S));
    return { ...base, range: { min: step.range.min, max: cap }, targets, ruleId: 'AFTER_TOP', why: [lead, `Longer holds: ${CALI_AFTER_TOP_HOLD_STEP_S} s more each session, up to ${cap} s.`] };
  }
  const cap = Math.round(step.range.max * CALI_AFTER_TOP_REPS_FACTOR);
  const prev = toSets(last, sets, step.range.max);
  const targets = prev.map((v) => Math.min(cap, v + 1));
  const why = [lead, `More reps: one more each session, up to ${cap}.`];
  if (prev.every((v) => v >= cap)) why.push(ctx.kit.items.includes('added_weight') && ex.cali?.addLoadOk ? 'You are at the cap: try added weight next.' : 'You are at the cap: greasing the groove can keep it moving.');
  return { ...base, range: { min: step.range.min, max: cap }, targets, ruleId: 'AFTER_TOP', why };
}

/** First added load (LOGIC 5.5): 5 % of your body weight, rounded down to a weight you can make, at the bottom of 5–8 reps. */
function startAddedLoad(input: PrescribeInput, step: LadderStep, base: Base, sets: number, lead: string): Prescription {
  const ex = input.exercise;
  const bw = input.bodyweightKg;
  let kg = bw ? roundToAchievable(bw * CALI_ADDED_LOAD_START_PCT, ex, input.gym, 'down') : 0;
  if (kg <= 0) kg = nextLoad(0, ex, input.gym, 'up');
  const reps = Math.min(step.range.max, Math.max(step.range.min, CALI_ADDED_LOAD_START_REPS));
  return {
    ...base,
    addedKg: kg,
    targets: fill(sets, reps),
    ruleId: 'LOAD',
    why: [lead, `Add weight: +${formatKg(kg)} kg${bw ? ` (about ${Math.round(CALI_ADDED_LOAD_START_PCT * 100)}% of your body weight)` : ''}, ${reps} reps a set.`],
  };
}

/** Added-load progression through the gym computeTarget (LOGIC 5.5): the set's weight is the added kg. */
function addedLoad(input: PrescribeInput, step: LadderStep, base: Base, list: StepSession[], sets: number): Prescription {
  const ex = input.exercise;
  const own = list.filter((s) => s.sets.some((x) => x.exerciseId === ex.id));
  const entries: PastEntry[] = own
    .slice()
    .reverse()
    .map((s) => ({
      date: s.date,
      sets: s.sets.filter((x) => x.exerciseId === ex.id && !x.set.formBroke).map(({ set }) => ({ ...set, reps: step.range.unit === 's' ? set.seconds ?? 0 : set.reps })) as PastEntry['sets'],
    }));
  const result = computeTarget({
    exercise: { ...ex, measure: step.range.unit === 's' ? 'time_s' : 'reps', repRangeOverride: { min: step.range.min, max: step.range.max } },
    entries,
    gym: input.gym,
    today: input.ctx.today,
  });
  const lastKg = base.addedKg ?? 0;
  if (result.status === 'target') {
    const kg = result.target.weightKg ?? lastKg;
    const targets = toSets(result.target.aim, sets, result.target.repsMin);
    return { ...base, addedKg: kg, targets, ruleId: 'LOAD', why: [result.message, 'Added weight follows the same rules as your gym lifts.'] };
  }
  const last = (own[own.length - 1]?.sets ?? []).filter((x) => x.exerciseId === ex.id && !x.set.formBroke).map((x) => valueOf(step, x.set));
  return {
    ...base,
    addedKg: lastKg,
    targets: toSets(last, sets, step.range.min).map((v) => Math.min(v, step.range.max)),
    ruleId: 'LOAD',
    why: [`Same added weight as last time (+${formatKg(lastKg)} kg): one more session to see where you are.`],
  };
}

// ---------- text ----------
const amount = (v: number, unit: 'reps' | 's') => (unit === 's' ? `${v} s` : String(v));
const rangeText = (p: Pick<Prescription, 'range' | 'unit'>) => (p.range.min === p.range.max ? `${p.range.min}` : `${p.range.min}–${p.range.max}`) + (p.unit === 's' ? ' s' : '');
const extras = (p: Pick<Prescription, 'addedKg' | 'band' | 'perSide'>, bandLabel: (id: string) => string) =>
  [p.addedKg ? `+${formatKg(p.addedKg)} kg` : '', p.band ? `with the ${bandLabel(p.band)}` : '', p.perSide ? 'each side' : ''].filter(Boolean).join(', ');

/**
 * The target card's sentence (spec 8.1, 20.2): "Target: 3 × 8–12. Last time 10, 9, 8. Aim for 10, 9, 9." In a deload:
 * "Deload week: 2 sets, stop well before your limit." In a transition: "Today: 2 sets of diamond push-ups, then 1 set of push-ups."
 */
export function targetSentence(p: Prescription, names: { name: (id: string) => string; bandLabel?: (id: string) => string }): string {
  const bandLabel = names.bandLabel ?? ((id: string) => id);
  if (p.ruleId === 'DELOAD') return `Deload week: ${p.sets} ${p.sets === 1 ? 'set' : 'sets'}, stop well before your limit.`;
  const more = extras(p, bandLabel);
  const head = `Target: ${p.sets} × ${rangeText(p)}${more ? ` (${more})` : ''}.`;
  const last = p.last.length > 0 ? ` Last time ${p.last.map((v) => amount(v, p.unit)).join(', ')}.` : '';
  const aim = ` Aim for ${p.targets.map((v) => amount(v, p.unit)).join(', ')}.`;
  if (p.mixed) {
    const sets = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;
    return `Today: ${sets(p.sets)} of ${names.name(p.exerciseId)}, then ${sets(p.mixed.sets)} of ${names.name(p.mixed.exerciseId)}.${aim}`;
  }
  return `${head}${last}${aim}`;
}

/** "3 × 8–12" or "2 × 15–45 s", for the plan screen; a transition counts its "finish with" sets. */
export const setsRangeText = (p: Pick<Prescription, 'sets' | 'range' | 'unit' | 'mixed'>): string => `${p.sets + (p.mixed?.sets ?? 0)} × ${rangeText(p)}`;

/** The short line on a session card (spec 7.3): "Target 3 × 8–12 · aim 10, 9, 9". */
export function targetLine(p: Pick<Prescription, 'sets' | 'range' | 'unit' | 'targets'>): string {
  return `Target ${p.sets} × ${rangeText(p)} · aim ${p.targets.map((v) => amount(v, p.unit)).join(', ')}`;
}

/**
 * The workout card's target line (spec 7.3): "Target 3 × 8–12 · aim 10, 9, 9", or, when the rule names another exercise,
 * "Next step: diamond push-ups · 3 × 5–12 · aim 5, 5, 5" (C1) or "For now: incline push-ups · …" (C4).
 */
export function cardTargetLine(s: PrescriptionSnapshot, entryExerciseId: string, phraseOf: (exerciseId: string) => string): string {
  if (!s.exerciseId || s.exerciseId === entryExerciseId) return targetLine(s);
  return `${s.ruleId === 'C1' ? 'Next step' : 'For now'}: ${phraseOf(s.exerciseId)} · ${targetLine(s).replace(/^Target /, '')}`;
}

/** The summary's "Next: 3 × 8–12, aim 11, 10, 9" (spec 10). */
export function nextLine(p: Pick<Prescription, 'sets' | 'range' | 'unit' | 'targets'>, name: string | null): string {
  return `Next${name ? ` (${name})` : ''}: ${p.sets} × ${rangeText(p)}, aim ${p.targets.map((v) => amount(v, p.unit)).join(', ')}`;
}

/** What the entry keeps (spec 18.3): the prescription without the live-only parts. */
export function toSnapshot(p: Prescription): PrescriptionSnapshot {
  return {
    ruleId: p.ruleId,
    exerciseId: p.exerciseId,
    sets: p.sets,
    unit: p.unit,
    range: p.range,
    targets: p.targets,
    ...(p.addedKg ? { addedKg: p.addedKg } : {}),
    ...(p.band ? { band: p.band } : {}),
    ...(p.tempo ? { tempo: p.tempo } : {}),
    restS: p.restS,
    why: p.why,
  };
}

/** The draft for set number `setIndex` (LOGIC 6.4): the target for that set, else the last target. */
export function draftFromPrescription(p: Prescription, setIndex: number): { amount: number; addedKg: number | null; band?: string } {
  const amountFor = p.targets[Math.min(setIndex, p.targets.length - 1)] ?? p.range.min;
  return { amount: amountFor, addedKg: p.addedKg ?? null, ...(p.band ? { band: p.band } : {}) };
}

/** True when two snapshots ask for the same thing (no write needed). */
export function sameSnapshot(a: PrescriptionSnapshot | undefined, b: PrescriptionSnapshot | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}


/** The target card's short label for the rule that decided (spec 8.1). */
export const RX_LABEL: Record<CaliRuleId, string> = {
  C5: 'Go easy: pain',
  DELOAD: 'Deload week',
  C12: 'Welcome back',
  OWN: 'Add a rep',
  CALIBRATE: 'First time on this step',
  TRANSITION: 'Mixing old and new step',
  C1: 'Ready to move up',
  AFTER_TOP: 'Past the top step',
  C4: 'Step down for now',
  FORM: 'Cleaner, slower',
  C2: 'Add a rep',
  BAND: 'Change band',
  LOAD: 'Added weight',
  FORMAT: 'Against the clock',
};

/** The rule's one-line reason, under the Why? lines (LOGIC 5.3). */
export const RX_EXPLAIN: Record<CaliRuleId, string> = {
  C5: 'With recent pain on a joint or muscle this exercise uses, the target never goes up. A pain mark of 2 or more counts for 14 days.',
  DELOAD: 'Every fourth week has fewer sets and easier targets, so you recover and come back stronger.',
  C12: 'After 10 days or more without calisthenics, the first session back uses your last numbers with one set fewer, so you ease in.',
  OWN: 'This exercise is on no ladder, so it stays the same: one more rep on your lowest set each session (or a few seconds on each hold), up to the top of its range.',
  CALIBRATE: 'With nothing logged on this step yet, the target starts at the bottom of its range. Your first session sets the level.',
  TRANSITION: 'While a new step is still below its range, you do part of the work on it and finish with the step before, for up to 4 sessions.',
  C1: 'A step is done when you meet its standard (sets × reps or seconds, all clean) in 2 of your last 3 sessions on it.',
  AFTER_TOP: 'Once the hardest step you can do is done, targets grow past the top of its range, or you add weight.',
  C4: 'Below the bottom of the range in your last 2 sessions means the step is too hard for now. The step before, near the top of its range, keeps you progressing.',
  FORM: 'When form breaks on half your sets twice running, the targets stay the same and the lowering slows down.',
  C2: 'Within a step, one more rep on your lowest set each session (or a few seconds on each hold), up to the top of the range.',
  BAND: 'On band-assisted steps, the band is part of the target: lighter once you meet the standard, stronger after two sessions below the range.',
  LOAD: 'With added weight, targets follow the same rules as your gym lifts: more reps first, then the next weight you can make.',
  FORMAT: 'EMOM, AMRAP and Tabata sets are kept easy enough to repeat. They show which step you are on, but they don\'t move you up or down.',
};

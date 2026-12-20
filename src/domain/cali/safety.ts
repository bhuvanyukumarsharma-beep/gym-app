// Foundations and pain for calisthenics (docs/calisthenics/LOGIC.md 4.8, 11 C5, 12): which ladders and steps are open to you,
// and what to do instead of an exercise that hurts. Pure.
import { daysBetween } from '../chart';
import { PAIN_AVOID_DAYS, PAIN_AVOID_MIN_SEVERITY } from '../constants';
import { isAvailable } from './kit';
import { graduated, stepIds, workingStep, type LadderCtx } from './ladders';
import { ladderStepOf } from './stepSwitch';
import { testShortName } from './tests';
import type { Exercise, IsoDate, JointId, KitState, Ladder, LevelTest, MuscleId, PainMark, PrereqOverrides, Prerequisite, TestResult } from '@/types';

// ---------- foundations (LOGIC 4.8) ----------

export interface PrereqStatus {
  prerequisite: Prerequisite;
  met: boolean;
}

/** Whether each prerequisite is met: a test result at or over the minimum, or a step graduated on any ladder. */
export function prereqStatuses(ladder: Ladder, ladders: readonly Ladder[], ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit'>, tests: readonly TestResult[]): PrereqStatus[] {
  const stepDone = (exerciseId: string) =>
    ladders.some((l) => {
      const i = l.steps.findIndex((s) => s.exerciseId === exerciseId);
      return i >= 0 && graduated(l, i, ctx).done;
    });
  const latest = (testId: string) => tests.find((t) => t.testId === testId)?.value;
  return ladder.prerequisites.map((p) => ({
    prerequisite: p,
    met: p.anyOf.some((a) => ('test' in a ? (latest(a.test) ?? -1) >= a.min : stepDone(a.step))),
  }));
}

/** How to meet a foundation: "30 in the push-ups test, or finish the diamond push-ups step." */
export function foundationHow(p: Prerequisite, tests: ReadonlyMap<string, LevelTest>, phrase: (exerciseId: string) => string): string {
  const ways = p.anyOf.map((a) => {
    if ('step' in a) return `finish the ${phrase(a.step)} step`;
    const t = tests.get(a.test);
    return t ? `${a.min}${t.kind === 'max_hold' ? ' s' : ''} in the ${testShortName(t).toLowerCase()} test` : '';
  }).filter(Boolean);
  const text = ways.join(', or ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export interface GateOpts {
  /** Ladders you chose to see anyway ("I understand, show it anyway"). */
  overrides: PrereqOverrides;
  /** The "Show advanced skills" setting. It shows advanced ladders; plans still build the base first. */
  showAdvanced: boolean;
}
export interface LadderGate {
  /** Open to you: foundations met, you already train it, you chose to see it, or the setting is on. */
  open: boolean;
  /** The foundations of the whole ladder that aren't met yet, also when it is open. */
  unmet: PrereqStatus[];
}

/** A step that is also on an everyday ladder (chest-to-bar pull-ups) belongs to that one: it never locks on an advanced ladder. */
function everyday(ladder: Ladder, i: number, ladders: readonly Ladder[]): boolean {
  if (!ladder.advanced) return false;
  const ids = new Set(stepIds(ladder.steps[i]));
  return ladders.some((l) => !l.advanced && l.steps.some((s) => ids.has(s.exerciseId)));
}

/** The hardest step you have trained, or set yourself; -1 for none. Test results and steps of an everyday ladder don't count. */
export function trainedIdx(ladder: Ladder, ladders: readonly Ladder[], ctx: LadderCtx): number {
  const w = workingStep(ladder, { ...ctx, placement: undefined });
  if (w.source === 'none' || (w.source !== 'override' && everyday(ladder, w.idx, ladders))) return -1;
  return w.idx;
}

export function ladderGate(ladder: Ladder, ladders: readonly Ladder[], ctx: LadderCtx, o: GateOpts): LadderGate {
  const unmet = prereqStatuses(ladder, ladders, ctx, ctx.history.tests).filter((p) => !p.met && !p.prerequisite.fromStep);
  return { unmet, open: unmet.length === 0 || o.overrides[ladder.id] != null || (o.showAdvanced && ladder.advanced) || trainedIdx(ladder, ladders, ctx) >= 0 };
}

/** A label inside a sentence: "Hold a wall handstand" → "hold a wall handstand"; "L-sit" stays. */
export const lowerFirst = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const needs = (list: readonly PrereqStatus[]): string => `Needs: ${list.map((p) => lowerFirst(p.prerequisite.label)).join(', ')}`;

/**
 * Why a step is locked by its foundations ("Needs: 10 strict pull-ups"), or null. A step you have trained, and anything easier,
 * never locks. The ladder functions read it as `ctx.lock`.
 */
export function stepLocker(ladders: readonly Ladder[], ctx: LadderCtx, o: GateOpts): NonNullable<LadderCtx['lock']> {
  const cache = new Map<string, (string | null)[]>();
  const reasonsOf = (ladder: Ladder): (string | null)[] => {
    const gate = ladderGate(ladder, ladders, ctx, o);
    const trained = trainedIdx(ladder, ladders, ctx);
    const from = prereqStatuses(ladder, ladders, ctx, ctx.history.tests)
      .filter((p) => !p.met && p.prerequisite.fromStep)
      .map((p) => ({ p, at: ladder.steps.findIndex((s) => s.exerciseId === p.prerequisite.fromStep) }));
    return ladder.steps.map((_, n) => {
      if (n <= trained || o.overrides[ladder.id] || everyday(ladder, n, ladders)) return null;
      const missing = [...(gate.open ? [] : gate.unmet), ...from.filter((x) => x.at >= 0 && n >= x.at).map((x) => x.p)];
      return missing.length > 0 ? needs(missing) : null;
    });
  };
  return (ladder, i) => {
    if (ladder.prerequisites.length === 0) return null;
    let reasons = cache.get(ladder.id);
    if (!reasons) {
      reasons = reasonsOf(ladder);
      cache.set(ladder.id, reasons);
    }
    return reasons[i] ?? null;
  };
}

/** The advanced ladders that show with the everyday ones. */
export const openLadders = (ladders: readonly Ladder[], ctx: LadderCtx, o: GateOpts): Set<string> =>
  new Set(ladders.filter((l) => l.advanced && ladderGate(l, ladders, ctx, o).open).map((l) => l.id));

/** With "Show advanced skills" off: the steps to hide, and the very hard steps that show because their ladder is open (LOGIC 12.6). */
export function skillVisibility(ladders: readonly Ladder[], open: ReadonlySet<string>): { hidden: Set<string>; shown: Set<string> } {
  const steps = (keep: (l: Ladder) => boolean) => ladders.filter(keep).flatMap((l) => l.steps.map((s) => s.exerciseId));
  const usual = new Set(steps((l) => !l.advanced || open.has(l.id)));
  return { hidden: new Set(steps((l) => l.advanced && !open.has(l.id)).filter((id) => !usual.has(id))), shown: new Set(steps((l) => open.has(l.id))) };
}

// ---------- pain (LOGIC 3.6, 5.3 R0, 11 C5) ----------

/** Does this mark say something about this exercise: a joint it loads, or its main muscle. */
export const markTouches = (ex: Pick<Exercise, 'jointStress' | 'primary'>, m: Pick<PainMark, 'kind' | 'locationId'>): boolean =>
  m.kind === 'joint' ? ex.jointStress.includes(m.locationId as JointId) : ex.primary.includes(m.locationId as MuscleId);

/** A mark that still counts: moderate or worse, in the last 14 days (the window the swap list uses too). */
export function recentMark(m: Pick<PainMark, 'severity' | 'createdAt'>, today: IsoDate): boolean {
  const age = daysBetween(m.createdAt.slice(0, 10), today);
  return m.severity >= PAIN_AVOID_MIN_SEVERITY && age >= 0 && age <= PAIN_AVOID_DAYS;
}

/** The latest recent pain mark on a joint this exercise loads, or on its main muscle (LOGIC 5.3 R0). */
export function painOn(ex: Pick<Exercise, 'jointStress' | 'primary'>, marks: readonly PainMark[], today: IsoDate): PainMark | null {
  return marks.filter((m) => recentMark(m, today) && markTouches(ex, m)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
}

/** Sharp pain, tingling or numbness: rest the area. */
export const redFlag = (m: Pick<PainMark, 'severity' | 'type'>): boolean => m.severity === 3 || m.type === 'tingling';

export interface Friendlier {
  exercise: Exercise;
  /** 'spares' leaves the joint alone; 'less' loads the wrist, or the muscle, less. */
  kind: 'spares' | 'less';
}

/**
 * The exercise to try instead of one that hurts (LOGIC 11, C5 note): the same family, no harder, possible with your kit, and no
 * load on the sore joint; the step before on your ladder first, then the closest in difficulty. Most push-ups load the wrist, so
 * for moderate wrist pain the versions with a low wrist load count too. A sore muscle gets the step before. Null when nothing is
 * clearly kinder: then the advice is to leave the exercise out.
 */
export function friendlierExercise(ex: Exercise, mark: PainMark, o: { exercises: ReadonlyMap<string, Exercise>; ladders: readonly Ladder[]; kit: KitState; locked?: (ex: Exercise) => boolean }): Friendlier | null {
  const cali = ex.cali;
  if (!cali) return null;
  const place = ladderStepOf(ex.id, o.ladders);
  const can = (e: Exercise) => e.id !== ex.id && !e.hidden && !o.locked?.(e) && isAvailable(e, o.kit) && !(e.loadType === 'band' && o.kit.bands.length === 0);

  if (mark.kind === 'muscle') {
    if (redFlag(mark) || !place) return null;
    const before = place.ladder.steps.slice(0, place.index).reverse();
    const easier = before.map((s) => o.exercises.get(s.exerciseId)).find((e): e is Exercise => !!e && can(e));
    return easier ? { exercise: easier, kind: 'less' } : null;
  }

  const joint = mark.locationId as JointId;
  /** 0 the step before, 1 a step further down, 2 another version of this step, 3 the rest of the family. */
  const rank = (e: Exercise) => {
    const i = place ? place.ladder.steps.findIndex((s) => stepIds(s).includes(e.id)) : -1;
    if (!place || i < 0 || i > place.index) return 3;
    return i === place.index ? 2 : i === place.index - 1 ? 0 : 1;
  };
  const gap = (e: Exercise) => cali.difficulty - (e.cali?.difficulty ?? 0);
  const pool = [...o.exercises.values()]
    .filter((e) => e.cali?.family === cali.family && e.cali.difficulty <= cali.difficulty && can(e))
    .sort((a, b) => rank(a) - rank(b) || gap(a) - gap(b));
  const spares = pool.find((e) => !e.jointStress.includes(joint));
  if (spares) return { exercise: spares, kind: 'spares' };
  if (joint !== 'wrist' || redFlag(mark) || cali.wristLoad === 'low') return null;
  const less = pool.filter((e) => e.cali?.wristLoad === 'low').sort((a, b) => gap(a) - gap(b))[0];
  return less ? { exercise: less, kind: 'less' } : null;
}

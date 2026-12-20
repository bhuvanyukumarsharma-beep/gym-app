// Too easy / Too hard (calisthenics logic 4.7): today's entry moves to the next or previous step you can do on the same ladder.
// It walks your effective ladder (with your own steps), says why the next step is locked, and never moves you up onto a sore joint.
import type { Exercise, Ladder, LadderStep } from '@/types';

export type StepDirection = 'easier' | 'harder';

export type StepSwitch =
  | { kind: 'found'; ladder: Ladder; step: LadderStep; exercise: Exercise }
  | { kind: 'none'; message: string };

export interface StepSwitchInput {
  current: Exercise;
  direction: StepDirection;
  ladders: readonly Ladder[];
  byId: ReadonlyMap<string, Exercise>;
  /** Can you do it with your equipment? */
  available: (ex: Exercise) => boolean;
  /** Already in today's workout: skipped, the next one along is offered. */
  inSessionIds: ReadonlySet<string>;
  /** Why a step is locked ("Needs rings"), from the ladder status; named when the next step along cannot be done. */
  lockedReason?: (ladder: Ladder, stepIndex: number) => string | null;
  /** The sore joint this exercise loads (a recent pain mark), or null. Only Too easy asks. */
  sore?: (ex: Exercise) => string | null;
}

/** The ladder this exercise is a step of (the first, if several), and where. */
export function ladderStepOf(exerciseId: string, ladders: readonly Ladder[]): { ladder: Ladder; index: number } | null {
  for (const ladder of ladders) {
    const index = ladder.steps.findIndex((s) => s.exerciseId === exerciseId);
    if (index >= 0) return { ladder, index };
  }
  // An alternative of a step counts as that step ("knee push-ups" sits with incline push-ups).
  for (const ladder of ladders) {
    const index = ladder.steps.findIndex((s) => s.alts?.includes(exerciseId));
    if (index >= 0) return { ladder, index };
  }
  return null;
}

export function stepSwitch(input: StepSwitchInput): StepSwitch {
  const { current, direction, ladders, byId, available, inSessionIds } = input;
  const place = ladderStepOf(current.id, ladders);
  if (!place) return { kind: 'none', message: `${current.name} is not on a ladder yet. Use Swap to pick something else for today.` };
  const delta = direction === 'harder' ? 1 : -1;
  const foundations = (i: number) => input.lockedReason?.(place.ladder, i)?.includes('Needs:') ?? false;
  for (let i = place.index + delta; i >= 0 && i < place.ladder.steps.length; i += delta) {
    const step = place.ladder.steps[i];
    const ex = byId.get(step.exerciseId);
    if (direction === 'harder' && foundations(i)) break; // a step behind a locked one is locked too
    if (!ex || inSessionIds.has(ex.id) || !available(ex)) continue;
    const joint = direction === 'harder' ? input.sore?.(ex) : null;
    if (joint) return { kind: 'none', message: `You marked ${joint} pain recently, so stay on this step or go easier for now.` };
    return { kind: 'found', ladder: place.ladder, step, exercise: ex };
  }
  const atEnd = direction === 'harder' ? place.index === place.ladder.steps.length - 1 : place.index === 0;
  const nextIdx = place.index + delta;
  const nextEx = place.ladder.steps[nextIdx] ? byId.get(place.ladder.steps[nextIdx].exerciseId) : undefined;
  const why = !atEnd && nextEx && input.lockedReason?.(place.ladder, nextIdx);
  const lockedLine = why ? ` ${nextEx.name}: ${why.charAt(0).toLowerCase()}${why.slice(1)}.` : '';
  if (direction === 'harder') {
    const more = current.cali?.addLoadOk ? ' Add weight instead?' : ' Add a rep or a few seconds instead.';
    return { kind: 'none', message: (atEnd ? `${current.name} is the hardest step of the ${place.ladder.name.toLowerCase()}.` : `${foundations(nextIdx) ? 'The next step is locked.' : 'No harder step with your equipment.'}${lockedLine}`) + more };
  }
  return { kind: 'none', message: atEnd ? `${current.name} is the easiest step of the ${place.ladder.name.toLowerCase()}.` : 'No easier step with your equipment. Try fewer reps or a shorter hold.' };
}

/** What confirming does (the existing swap mechanism): no sets yet → replace in place; sets logged → add after it. */
export const stepSwitchMode = (setsLogged: number): 'replace' | 'insert' => (setsLogged === 0 ? 'replace' : 'insert');

/** "3–5 reps" or "10–20 s", from a ladder step's range. */
export function stepRangeText(step: Pick<LadderStep, 'range'>): string {
  const { min, max, unit } = step.range;
  const span = min === max ? `${min}` : `${min}–${max}`;
  return unit === 's' ? `${span} s` : `${span} reps`;
}

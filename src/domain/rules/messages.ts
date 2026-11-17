// Wording for targets. Weights go through formatKg (at most one decimal, no trailing zero).
import { formatKg } from '../format';
import type { RuleId, Target } from './types';

/** The rule's one-line reason, shown under "Why?". From docs/logic.md section 7. */
export const RULE_EXPLAIN: Record<'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'calibrating', string> = {
  P1: 'Double progression: keep the weight until every set reaches the top of the rep range, then add one step and build the reps back up.',
  P2: 'Double progression: same weight, and add one rep to the sets that are below the top of the range.',
  P3: 'If you fall below the range, go back or lighter. Chasing reps you cannot do is worse than a smaller step.',
  P4: 'Beating the top of the range by 3 or more reps means the weight is too light, so jump two steps (at least 5%).',
  P5: 'After more than 14 days off, restart at 90% of your last working weight and build back up.',
  calibrating: 'The app needs two sessions of an exercise before it suggests anything. Aim for a weight that leaves 1 to 3 reps in reserve.',
};

const kg = (n: number) => `${formatKg(n)} kg`;

/** "10, 10, 9". */
export const repsList = (reps: readonly number[]) => reps.join(', ');

/** "62.5 kg × 6–10 · 3 sets", "6 kg × 22 reps · 3 sets", "40 s · 3 sets". `unit` is "reps", "s" or "m". */
export function targetHeadline(t: Pick<Target, 'weightKg' | 'repsMin' | 'repsMax' | 'sets'>, unit: 'reps' | 's' | 'm' = 'reps'): string {
  const amount = unit === 'reps' ? (t.repsMin === t.repsMax ? `${t.repsMin} reps` : `${t.repsMin}–${t.repsMax}`) : `${t.repsMin} ${unit}`;
  const sets = `${t.sets} ${t.sets === 1 ? 'set' : 'sets'}`;
  return t.weightKg != null && t.weightKg > 0 ? `${kg(t.weightKg)} × ${amount} · ${sets}` : `${amount} · ${sets}`;
}

export const MSG = {
  calibratingFirst: 'First time with this one. Pick a weight that leaves 1 to 3 reps in reserve; the app suggests targets from your second session.',
  calibratingSecond: 'One more session and the app can suggest a target. Keep the weight that leaves 1 to 3 reps in reserve.',
  none: (name: string) => `${name} has no target.`,
  p1: (w: number, next: number, min: number, max: number) => `Every set reached ${max}. Add one step: ${kg(w)} → ${kg(next)}, back to ${min} reps.`,
  p1NoLoad: (max: number) => `Every set reached ${max}. This one is progressed with reps; try a harder variation or a heavier band when you are ready.`,
  p1BigJump: (w: number, next: number, pct: number, reps: number) =>
    `Every set reached the top, but the next weight is ${kg(next)}, a jump of ${pct}%. Stay at ${kg(w)} and aim for ${reps} reps on every set first.`,
  p1NoHeavier: (w: number, max: number) => `Every set reached ${max}, and your gym has nothing heavier than ${kg(w)}. Stay at ${kg(w)} and keep the reps at ${max}.`,
  p1Rir0: (max: number) => `Every set reached ${max}, but the last set had nothing in reserve. Hit ${max} again with a rep or two left, then the weight goes up.`,
  p2: (w: number | null, aim: readonly number[], last: readonly number[]) => `${w != null && w > 0 ? `Same ${kg(w)}. ` : ''}Aim for ${repsList(aim)} (last: ${repsList(last)}).`,
  p3Jump: (now: number, back: number, reps: readonly number[], smaller: boolean) =>
    `${kg(now)} was a big jump (${repsList(reps)}). Back to ${kg(back)}.${smaller ? ' Next time the step will be smaller.' : ''}`,
  p3Twice: (w: number, min: number, to: number, mid: number) => `Below ${min} reps twice at ${kg(w)}. Drop to ${kg(to)}, which should give about ${mid} reps.`,
  p4: (first: number, w: number, min: number, max: number, to: number) => `${first} reps at ${kg(w)} on a ${min}–${max} range is too light. Jump to ${kg(to)}.`,
  p5: (days: number, to: number, w: number) => `${days} days since you last did this. Restart at ${kg(to)} (90% of ${kg(w)}).`,
  hold: (to: number, last: number) => `Hold for ${to} s (last time: ${last} s).`,
} satisfies Record<string, unknown>;

export const reasonLabel = (id: RuleId): string => ({ P1: 'Add weight', P2: 'Add reps', P3: 'Go lighter', P4: 'Too light', P5: 'Back after a break', S3: 'Lighter after pain' } as Partial<Record<RuleId, string>>)[id] ?? id;

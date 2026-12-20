// The sentences of the calisthenics rules C1 and C3–C12 (docs/calisthenics/LOGIC.md 11), with named slots. Tests pin every one.
// Rules for the words: name the exercise and the numbers, no exclamation marks, never a diagnosis, and pain always ends with
// where to get it checked.

/** LOGIC 11 C5: every pain card ends with this, word for word. */
export const GET_IT_CHECKED = 'If it lasts or limits movement, get it checked by a physio or doctor.';

const unit = (v: number, s: boolean) => (s ? `${v} s` : `${v}`);
const listOr = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}${xs.length > 2 ? ',' : ''} or ${xs[xs.length - 1]}`);
export const listAnd = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const CALI_TEMPLATES = {
  C1: (p: { exercise: string; sets: number; value: number; seconds: boolean; window: string; next: string }) =>
    `${p.exercise}: ${p.sets} × ${unit(p.value, p.seconds)} clean ${p.window}. Next time, try ${p.next}.`,
  C3: (p: { exercise: string; score: number; seconds: boolean; weeks: number; tips: readonly string[] }) =>
    `${p.exercise} has stayed at ${unit(p.score, p.seconds)}${p.seconds ? '' : p.score === 1 ? ' rep' : ' reps'} for ${p.weeks} weeks. Try ${p.tips.length > 1 ? 'one of: ' : 'this: '}${listOr(p.tips)}.`,
  C4: (p: { exercise: string; min: number; seconds: boolean; scores: readonly number[]; previous: string }) =>
    `${p.exercise}: below ${unit(p.min, p.seconds)} for two sessions (${p.scores.map((s) => unit(s, p.seconds)).join(' and ')}). Drop to ${p.previous} for now and build back up.`,
  /** `after`: the pain was marked on this exercise; otherwise you did it since the mark. `instead` null: nothing kinder to offer. */
  C5: (p: { where: string; exercise: string; after: boolean; instead: string | null; lessWrist: boolean }) => {
    const lead = p.after ? `You marked ${p.where} pain after ${p.exercise}.` : `You marked ${p.where} pain recently, and did ${p.exercise} since.`;
    const advice = p.instead
      ? `Try ${p.instead} instead for now${p.lessWrist ? ': less load on the wrist' : ''}.`
      : `Leave ${p.after ? 'it' : `${p.exercise}`} out for now.`;
    return `${lead} ${advice} ${GET_IT_CHECKED}`;
  },
  C6: (p: { skill: string; missing: readonly string[]; support: readonly string[] }) =>
    `${p.skill} needs a base first: ${p.missing.join(', ')}. ${p.support.length > 0 ? `Your plan trains ${listAnd(p.support)} until then.` : 'Once you can do that, it joins your plan.'}`,
  C7: () => 'Time to retest. It takes about 20 minutes and updates your steps.',
  C8: (p: { block: number }) => `Block ${p.block} done. Start block ${p.block + 1}?`,
  C9: (p: { skills: string; hasPractice: boolean }) =>
    `${upperFirst(p.skills)} improve with short, frequent practice. ${p.hasPractice ? 'Your plan offers a 10-minute skill session on rest days: try it this week.' : 'Add a 10-minute skill session on a rest day.'}`,
  C10: (p: { sets: number; avg: number }) =>
    `You did ${p.sets} sets this week, up from about ${p.avg}. Tendons adapt slower than muscles; keep next week closer to ${p.avg}.`,
  C11: (p: { done: readonly [number, number]; planned: number; smaller: number }) =>
    `You've done ${p.done[0] === p.done[1] ? p.done[0] : `${p.done[0]} and ${p.done[1]}`} of ${p.planned} planned sessions ${p.done[0] === p.done[1] ? 'for two weeks' : 'in the last two weeks'}. Want a ${p.smaller}-day plan instead?`,
  C12: (p: { long: boolean }) =>
    `Welcome back. Today's targets match last time with one set fewer, to ease back in.${p.long ? ' A retest is a good idea after a long break.' : ''}`,
} as const;

export const CALI_TIPS = {
  negative: 'add a slow negative set at the end',
  gtg: 'grease the groove on it',
  rest: 'rest longer between sets',
  swap: (exercise: string) => `switch to ${exercise} for two weeks`,
} as const;

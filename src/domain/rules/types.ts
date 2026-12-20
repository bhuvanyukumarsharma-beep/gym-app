// Shared types for the suggestion engine (docs/build-spec.md 5.2). The engine itself arrives in M5b; targets (P1–P5) are here.
import type { Exercise, IsoDate, SetRow } from '@/types';

/** The calisthenics rules (docs/calisthenics/LOGIC.md 11). C2 is the target card, not a rule here. */
export type CaliRuleId = 'C1' | 'C3' | 'C4' | 'C5' | 'C6' | 'C7' | 'C8' | 'C9' | 'C10' | 'C11' | 'C12';
export type RuleId = CaliRuleId | 'S1' | 'S2' | 'S3' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'G1' | 'G2' | 'W1' | 'W2' | 'W3' | 'W4' | 'F1' | 'B1' | 'I1';

/** One line of a "Why?" panel: what the rule looked at. */
export interface WhyItem {
  label: string;
  value: string;
  date?: IsoDate;
}

/** Next session's plan for one exercise. `aim` is the reps to pre-fill for each set, in order. */
export interface Target {
  weightKg: number | null;
  repsMin: number;
  repsMax: number;
  sets: number;
  reason: RuleId;
  aim: number[];
}

/** The sets of one past workout of an exercise, as the target rules read them. */
export interface PastEntry {
  date: IsoDate;
  sets: readonly (Pick<SetRow, 'type' | 'weightKg' | 'reps' | 'order'> & Partial<Pick<SetRow, 'seconds' | 'metres' | 'rir' | 'side'>>)[];
}

export type TargetExercise = Pick<Exercise, 'equipment' | 'loadType' | 'measure' | 'repMin' | 'repMax' | 'category'> &
  Partial<Pick<Exercise, 'incrementKg' | 'source' | 'repRangeOverride'>> & { stackStepKg?: number | null };

export type TargetResult =
  | { status: 'none' }
  | { status: 'calibrating'; message: string; why: WhyItem[] }
  | {
      status: 'target';
      target: Target;
      ruleId: RuleId;
      /** "62.5 kg × 6–10 · 3 sets" */
      headline: string;
      /** What happened last time and what to do, in a sentence or two. */
      message: string;
      why: WhyItem[];
      /** The rule's one-line reason from docs/logic.md. */
      explain: string;
    };

import type { Rule } from './engine';
import { F1, G1, G2, I1, P_RULES } from './progress';
import { S1, S2, S3 } from './safety';
import { B1, W1, W2, W3, W4 } from './weekly';
import type { RuleId } from './types';

/** All 17 rules, in the order of docs/build-spec.md 5.5. */
export const ALL_RULES: readonly Rule[] = [S1, S2, S3, ...P_RULES, G1, G2, W1, W2, W3, W4, F1, B1, I1];
export const RULES_BY_ID: ReadonlyMap<RuleId, Rule> = new Map(ALL_RULES.map((r) => [r.id, r]));

/** Which rules run when (spec 5.1). */
export const WHEN = {
  /** A pain mark is saved. */
  painSaved: ['S1', 'S2', 'S3'],
  /** A workout is finished or edited, for the exercises in it. */
  sessionDone: ['S2', 'S3', 'P1', 'P2', 'P3', 'P4', 'P5', 'F1', 'G1', 'G2', 'I1'],
  /** The app is opened. */
  appOpened: ['S1', 'S2', 'G2', 'P5'],
  /** A new Monday has started since the last weekly run. */
  weekly: ['W1', 'W2', 'W3', 'W4', 'B1'],
} as const satisfies Record<string, readonly RuleId[]>;

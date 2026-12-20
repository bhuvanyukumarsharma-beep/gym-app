import { CALI_RULES } from './cali';
import type { Rule } from './engine';
import { gymOnly } from './gymOnly';
import { F1, G1, G2, I1, P_RULES } from './progress';
import { S1, S2, S3 } from './safety';
import { B1, W1, W2, W3, W4 } from './weekly';
import type { RuleId } from './types';

/**
 * All rules: the 17 gym ones in the order of docs/build-spec.md 5.5, then calisthenics (docs/calisthenics/LOGIC.md 11). Pain,
 * plateau, felt, record and deload rules read gym workouts only: calisthenics has its own (decision C7).
 */
export const ALL_RULES: readonly Rule[] = [S1, S2, gymOnly(S3), ...P_RULES, gymOnly(G1), gymOnly(G2), W1, W2, W3, W4, gymOnly(F1), B1, gymOnly(I1), ...CALI_RULES];
export const RULES_BY_ID: ReadonlyMap<RuleId, Rule> = new Map(ALL_RULES.map((r) => [r.id, r]));

/**
 * They are cheap once the history is read, and one day passing can make any of them start or stop holding, so they all run
 * whenever one of them would.
 */
const CALI_ALL = ['C1', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11', 'C12'] as const satisfies readonly RuleId[];

/** Which rules run when (spec 5.1, calisthenics LOGIC 11). */
export const WHEN = {
  /** A pain mark is saved. */
  painSaved: ['S1', 'S2', 'S3', 'C5'],
  /** A workout is finished or edited, for the exercises in it. */
  sessionDone: ['S2', 'S3', 'P1', 'P2', 'P3', 'P4', 'P5', 'F1', 'G1', 'G2', 'I1', ...CALI_ALL],
  /** The app is opened. */
  appOpened: ['S1', 'S2', 'G2', 'P5', ...CALI_ALL],
  /** A new Monday has started since the last weekly run. */
  weekly: ['W1', 'W2', 'W3', 'W4', 'B1', ...CALI_ALL],
  /** Your plan, goal, block or retest choice changed, or you chose to see a locked ladder. */
  planChanged: CALI_ALL,
  /** A calisthenics workout starts. */
  sessionStarted: ['C12'],
} as const satisfies Record<string, readonly RuleId[]>;

// Warm-up, cool-down and the easy first set (docs/calisthenics/LOGIC.md 10.8, SPEC 7.2). Pure; items are ticked, never logged.
import { CALI_RAMP_SHARE, CALI_WARMUP_LEAD_S } from './constants';
import { availableExerciseOf, type LadderCtx } from './ladders';
import type { Prescription } from './prescribe';
import type { Phase } from './schedule';
import type { Exercise, KitState, Ladder, WarmupBlock, WarmupItem } from '@/types';

type Kit = Pick<KitState, 'items'>;
const inKit = (items: readonly WarmupItem[], kit: Kit) => items.filter((i) => !i.ifKit || kit.items.includes(i.ifKit));

/** Does a block's rule ("anyWristLoad:medium", "anyFamily:dip,…", "anyArea:legs") match today's exercises? */
function applies(block: WarmupBlock, exercises: readonly Exercise[]): boolean {
  if (block.always) return true;
  const [rule, value = ''] = (block.when ?? '').split(':');
  const values = value.split(',');
  if (rule === 'anyWristLoad') return exercises.some((e) => e.cali?.wristLoad === 'high' || e.cali?.wristLoad === value);
  if (rule === 'anyFamily') return exercises.some((e) => e.cali && values.includes(e.cali.family));
  if (rule === 'anyArea') return exercises.some((e) => values.includes(e.day));
  return false;
}

/** Today's warm-up: the general block, then what your exercises need, without items for kit you lack. */
export function buildWarmup(blocks: readonly WarmupBlock[], exercises: readonly Exercise[], kit: Kit): WarmupBlock[] {
  return blocks.filter((b) => applies(b, exercises)).map((b) => ({ ...b, items: inKit(b.items, kit) })).filter((b) => b.items.length > 0);
}
export const cooldownItems = (items: readonly WarmupItem[], kit: Kit): WarmupItem[] => inKit(items, kit);

/** "10", "20 s", "10 each side" */
export const warmupAmount = (i: Pick<WarmupItem, 'amount' | 'unit' | 'perSide'>): string => `${i.amount}${i.unit === 's' ? ' s' : ''}${i.perSide ? ' each side' : ''}`;
/** "Wrist circles 10" */
export const warmupItemText = (i: WarmupItem, name: string): string => `${name} ${warmupAmount(i)}`;

/**
 * The guided warm-up (SPEC 7.2) as timer phases: reps wait until you tap, a hold counts in and then down, one side after the other.
 * `round` and `of` count the items.
 */
export function warmupPhases(items: readonly WarmupItem[], nameOf: (exerciseId: string) => string): Phase[] {
  return items.flatMap((i, n): Phase[] => {
    const at = { round: n + 1, of: items.length };
    const work = (label: string, seconds: number | null): Phase => ({ kind: 'work', label, seconds, slotKey: i.exerciseId, ...at });
    const name = nameOf(i.exerciseId);
    if (i.unit === 'reps') return [work(name, null)];
    const lead: Phase = { kind: 'countdown', label: 'Get ready', seconds: CALI_WARMUP_LEAD_S, ...at };
    if (!i.perSide) return [lead, work(name, i.amount)];
    return [lead, work(`${name}, first side`, i.amount), { kind: 'rest', label: 'Change sides', seconds: CALI_WARMUP_LEAD_S, ...at }, work(`${name}, other side`, i.amount)];
  });
}
/** The items whose last part is done when you are at `index`: these get their tick. */
export function itemsPassed(phases: readonly Phase[], index: number): string[] {
  const last = new Map<string, number>();
  phases.forEach((p, i) => p.slotKey && last.set(p.slotKey, i));
  return [...last].filter(([, i]) => i < index).map(([id]) => id);
}

export interface RampSet {
  exerciseId: string;
  amount: number;
  unit: 'reps' | 's';
  perSide: boolean;
}

/**
 * The easy first set (LOGIC 10.8): the step before, or the same step, at half the target. Offered on strength ladders, not core or
 * skills. When the step before is measured differently (a hold before reps), half of the middle of its own range.
 */
export function rampSet(p: Pick<Prescription, 'exerciseId' | 'stepIdx' | 'targets' | 'unit' | 'perSide'>, ladder: Ladder, ctx: Pick<LadderCtx, 'exercises' | 'kit'>): RampSet | null {
  if (ladder.kind !== 'strength' || ladder.area === 'core' || p.stepIdx == null) return null;
  const half = (v: number) => Math.max(1, Math.round(v * CALI_RAMP_SHARE));
  const prev = ladder.steps[p.stepIdx - 1];
  const ex = prev && availableExerciseOf(prev, ctx);
  if (!prev || !ex) return { exerciseId: p.exerciseId, amount: half(p.targets[0] ?? 1), unit: p.unit, perSide: p.perSide };
  const { min, max, unit } = prev.range;
  return { exerciseId: ex.id, amount: half(unit === p.unit ? p.targets[0] ?? 1 : (min + max) / 2), unit, perSide: !!prev.standard.perSide };
}

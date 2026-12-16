// Your edits to a seed ladder (calisthenics spec 6.5, 18.4): your own exercises inserted between steps, and steps you hid.
// Every ladder calculation reads the effective ladder, never the seed ladder directly (brief 8.2).
import type { Ladder, LadderEdits, LadderStep } from '@/types';

/** The ladder with your inserted steps in place and your hidden steps left out. The seed ladder is never changed. */
export function effectiveLadder(ladder: Ladder, edits: LadderEdits | undefined): Ladder {
  const edit = edits?.[ladder.id];
  if (!edit || (edit.insert.length === 0 && edit.hide.length === 0)) return ladder;
  const hidden = new Set(edit.hide);
  const steps: LadderStep[] = [];
  const place = (after: LadderStep) => {
    for (const ins of edit.insert) {
      if (ins.afterStep !== after.exerciseId || hidden.has(ins.exerciseId)) continue;
      const step: LadderStep = { exerciseId: ins.exerciseId, stage: after.stage, range: ins.range, standard: ins.standard };
      steps.push(step);
      place(step); // an insert may itself be followed by another of yours
    }
  };
  // Inserted "before the first step" use the ladder id as afterStep.
  for (const ins of edit.insert) {
    if (ins.afterStep === ladder.id && !hidden.has(ins.exerciseId)) {
      const first = ladder.steps[0];
      const step: LadderStep = { exerciseId: ins.exerciseId, stage: first?.stage ?? 'foundation', range: ins.range, standard: ins.standard };
      steps.push(step);
      place(step);
    }
  }
  for (const step of ladder.steps) {
    if (!hidden.has(step.exerciseId)) steps.push(step);
    place(step);
  }
  return { ...ladder, steps };
}

/** Every seed ladder with your edits applied. */
export function effectiveLadders(ladders: readonly Ladder[], edits: LadderEdits | undefined): Ladder[] {
  return ladders.map((l) => effectiveLadder(l, edits));
}

/** Where an exercise sits on these ladders (as a step before as an alt), or null. */
export function placeOf(exerciseId: string, ladders: readonly Ladder[]): { ladder: Ladder; index: number; alt: boolean } | null {
  for (const ladder of ladders) {
    const index = ladder.steps.findIndex((s) => s.exerciseId === exerciseId);
    if (index >= 0) return { ladder, index, alt: false };
  }
  for (const ladder of ladders) {
    const index = ladder.steps.findIndex((s) => s.alts?.includes(exerciseId));
    if (index >= 0) return { ladder, index, alt: true };
  }
  return null;
}

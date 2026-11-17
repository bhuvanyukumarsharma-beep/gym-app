import type { Exercise } from '@/types';

/** Labels and step sizes for the weight and rep inputs, per exercise type. */

export function loadLabels(ex: Pick<Exercise, 'loadType'>): { label: string; hint?: string } {
  switch (ex.loadType) {
    case 'per_hand': return { label: 'Weight each hand', hint: 'one dumbbell' };
    case 'bodyweight': return { label: 'Added weight', hint: '0 = just your body' };
    case 'assisted': return { label: 'Assistance', hint: 'more = easier' };
    case 'band': return { label: 'Band' };
    default: return { label: 'Weight', hint: 'total on the bar or stack' };
  }
}

export function weightStep(ex: Pick<Exercise, 'incrementKg' | 'loadType'>): number {
  return ex.incrementKg ?? (ex.loadType === 'per_hand' ? 2 : 2.5);
}

/** "Reps", or "Reps per side" for exercises you do one side at a time. */
export function repsLabel(ex: Pick<Exercise, 'measure'> & Partial<Pick<Exercise, 'unilateral'>>): string {
  const base = ex.measure === 'time_s' ? 'Seconds' : ex.measure === 'distance_m' ? 'Metres' : 'Reps';
  return ex.unilateral ? `${base} per side` : base;
}

export function repsStep(ex: Pick<Exercise, 'measure'>): number {
  return ex.measure === 'reps' ? 1 : 5;
}

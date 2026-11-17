import type { CalcSet } from '@/domain/calc';
import type { Exercise } from '@/types';

/** A full exercise row with sensible defaults (a barbell lift measured in kg x reps). Override what the test cares about. */
export const exercise = (o: Partial<Exercise> = {}): Exercise => ({
  id: 'bench', name: 'Bench', day: 'push', category: 'compound', pattern: 'press', equipment: 'barbell', apparatus: ['barbell'],
  primary: ['chest_lower'], secondary: [], repMin: 6, repMax: 10, incrementKg: 2.5, loadType: 'total', bwFactor: null,
  measure: 'reps', unilateral: false, jointStress: [], iconKey: 'x', cue: '', source: 'seed', hidden: false, ...o,
});

/** A logged set for the calculations. */
export const set = (weightKg: number | null, reps: number | null, type: CalcSet['type'] = 'working', o: Partial<CalcSet> = {}): CalcSet => ({
  weightKg, reps, type, ...o,
});

export const entry = (id: string, date: string, exerciseId = 'bench') => ({ id, exerciseId, date });

import type { Exercise, IsoDate, MuscleId } from '@/types';

export interface MuscleExercise {
  exercise: Exercise;
  role: 'primary' | 'secondary';
  /** Date you last did it, or undefined if never logged. */
  lastDone?: IsoDate;
}

/** The muscle page list: primary first, then secondary; within each, logged (newest first) then the rest by name. */
export function exercisesForMuscle(muscle: MuscleId, exercises: readonly Exercise[], lastDone: ReadonlyMap<string, IsoDate>): MuscleExercise[] {
  const rows: MuscleExercise[] = [];
  for (const e of exercises) {
    if (e.hidden) continue;
    const role = e.primary.includes(muscle) ? 'primary' : e.secondary.includes(muscle) ? 'secondary' : null;
    if (!role) continue;
    const d = lastDone.get(e.id);
    rows.push(d ? { exercise: e, role, lastDone: d } : { exercise: e, role });
  }
  return rows.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'primary' ? -1 : 1;
    if (a.lastDone && b.lastDone) return a.lastDone < b.lastDone ? 1 : a.lastDone > b.lastDone ? -1 : a.exercise.name.localeCompare(b.exercise.name);
    if (a.lastDone) return -1;
    if (b.lastDone) return 1;
    return a.exercise.name.localeCompare(b.exercise.name);
  });
}

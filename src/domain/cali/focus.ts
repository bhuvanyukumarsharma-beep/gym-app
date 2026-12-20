// Which colour scope a workout uses (calisthenics spec 19). `data-day="cali"` alone is never used: a calisthenics
// workout takes its colour from its focus. The 'full' and 'skill' tokens are added to index.css with the first screen (C1).
import type { CaliFocus, SessionDay } from '@/types';

export type DayScope = 'push' | 'pull' | 'legs' | 'core' | 'other' | 'full' | 'skill';

export const CALI_FOCUS_SCOPE: Readonly<Record<CaliFocus, DayScope>> = {
  full: 'full',
  upper: 'full',
  lower: 'full',
  conditioning: 'full',
  custom: 'full',
  push: 'push',
  pull: 'pull',
  legs: 'legs',
  core: 'core',
  skill: 'skill',
  test: 'skill',
  gtg: 'skill',
};

/** The `data-day` value for a workout. Gym days map to themselves; a calisthenics workout with no focus is 'full'. */
export function dayScope(day: SessionDay, caliFocus?: CaliFocus): DayScope {
  if (day !== 'cali') return day;
  return caliFocus ? CALI_FOCUS_SCOPE[caliFocus] : 'full';
}

/** Short names for a calisthenics focus: disc labels, headers, History. */
export const CALI_FOCUS_LABEL: Readonly<Record<CaliFocus, string>> = {
  full: 'Full',
  upper: 'Upper',
  lower: 'Lower',
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
  skill: 'Skills',
  conditioning: 'Conditioning',
  test: 'Test',
  gtg: 'GTG',
  custom: 'Custom',
};

/** The same on a tile or in a list with no "Calisthenics" beside it: "Full body", "Upper body". */
export const focusName = (f: CaliFocus): string => (f === 'full' || f === 'upper' || f === 'lower' ? `${CALI_FOCUS_LABEL[f]} body` : f === 'test' ? 'Level test' : CALI_FOCUS_LABEL[f]);

/** "Calisthenics · Pull" style title for a workout, or the gym day's label. */
export function workoutLabel(day: SessionDay, caliFocus: CaliFocus | undefined, dayLabel: (d: SessionDay) => string): string {
  if (day !== 'cali') return dayLabel(day);
  return caliFocus ? `${CALI_FOCUS_LABEL[caliFocus]} · Calisthenics` : 'Calisthenics';
}

/** Four letters at most, for the small 44 px discs (resume card, last session, History). */
export const CALI_FOCUS_SHORT: Readonly<Record<CaliFocus, string>> = {
  full: 'Full',
  upper: 'Up',
  lower: 'Low',
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
  skill: 'Skill',
  conditioning: 'Cond',
  test: 'Test',
  gtg: 'GTG',
  custom: 'Own',
};

/**
 * Where a workout opens: a level test goes to its own flow (open) or its results (finished, calisthenics spec 13.4); any other
 * workout to the workout screen (open) or its summary.
 */
export function workoutPath(s: { id: string; status: 'active' | 'finished'; caliFocus?: CaliFocus }): string {
  if (s.caliFocus === 'test') return s.status === 'active' ? `/cali/test/run/${s.id}` : `/cali/test/${s.id}`;
  return s.status === 'active' ? `/session/${s.id}` : `/session/${s.id}/summary`;
}

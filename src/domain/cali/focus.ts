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

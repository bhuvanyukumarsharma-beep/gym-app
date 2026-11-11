// Every threshold and label lives here. Domain code imports from this file; nothing else hard-codes numbers.
import type { Day, Equipment, SessionDay, ExerciseDay } from '@/types';

/** Epley estimate is only trusted up to this many reps (reps + reps-in-reserve). Source: docs/logic.md section 3. */
export const E1RM_MAX_REPS = 10;
/** How many alternatives the "Machine taken? Swap" sheet shows. */
export const SWAP_RESULTS = 3;
/** "Your usual" list looks at this many past sessions of the same day type. */
export const USUAL_LOOKBACK_SESSIONS = 4;
/** "Your usual" stays hidden until you have this many finished sessions of the day type. */
export const USUAL_MIN_SESSIONS = 2;
/** An exercise needs to be in at least this many of the lookback sessions to count as usual. */
export const USUAL_MIN_APPEARANCES = 2;
/** An open workout whose last set is older than this is offered to be finished (spec 2.8). */
export const STALE_SESSION_HOURS = 6;
/** The picker sorts each muscle group by how many sessions in this many days included the exercise. */
export const PICKER_RECENT_DAYS = 56;
/** Muscle groups with more rows than this start collapsed (the first group and the most-used one stay open). */
export const PICKER_COLLAPSE_OVER = 8;

export const DAYS: Day[] = ['push', 'pull', 'legs'];

export const DAY_LABEL: Record<SessionDay | ExerciseDay, string> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
  other: 'Other',
};

export const DAY_BLURB: Record<Day, string> = {
  push: 'Chest, shoulders, triceps',
  pull: 'Back, biceps, rear delts',
  legs: 'Quads, hamstrings, glutes, calves',
};

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  ez_bar: 'EZ-bar',
  trap_bar: 'Trap bar',
  cable: 'Cable',
  machine: 'Machine',
  plate_machine: 'Plate-loaded',
  smith: 'Smith machine',
  bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell',
  band: 'Band',
  landmine: 'Landmine',
  plate: 'Plate',
};

export const GROUP_LABEL: Record<string, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  arms: 'Arms',
  back: 'Back',
  core: 'Core',
  legs: 'Legs',
};

/** Where the "How to do it" button sends you. Nothing is stored by the app. */
export const HOWTO_SEARCH_URL = 'https://www.youtube.com/results?search_query=';

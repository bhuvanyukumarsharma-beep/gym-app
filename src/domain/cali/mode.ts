// Training mode and which Home shows (calisthenics spec 2.1, 3.4, 4.6). Pure: the repo reads and writes the stored values.
import type { Exercise, Settings, TrainingMode } from '@/types';

/** kv `cali.whatsNew`: the one-time "New: calisthenics" card on the gym Home. */
export type WhatsNewState = 'pending' | 'dismissed';

export interface StartupInput {
  trainingMode: TrainingMode | undefined;
  /** At least one workout or weigh-in is stored. */
  hasData: boolean;
  /** kv `cali.freshInstall`: this phone started with no data, so it gets the set-up card, never the What's new card. */
  freshInstall: boolean;
}
export interface StartupResult {
  /** A training mode to store now, if any. */
  setMode?: TrainingMode;
  /** Queue the What's new card. */
  queueWhatsNew: boolean;
  /** Remember that this install started empty. */
  markFresh: boolean;
}

/**
 * On every app start. A mode once chosen is never changed here. An owner updating to calisthenics (data, no mode) gets
 * 'gym' and the What's new card. A fresh install keeps no mode, so Home opens /welcome, and offers "Set up calisthenics" once you skip it;
 * if it later has data and still no mode, it quietly becomes 'gym' without the What's new card.
 */
export function startupMode({ trainingMode, hasData, freshInstall }: StartupInput): StartupResult {
  if (trainingMode) return { queueWhatsNew: false, markFresh: false };
  if (!hasData) return { queueWhatsNew: false, markFresh: !freshInstall };
  return { setMode: 'gym', queueWhatsNew: !freshInstall, markFresh: false };
}

/** Which Home to draw. */
export function homeKind(s: Pick<Settings, 'trainingMode' | 'homeMode'>): 'gym' | 'cali' {
  if (s.trainingMode === 'cali') return 'cali';
  if (s.trainingMode === 'both') return s.homeMode === 'cali' ? 'cali' : 'gym';
  return 'gym';
}

/** The Gym · Calisthenics switch at the top of Home shows only in Both. */
export const showModeSwitch = (s: Pick<Settings, 'trainingMode'>): boolean => s.trainingMode === 'both';

/** Progress has a Tests tab once you have trained calisthenics (spec 16.1). Never in Gym mode: the gym side stays as it was. */
export const showTestsTab = (s: Pick<Settings, 'trainingMode'>, hasTrained: boolean): boolean => hasTrained && (s.trainingMode === 'cali' || s.trainingMode === 'both');

/** The settings to save when you change the training mode in Settings. Choosing Calisthenics or Both shows its Home next. */
export function trainingModePatch(next: TrainingMode): Pick<Settings, 'trainingMode' | 'homeMode'> {
  return { trainingMode: next, homeMode: next === 'gym' ? 'gym' : 'cali' };
}

export interface GymHomeExtras {
  whatsNew: boolean;
  setUp: boolean;
  tryLink: boolean;
}

/** The calisthenics additions on the gym Home: at most one card, and the small "Try calisthenics" link (spec 4.6). */
export function gymHomeExtras(s: Pick<Settings, 'trainingMode'>, whatsNew: WhatsNewState | undefined, tryDismissed: boolean): GymHomeExtras {
  const setUp = s.trainingMode === undefined;
  const card = !setUp && s.trainingMode === 'gym' && whatsNew === 'pending';
  return { whatsNew: card, setUp, tryLink: s.trainingMode === 'gym' && !tryDismissed && !card };
}

/**
 * Whether an exercise's "How it moves" uses the calisthenics drawings (C8: skill poses and the exercises' own drawings). A
 * calisthenics-only exercise always does; an exercise both sides share (push-ups, pike push-ups) only when calisthenics is on, so the
 * gym side keeps its drawings in Gym mode; a gym-only exercise never does.
 */
export function usesCaliDrawings(e: Pick<Exercise, 'discipline'>, s: Pick<Settings, 'trainingMode'>): boolean {
  if (e.discipline === 'cali') return true;
  return e.discipline === 'both' && (s.trainingMode === 'cali' || s.trainingMode === 'both');
}

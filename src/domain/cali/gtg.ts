// Greasing the groove (docs/calisthenics/LOGIC.md 10.9, SPEC 15): easy sets through the day. Pure.
import { CALI_GTG_FRACTION, CALI_GTG_MIN_GAP_MIN } from './constants';
import { exercisePhrase } from './format';
import { bestClean } from './formats';
import type { CaliHistory } from './history';
import { placeOf } from './ladderEdits';
import { isAvailable } from './kit';
import type { Exercise, GtgSetup, IsoDate, KitState, Ladder, Session, SetRow } from '@/types';

/** LOGIC 10.9: half your best clean set, at least 1. */
export const gtgSetSize = (best: number): number => Math.max(1, Math.round(best * CALI_GTG_FRACTION));

/** The set size to suggest: from your best recent set, or from the bottom of the exercise's range when you have none. */
export function gtgSuggestedSize(ex: Exercise, history: CaliHistory, today: IsoDate, ladders: readonly Ladder[]): number {
  const place = placeOf(ex.id, ladders);
  return gtgSetSize(bestClean(ex, history, today) ?? place?.ladder.steps[place.index].range.min ?? ex.repMin);
}

/** Exercises made for GTG that you can do with your kit: your goal's first, then by name. */
export function gtgExercises(all: readonly Exercise[], kit: KitState, goalExercise: string | undefined): Exercise[] {
  return all
    .filter((e) => e.cali?.gtgOk && !e.hidden && isAvailable(e, kit) && !(e.loadType === 'band' && kit.bands.length === 0))
    .sort((a, b) => Number(b.id === goalExercise) - Number(a.id === goalExercise) || a.name.localeCompare(b.name));
}

/** Today's GTG session, or null before the first set of the day. */
export const gtgToday = <S extends Pick<Session, 'caliFocus' | 'startedAt'>>(sessions: readonly S[], today: IsoDate): S | null =>
  sessions.find((s) => s.caliFocus === 'gtg' && s.startedAt.slice(0, 10) === today) ?? null;

/** Gentle lines under the card (SPEC 15.3); they never block. `sets` are today's. */
export function gtgWarnings(sets: readonly Pick<SetRow, 'completedAt' | 'formBroke' | 'side'>[]): string[] {
  const at = sets.filter((s) => s.side !== 'r').map((s) => Date.parse(s.completedAt)).sort((a, b) => a - b);
  const out: string[] = [];
  if (at.length > 1 && at[at.length - 1] - at[at.length - 2] < CALI_GTG_MIN_GAP_MIN * 60_000) out.push('Your last two sets were under an hour apart. Leave more time, so each one stays easy.');
  if (sets.some((s) => s.formBroke)) out.push('GTG sets should feel easy. Make them smaller.');
  return out;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "GTG · Pull-ups: 2 of 5 sets today (3 each)" */
export function gtgCardText(g: NonNullable<GtgSetup>, ex: Pick<Exercise, 'name' | 'measure'>, done: number): string {
  return `GTG · ${capital(exercisePhrase(ex))}: ${done} of ${g.dailySets} sets today (${g.setSize}${ex.measure === 'time_s' ? ' s' : ''} each)`;
}
/** "GTG: 6 sets of pull-ups" */
export const gtgHistoryText = (rows: readonly { exercise: Pick<Exercise, 'name' | 'measure'>; sets: number }[]): string =>
  `GTG: ${rows.map((r) => `${r.sets} ${r.sets === 1 ? 'set' : 'sets'} of ${exercisePhrase(r.exercise)}`).join(', ')}`;

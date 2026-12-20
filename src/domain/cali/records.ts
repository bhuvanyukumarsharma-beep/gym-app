// Calisthenics records (docs/calisthenics/LOGIC.md 8). Kept on the stored statistics (EntryStat.cali) so the summary badges,
// the PR wall (C6) and recaps read the same flags. The gym prFlags are left exactly as they were (brief rule 1).
import { formatKg } from '../format';
import { exercisePhrase } from './format';
import type { CaliRecordFlag, CaliStat, EntryStat, Exercise, Ladder, SetRow } from '@/types';

type CaliSet = Pick<SetRow, 'type' | 'reps' | 'seconds' | 'weightKg' | 'band' | 'formBroke' | 'gtg'>;

const clean = (s: CaliSet) => (s.type === 'working' || s.type === 'failure') && !s.formBroke && !s.gtg;
/** "0|" for no added weight and no band; "10|" for +10 kg; "0|red" for the red band. */
export const repKey = (s: Pick<SetRow, 'weightKg' | 'band'>): string => `${s.weightKg && s.weightKg > 0 ? Math.round(s.weightKg * 100) / 100 : 0}|${s.band ?? ''}`;

/**
 * The calisthenics numbers of one entry and its record flags against everything earlier of the same exercise.
 * `minReps`: the bottom of the step's range, for the added-load best. The first entry ever gets no flags (as on the gym side).
 * `newStep` is set separately, from ladder graduation (repo.recomputeStats), and kept here.
 */
export function caliStat(sets: readonly CaliSet[], ex: Pick<Exercise, 'measure'>, minReps: number, earlier: readonly (CaliStat | undefined)[]): CaliStat {
  const work = sets.filter(clean);
  const repsBest: Record<string, number> = {};
  let holdBestS: number | null = null;
  let addedTop: CaliStat['addedTop'] = null;
  for (const s of work) {
    if (ex.measure === 'time_s') {
      holdBestS = Math.max(holdBestS ?? 0, s.seconds ?? 0);
      continue;
    }
    if (s.reps == null) continue; // a Tabata interval with no reps counted
    const reps = s.reps;
    const key = repKey(s);
    repsBest[key] = Math.max(repsBest[key] ?? 0, reps);
    const kg = s.weightKg ?? 0;
    if (kg > 0 && reps >= minReps && (!addedTop || kg > addedTop.kg || (kg === addedTop.kg && reps > addedTop.reps))) addedTop = { kg, reps };
  }
  const prior = earlier.filter((e): e is CaliStat => !!e);
  const flags: CaliRecordFlag[] = [];
  let repsRecord: number | undefined;
  if (earlier.length > 0) {
    for (const [k, v] of Object.entries(repsBest)) {
      const before = prior.map((p) => p.repsBest[k]).filter((x): x is number => x != null);
      if (before.length > 0 && v > Math.max(...before) && v > (repsRecord ?? 0)) repsRecord = v;
    }
    if (repsRecord != null) flags.push('reps');
    const holds = prior.map((p) => p.holdBestS).filter((x): x is number => x != null);
    if (holdBestS != null && holds.length > 0 && holdBestS > Math.max(...holds)) flags.push('hold');
    const loads = prior.map((p) => p.addedTop?.kg).filter((x): x is number => x != null);
    if (addedTop && loads.length > 0 && addedTop.kg > Math.max(...loads)) flags.push('added');
  }
  return { repsBest, holdBestS, addedTop, flags, ...(repsRecord != null ? { repsRecord } : {}) };
}

/** The badges for one entry (LOGIC 8): "New step: pull-ups", "Most reps: 14", "Longest hold: 32 s", "Heaviest: +10 kg × 5". */
export function caliBadges(stat: CaliStat | undefined, newStepName: string | null): string[] {
  if (!stat) return [];
  const out: string[] = [];
  if (stat.newStep && newStepName) out.push(`New step: ${newStepName}`);
  if (stat.flags.includes('reps')) out.push(`Most reps: ${stat.repsRecord ?? Math.max(...Object.values(stat.repsBest))}`);
  if (stat.flags.includes('hold') && stat.holdBestS != null) out.push(`Longest hold: ${stat.holdBestS} s`);
  if (stat.flags.includes('added') && stat.addedTop) out.push(`Heaviest: +${formatKg(stat.addedTop.kg)} kg × ${stat.addedTop.reps}`);
  return out;
}

/** One feed line for an entry's best record: added weight first, then reps, then a hold. Null when it set none (a new step has its own line). */
export function caliRecordLine(stat: CaliStat, name: string): string | null {
  if (stat.flags.includes('added') && stat.addedTop) return `Heaviest ${name}: +${formatKg(stat.addedTop.kg)} kg × ${stat.addedTop.reps}`;
  if (stat.flags.includes('reps')) return `Most reps on ${name}: ${stat.repsRecord ?? Math.max(...Object.values(stat.repsBest))}`;
  return stat.flags.includes('hold') && stat.holdBestS != null ? `Longest hold on ${name}: ${stat.holdBestS} s` : null;
}

/**
 * Did this entry set a record? A calisthenics workout counts the calisthenics records (and a finished step), a gym workout the
 * gym ones: the rule of the summary's badges, so History, Home, the record wall, the report and the recap agree with it (CA-26).
 */
export const isRecord = (stat: Pick<EntryStat, 'prFlags' | 'cali'>, inCali: boolean): boolean =>
  inCali && stat.cali ? stat.cali.flags.length > 0 || stat.cali.newStep != null : stat.prFlags.length > 0;

/** The step a "New step" record unlocks, as a phrase ("pull-ups"), or the step itself when it was the top one. */
export function newStepName(rec: CaliStat['newStep'], ladders: readonly Ladder[] | undefined, byId: ReadonlyMap<string, Pick<Exercise, 'name' | 'measure'>>): string | null {
  if (!rec || !ladders) return null;
  const ladder = ladders.find((l) => l.id === rec.ladderId);
  const idx = ladder ? ladder.steps.findIndex((s) => s.exerciseId === rec.stepExerciseId) : -1;
  if (!ladder || idx < 0) return null;
  const next = ladder.steps[idx + 1];
  const ex = byId.get(next ? next.exerciseId : rec.stepExerciseId);
  if (!ex) return null;
  return next ? exercisePhrase(ex) : `${exercisePhrase(ex)} (top step done)`;
}

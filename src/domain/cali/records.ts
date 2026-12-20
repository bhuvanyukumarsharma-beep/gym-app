// Calisthenics records (docs/calisthenics/LOGIC.md 8). Kept on the stored statistics (EntryStat.cali) so the summary badges,
// the PR wall (C6) and recaps read the same flags. The gym prFlags are left exactly as they were (brief rule 1).
import { formatKg } from '../format';
import type { CaliRecordFlag, CaliStat, Exercise, SetRow } from '@/types';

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

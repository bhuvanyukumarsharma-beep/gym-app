// Calisthenics numbers for the summary (spec 10) and the History filter (spec 11).
import type { Exercise, SessionDay, SetRow } from '@/types';

type SetLike = Pick<SetRow, 'type' | 'seconds' | 'reps' | 'weightKg' | 'side'>;

export interface CaliTotals {
  /** Seconds held over all working sets of hold exercises. */
  holdSeconds: number;
  /** Added kg × reps over sets that carried added weight; null when none did (bodyweight volume is not shown). */
  addedVolumeKg: number | null;
}

export function caliTotals(entries: readonly { exerciseId: string; sets: readonly SetLike[] }[], byId: ReadonlyMap<string, Pick<Exercise, 'measure'>>): CaliTotals {
  let holdSeconds = 0;
  let added = 0;
  let anyAdded = false;
  for (const e of entries) {
    const ex = byId.get(e.exerciseId);
    for (const s of e.sets) {
      if (s.type === 'warmup') continue;
      if (ex?.measure === 'time_s') holdSeconds += s.seconds ?? 0;
      if (s.weightKg && s.weightKg > 0) {
        anyAdded = true;
        added += s.weightKg * (ex?.measure === 'reps' ? s.reps ?? 0 : 1);
      }
    }
  }
  return { holdSeconds, addedVolumeKg: anyAdded ? Math.round(added * 10) / 10 : null };
}

export type HistoryKind = 'all' | 'gym' | 'cali';

/** The All · Gym · Calisthenics chips show only when you have both kinds of workout. */
export function showHistoryChips(days: readonly SessionDay[]): boolean {
  return days.some((d) => d === 'cali') && days.some((d) => d !== 'cali');
}

export function matchesHistoryKind(day: SessionDay, kind: HistoryKind): boolean {
  return kind === 'all' || (kind === 'cali') === (day === 'cali');
}

/** One ladder trained in a workout, before and after it (spec 10 "Ladder progress"). */
export interface LadderProgressLine {
  ladderId: string;
  text: string;
  /** True when the workout completed a step's standard. */
  newStep: boolean;
}

type Pos = { workingIdx: number; progress: number; started: boolean; graduated: readonly (string | null)[] };

/**
 * "Pull-up ladder: 40% → 60%", "Push-up ladder: step 3 → step 4", or "Push-up ladder: 100%, step done" for each ladder trained.
 * `before` and `after` are ladder statuses without and with the workout.
 */
export function ladderProgressLines(
  ladders: readonly { id: string; name: string }[],
  trained: ReadonlySet<string>,
  before: ReadonlyMap<string, Pos>,
  after: ReadonlyMap<string, Pos>,
): LadderProgressLine[] {
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  const out: LadderProgressLine[] = [];
  for (const l of ladders) {
    if (!trained.has(l.id)) continue;
    const b = before.get(l.id);
    const a = after.get(l.id);
    if (!a) continue;
    const newStep = a.graduated.some((g, i) => g != null && b?.graduated[i] == null);
    let text: string;
    if (!b || !b.started) text = `${l.name}: started at step ${a.workingIdx + 1}, ${pct(a.progress)}`;
    else if (b.workingIdx !== a.workingIdx) text = `${l.name}: step ${b.workingIdx + 1} → step ${a.workingIdx + 1}`;
    else if (newStep && pct(b.progress) === pct(a.progress)) text = `${l.name}: step ${a.workingIdx + 1} done`;
    else text = `${l.name}: ${pct(b.progress)} → ${pct(a.progress)}${newStep ? ', step done' : ''}`;
    out.push({ ladderId: l.id, text, newStep });
  }
  return out;
}

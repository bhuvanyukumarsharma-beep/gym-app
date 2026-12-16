// Calisthenics text (spec 6.2, 20.1): reps and holds as you did them.
import { formatKg, relativeDay } from '../format';
import type { Exercise, IsoDate, SetRow } from '@/types';

type SetLike = Pick<SetRow, 'type' | 'reps' | 'seconds' | 'weightKg' | 'side'>;

/** Working sets as "8, 8, 7", holds as "20 s, 18 s", added weight once in front ("+10 kg × 5, 5"), per side "L 8, R 7". */
export function caliSetsText(sets: readonly SetLike[], ex: Pick<Exercise, 'measure'>): string {
  const work = sets.filter((s) => s.type !== 'warmup');
  const out: string[] = [];
  let prevLoad: string | null = null;
  for (const s of work) {
    const amount = ex.measure === 'time_s' ? `${s.seconds ?? 0} s` : String(s.reps ?? 0);
    const side = s.side ? `${s.side.toUpperCase()} ` : '';
    const load = s.weightKg && s.weightKg > 0 ? `+${formatKg(s.weightKg)} kg` : '';
    out.push(load && load !== prevLoad ? `${load} × ${side}${amount}` : `${side}${amount}`);
    prevLoad = load || null;
  }
  return out.join(', ');
}

/** The picker's last-time line: "Last: 8, 8, 7 · 3 days ago", or "Not done yet". */
export function caliLastLine(sets: readonly SetLike[] | null, ex: Pick<Exercise, 'measure'>, date: IsoDate | null, today: IsoDate): string {
  if (!sets || !date) return 'Not done yet';
  const text = caliSetsText(sets, ex);
  return text ? `Last: ${text} · ${relativeDay(date, today)}` : 'Not done yet';
}

/** "45 s", "1 min 15 s", "2 min" (logic 6.2). */
export function formatHold(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}

/** One set as the logger and summary show it: "8", "20 s", "1 min 15 s", "+10 kg × 8". The side and band go alongside. */
export function caliSetText(s: Pick<SetRow, 'reps' | 'seconds' | 'weightKg'>, ex: Pick<Exercise, 'measure'>): string {
  const amount = ex.measure === 'time_s' ? formatHold(s.seconds ?? 0) : String(s.reps ?? 0);
  return s.weightKg && s.weightKg > 0 ? `+${formatKg(s.weightKg)} kg × ${amount}` : amount;
}

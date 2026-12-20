// Calisthenics text (spec 6.2, 20.1): reps and holds as you did them.
import { formatKg, relativeDay } from '../format';
import type { Exercise, IsoDate, SetRow } from '@/types';

type SetLike = Pick<SetRow, 'type' | 'reps' | 'seconds' | 'weightKg' | 'side'>;

/** Holds, and a Tabata interval where you didn't count the reps. */
const inSeconds = (s: Pick<SetRow, 'reps' | 'seconds'>, ex: Pick<Exercise, 'measure'>): boolean => ex.measure === 'time_s' || (s.reps == null && s.seconds != null);

/** Working sets as "8, 8, 7", holds as "20 s, 18 s", added weight once in front ("+10 kg × 5, 5"), per side "L 8, R 7". */
export function caliSetsText(sets: readonly SetLike[], ex: Pick<Exercise, 'measure'>): string {
  const work = sets.filter((s) => s.type !== 'warmup');
  const out: string[] = [];
  let prevLoad: string | null = null;
  for (const s of work) {
    const amount = inSeconds(s, ex) ? `${s.seconds ?? 0} s` : String(s.reps ?? 0);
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

/**
 * An exercise's name inside a sentence (spec 20.2: "Switch to archer push-ups for today?"): lower case, single letters kept
 * ("tuck L-sit"), and plural for reps exercises ("pull-ups", "split squats"). Holds stay singular ("dead hang").
 */
export function exercisePhrase(ex: Pick<Exercise, 'name' | 'measure'>): string {
  const lower = ex.name
    .split(/([\s\-()/]+)/)
    .map((part) => (/^[A-Z]$/.test(part) || PROPER.has(part) ? part : part.toLowerCase()))
    .join('');
  if (ex.measure !== 'reps') return lower;
  // "incline push-up (hands elevated)": the plural goes on the word before a trailing bracket.
  const tail = lower.match(/^(.*?)(\s*\([^)]*\))$/);
  const [head, after] = tail ? [tail[1], tail[2]] : [lower, ''];
  // Names that read as a phrase ("toes-to-bar", "skin the cat") stay as they are.
  if (/-to-|\sthe\s/.test(head)) return lower;
  const m = head.match(/^(.*?)([a-z]+)$/);
  if (!m || /s$/.test(m[2])) return lower;
  return `${m[1]}${m[2]}${/(ch|sh|x)$/.test(m[2]) ? 'es' : 's'}${after}`;
}
/** Words named after places or people keep their capital ("Bulgarian split squats", "Nordic curls"). */
const PROPER = new Set(['Bulgarian', 'Romanian', 'Copenhagen', 'Nordic', 'German']);

/** "45 s", "1 min 15 s", "2 min" (logic 6.2). */
export function formatHold(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}

/** One set as the logger and summary show it: "8", "20 s", "1 min 15 s", "+10 kg × 8". The side and band go alongside. */
export function caliSetText(s: Pick<SetRow, 'reps' | 'seconds' | 'weightKg'>, ex: Pick<Exercise, 'measure'>): string {
  const amount = inSeconds(s, ex) ? formatHold(s.seconds ?? 0) : String(s.reps ?? 0);
  return s.weightKg && s.weightKg > 0 ? `+${formatKg(s.weightKg)} kg × ${amount}` : amount;
}

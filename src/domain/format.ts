import { DAY_LABEL } from './constants';
import type { EntryStat, Exercise, IsoDate, IsoDateTime, SessionDay, SetRow } from '@/types';

/** 62.5 -> "62.5", 60 -> "60", 0.1+0.2 -> "0.3". Kg is always a plain number in storage. */
export function formatKg(n: number): string {
  const r = Math.round(n * 100) / 100;
  return String(r);
}

/** Adds or subtracts one step and avoids float drift (60 + 2.5 + 2.5 = 65, not 64.99999). Never below 0. */
export function stepValue(current: number, direction: 1 | -1, step: number): number {
  const next = Math.round((current + direction * step) * 100) / 100;
  return Math.max(0, next);
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** The "New best" badge on the summary, or null when the exercise set no record. The first record type in this order is named. */
export function prBadge(stat: Pick<EntryStat, 'prFlags' | 'bestE1rm'>): string | null {
  const flags = stat.prFlags;
  if (flags.length === 0) return null;
  if (flags.includes('e1rm') && stat.bestE1rm != null) return `New best · est. 1RM ${formatKg(Math.round(stat.bestE1rm * 10) / 10)} kg`;
  if (flags.includes('weight')) return 'New best · heaviest set';
  if (flags.includes('reps')) return 'New best · most reps';
  return 'New best · most volume';
}

/** The trend line on the Progress list: "Improving · +1.9% a week", "Flat", or a note when there is not enough history. */
export function trendText(t: { pctPerWeek: number; label: 'improving' | 'flat' | 'dropping' } | null): string {
  if (!t) return 'Trend after 3 workouts';
  const rounded = Math.round(Math.abs(t.pctPerWeek) * 10) / 10;
  const pct = `${rounded === 0 ? '' : t.pctPerWeek > 0 ? '+' : '−'}${rounded.toFixed(1)}% a week`;
  if (t.label === 'flat') return `Flat · ${pct}`;
  return `${t.label === 'improving' ? 'Improving' : 'Dropping'} · ${pct}`;
}

/** How long a workout took, for lists: "52 min", "1 h 05 min". */
export function formatMinutes(ms: number): string {
  const total = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(total / 60);
  return h > 0 ? `${h} h ${String(total % 60).padStart(2, '0')} min` : `${total} min`;
}

/** "1 exercise", "2 exercises". Pass the plural when it is not just an added s. */
export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** The line on Home's "Workout in progress" card: "Pull · 1 exercise · 1 set · 8h 00m". `label` names a calisthenics workout ("Pull · Calisthenics"). */
export function resumeCardLine(day: SessionDay, exercises: number, sets: number, elapsedMs: number, label: string = DAY_LABEL[day]): string {
  return `${label} · ${pluralize(exercises, 'exercise')} · ${pluralize(sets, 'set')} · ${formatDuration(elapsedMs)}`;
}

export function formatVolume(kg: number): string {
  if (kg >= 10000) return `${(kg / 1000).toFixed(1)} t`;
  return `${Math.round(kg).toLocaleString('en-IN')} kg`;
}

/** "60 x 8", "BW x 12", "+10 x 8" for added weight, "30 s", "40 m". */
export function formatSet(s: Pick<SetRow, 'weightKg' | 'reps' | 'seconds' | 'metres'>, ex?: Pick<Exercise, 'loadType' | 'measure'>): string {
  const w = s.weightKg;
  const load =
    w == null || w === 0
      ? ex?.loadType === 'bodyweight' ? 'BW' : ex?.loadType === 'band' ? 'Band' : '0'
      : ex?.loadType === 'bodyweight' ? `+${formatKg(w)}` : ex?.loadType === 'assisted' ? `-${formatKg(w)}` : formatKg(w);
  if (ex?.measure === 'time_s') return `${load} x ${s.seconds ?? 0} s`;
  if (ex?.measure === 'distance_m') return `${load} x ${s.metres ?? 0} m`;
  return `${load} x ${s.reps ?? 0}`;
}

export function formatDateLong(date: IsoDate): string {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDateShort(date: IsoDate): string {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** "Tue 4 Nov". */
export function formatDateWeekday(date: IsoDate): string {
  const d = new Date(`${date}T12:00:00`);
  const wd = d.toLocaleDateString('en-IN', { weekday: 'short' }).replace(/\.$/, '');
  return `${wd} ${d.getDate()} ${d.toLocaleDateString('en-IN', { month: 'short' })}`;
}

/** "yesterday's", "today's" or "Tuesday's", for the finish-an-old-workout question. */
export function staleDayWord(date: IsoDate, today: IsoDate): string {
  const n = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000);
  if (n <= 0) return "today's";
  if (n === 1) return "yesterday's";
  return `${new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })}'s`;
}

type SetLike = Pick<SetRow, 'weightKg' | 'reps' | 'seconds' | 'metres'>;
type ExLike = Pick<Exercise, 'loadType' | 'measure'>;

const loadText = (s: SetLike, ex: ExLike): string => {
  const w = s.weightKg;
  if (w == null || w === 0) return ex.loadType === 'bodyweight' ? 'BW' : ex.loadType === 'band' ? 'Band' : '0 kg';
  const n = formatKg(w);
  return ex.loadType === 'bodyweight' ? `+${n} kg` : ex.loadType === 'assisted' ? `-${n} kg` : `${n} kg`;
};

/** "Last: 60 kg × 10 · 5 days ago", or "Not done yet". The set is your heaviest working set from that day. */
export function lastLine(set: SetLike | null, ex: ExLike, date: IsoDate | null, today: IsoDate): string {
  if (!set || !date) return 'Not done yet';
  const when = relativeDay(date, today);
  if (ex.measure === 'time_s') return `Last: ${set.seconds ?? 0} s · ${when}`;
  if (ex.measure === 'distance_m') return `Last: ${set.metres ?? 0} m · ${when}`;
  return `Last: ${loadText(set, ex)} × ${set.reps ?? 0} · ${when}`;
}

/** "60 × 10, 10, 9": repeated weights are written once, then only the reps. */
export function formatSetsCompact(sets: readonly SetLike[], ex: ExLike): string {
  const out: string[] = [];
  let prev: string | null = null;
  for (const s of sets) {
    const amount = ex.measure === 'time_s' ? `${s.seconds ?? 0} s` : ex.measure === 'distance_m' ? `${s.metres ?? 0} m` : String(s.reps ?? 0);
    if (ex.measure !== 'reps') {
      out.push(amount);
      continue;
    }
    const load = s.weightKg == null || s.weightKg === 0 ? (ex.loadType === 'bodyweight' ? 'BW' : '0') : formatKg(s.weightKg);
    out.push(load === prev ? amount : `${load} × ${amount}`);
    prev = load;
  }
  return out.join(', ');
}

export function monthLabel(date: IsoDate): string {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function timeOf(dt: IsoDateTime): string {
  return new Date(dt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

/** "Today", "Yesterday", "3 days ago", or a short date after two weeks. Both dates are local calendar dates. */
export function relativeDay(date: IsoDate, today: IsoDate): string {
  const n = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000);
  if (n <= 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n < 14) return `${n} days ago`;
  return formatDateShort(date);
}

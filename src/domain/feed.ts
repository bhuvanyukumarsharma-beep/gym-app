import { addDays, daysBetween, weekStartMonday } from './chart';
import { BODYWEIGHT_WINDOW_DAYS } from './constants';
import { formatKg } from './format';
import type { EntryStat, IsoDate, PainMark } from '@/types';

export type FeedKind = 'new' | 'up' | 'down' | 'dropped' | 'back' | 'pr' | 'deload_start' | 'deload_end' | 'pain_first' | 'pain_recurring' | 'bodyweight';
export type FeedGroup = 'changes' | 'records' | 'health';
export type FeedFilter = 'all' | FeedGroup;
export type FeedLink = { type: 'exercise' | 'muscle' | 'session'; id: string } | null;

export interface FeedEvent {
  id: string;
  date: IsoDate;
  kind: FeedKind;
  group: FeedGroup;
  text: string;
  link: FeedLink;
}

export interface FeedHistory {
  stats: EntryStat[];
  sessions: { id: string; date: IsoDate; isDeload: boolean }[];
  pain: PainMark[];
  weights: { date: IsoDate; weightKg?: number }[];
}

export interface FeedLabels {
  exercise: (id: string) => string;
  /** "right knee", "biceps": where a pain mark is. */
  location: (m: PainMark) => string;
}

// Thresholds from the spec table (build-spec 4.6). The weekly rules live in constants.ts when other code needs them.
const DOWN_PCT = 0.05;
const DROPPED_AFTER_DAYS = 21;
const DROPPED_MIN_SESSIONS = 3;
const DROPPED_LOOKBACK_DAYS = 56;
const BACK_AFTER_DAYS = 21;
const RECURRING_SESSIONS = 3;
const RECURRING_WINDOW_DAYS = 14;
const BODYWEIGHT_MOVE_KG = 1;
const BODYWEIGHT_WEEKS = 4;
const DELOAD_DAYS = 7;

const GROUP: Record<FeedKind, FeedGroup> = {
  new: 'changes', up: 'changes', down: 'changes', dropped: 'changes', back: 'changes', deload_start: 'changes', deload_end: 'changes',
  pr: 'records', pain_first: 'health', pain_recurring: 'health', bodyweight: 'health',
};
const round1 = (n: number) => Math.round(n * 10) / 10;
const weeks = (days: number) => Math.round(days / 7);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Everything that changed, built from history on demand and never stored. Newest first; nothing after `today`. */
export function buildFeed(h: FeedHistory, today: IsoDate, labels: FeedLabels): FeedEvent[] {
  const out: FeedEvent[] = [];
  const push = (kind: FeedKind, date: IsoDate, key: string, text: string, link: FeedLink) => {
    if (date <= today) out.push({ id: `${kind}:${key}:${date}`, date, kind, group: GROUP[kind], text, link });
  };
  const deloadDates = new Set(h.sessions.filter((s) => s.isDeload).map((s) => s.date));

  // ---- per exercise ----
  const byExercise = new Map<string, EntryStat[]>();
  for (const s of h.stats) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
  for (const [id, list] of byExercise) {
    const stats = list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.entryId < b.entryId ? -1 : 1));
    const name = labels.exercise(id);
    const link: FeedLink = { type: 'exercise', id };
    push('new', stats[0].date, id, `Added ${name}`, link);

    for (let i = 0; i < stats.length; i++) {
      const s = stats[i];
      const prev = stats[i - 1];

      if (prev && s.topLoadKg != null && prev.topLoadKg != null && s.date > prev.date) {
        const diff = round1(s.topLoadKg - prev.topLoadKg);
        if (diff > 0) push('up', s.date, s.entryId, `${name} +${formatKg(diff)} kg (${formatKg(prev.topLoadKg)} → ${formatKg(s.topLoadKg)})`, link);
        else if (prev.topLoadKg > 0 && s.topLoadKg <= prev.topLoadKg * (1 - DOWN_PCT) && !deloadDates.has(s.date)) {
          push('down', s.date, s.entryId, `${name} −${formatKg(-diff)} kg (${formatKg(prev.topLoadKg)} → ${formatKg(s.topLoadKg)})`, link);
        }
      }

      if (s.prFlags.length > 0) {
        const f = s.prFlags;
        const text = f.includes('e1rm') && s.bestE1rm != null ? `e1RM PR on ${name}: ${formatKg(round1(s.bestE1rm))} kg`
          : f.includes('weight') && s.topLoadKg != null ? `Weight PR on ${name}: ${formatKg(s.topLoadKg)} kg`
          : f.includes('reps') ? `Reps PR on ${name}${s.bestReps != null ? `: ${s.bestReps}` : ''}`
          : `Volume PR on ${name}: ${Math.round(s.volumeKg)} kg`;
        push('pr', s.date, s.entryId, text, link);
      }

      // The gap before this workout: "back again". The gap after the last one is checked once the loop ends.
      if (prev && daysBetween(prev.date, s.date) >= BACK_AFTER_DAYS) {
        push('back', s.date, s.entryId, `Back to ${name} after ${plural(weeks(daysBetween(prev.date, s.date)), 'week')}`, link);
      }
    }

    // Dropped: done 3+ times in the 56 days up to a workout, then nothing for 21 days. Shown once, on day 21.
    for (let i = 0; i < stats.length; i++) {
      const last = stats[i];
      const next = stats[i + 1];
      const day21 = addDays(last.date, DROPPED_AFTER_DAYS);
      if (next && next.date < day21) continue;
      const from = addDays(last.date, -(DROPPED_LOOKBACK_DAYS - 1));
      const recent = stats.filter((x) => x.date >= from && x.date <= last.date).length;
      if (recent >= DROPPED_MIN_SESSIONS) push('dropped', day21, id, `Dropped ${name}: last done ${plural(weeks(DROPPED_AFTER_DAYS), 'week')} ago`, link);
    }
  }

  // ---- deload weeks ----
  const sortedDeloads = [...deloadDates].sort();
  let runStart: IsoDate | null = null;
  for (const d of sortedDeloads) {
    if (runStart == null || daysBetween(runStart, d) >= DELOAD_DAYS) {
      runStart = d;
      push('deload_start', d, 'd', 'Deload week started', null);
      push('deload_end', addDays(d, DELOAD_DAYS), 'd', 'Deload week ended', null);
    }
  }

  // ---- pain ----
  const byPlace = new Map<string, PainMark[]>();
  for (const m of h.pain) byPlace.set(`${m.kind}:${m.locationId}`, [...(byPlace.get(`${m.kind}:${m.locationId}`) ?? []), m]);
  for (const [key, list] of byPlace) {
    const marks = list.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    const link = (m: PainMark): FeedLink => (m.kind === 'muscle' ? { type: 'muscle', id: m.locationId } : { type: 'session', id: m.sessionId });
    push('pain_first', marks[0].createdAt.slice(0, 10), key, `First pain mark: ${labels.location(marks[0])}`, link(marks[0]));
    // Recurring: marks in 3 different workouts within 14 days (logic 8).
    for (let i = 0; i < marks.length; i++) {
      const date = marks[i].createdAt.slice(0, 10);
      const from = addDays(date, -(RECURRING_WINDOW_DAYS - 1));
      const sessions = new Set(marks.filter((m) => m.createdAt.slice(0, 10) >= from && m.createdAt.slice(0, 10) <= date && m.createdAt <= marks[i].createdAt).map((m) => m.sessionId));
      if (sessions.size >= RECURRING_SESSIONS) {
        push('pain_recurring', date, key, `Recurring: ${labels.location(marks[i])}`, link(marks[i]));
        break;
      }
    }
  }

  // ---- body weight ----
  // 7-day average on a date (same rule as bodyweightOn), but over a sorted list with a window, so it stays fast on years of weigh-ins.
  const ws = h.weights.filter((w) => w.weightKg != null).map((w) => ({ date: w.date, n: daysBetween('1970-01-01', w.date), kg: w.weightKg as number })).sort((x, y) => x.n - y.n);
  const avgOn = (n: number): number | null => {
    let lo = 0;
    let hi = ws.length - 1;
    let last = -1; // last weigh-in on or before the day
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ws[mid].n <= n) { last = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (last < 0) return null;
    let sum = 0;
    let count = 0;
    for (let i = last; i >= 0 && n - ws[i].n < BODYWEIGHT_WINDOW_DAYS; i--) { sum += ws[i].kg; count++; }
    return count > 0 ? sum / count : ws[last].kg;
  };
  let moved = 0; // -1, 0 or 1: the move already reported
  for (const w of ws) {
    const now = avgOn(w.n);
    const then = avgOn(w.n - BODYWEIGHT_WEEKS * 7);
    if (now == null || then == null) continue;
    const diff = now - then;
    const state = Math.abs(diff) >= BODYWEIGHT_MOVE_KG ? Math.sign(diff) : 0;
    if (state !== 0 && state !== moved) push('bodyweight', w.date, 'w', `Body weight ${state > 0 ? '+' : '−'}${formatKg(round1(Math.abs(diff)))} kg in ${BODYWEIGHT_WEEKS} weeks`, null);
    moved = state;
  }

  const order: Record<FeedKind, number> = { pr: 0, up: 1, down: 2, new: 3, back: 4, dropped: 5, deload_start: 6, deload_end: 7, pain_recurring: 8, pain_first: 9, bodyweight: 10 };
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : order[a.kind] - order[b.kind] || (a.id < b.id ? -1 : 1)));
}

export function filterFeed(events: readonly FeedEvent[], filter: FeedFilter): FeedEvent[] {
  return filter === 'all' ? [...events] : events.filter((e) => e.group === filter);
}

/** Events grouped by the Monday of their week, newest week first. */
export function groupFeedByWeek(events: readonly FeedEvent[]): { weekStart: IsoDate; events: FeedEvent[] }[] {
  const weeks = new Map<IsoDate, FeedEvent[]>();
  for (const e of events) {
    const w = weekStartMonday(e.date);
    weeks.set(w, [...(weeks.get(w) ?? []), e]);
  }
  return [...weeks.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([weekStart, evs]) => ({ weekStart, events: evs }));
}

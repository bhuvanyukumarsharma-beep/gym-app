// Calisthenics on the Progress tabs, the record wall, the weekly report and the recap (calisthenics spec 16, logic 8). Pure: it reads
// the stored statistics (EntryStat.cali) and the ladder line, so no screen works a record or a step out in its own way.
import { addDays, daysBetween, weekStartMonday } from '../chart';
import { trend, type Trend } from '../calc';
import { lastWeekStarts } from '../balance';
import { BALANCE_WEEKS } from '../constants';
import { formatKg, trendText } from '../format';
import { liftSummariesOf, type LiftSummary } from '../lifts';
import { NEW_RECORD_DAYS } from '../records';
import { monthBounds, type MonthKey } from '../recap';
import { CALI_ADDED_TREND_MIN, CALI_ADDED_TREND_SESSIONS, CALI_SPARK_POINTS } from './constants';
import { dayScope } from './focus';
import { exercisePhrase } from './format';
import type { CaliHistory } from './history';
import { levelLine, type LevelPoint } from './ladderView';
import type { LadderCtx, LadderStatus } from './ladders';
import { isRecord, newStepName } from './records';
import { matchesHistoryKind, type HistoryKind } from './summary';
import { resultText, testShortName } from './tests';
import type { CaliFocus, EntryStat, Exercise, IsoDate, Ladder, LevelTest, SessionDay, SetRow, TestResult } from '@/types';

type Names = ReadonlyMap<string, Pick<Exercise, 'name' | 'measure'>>;
type WorkoutDay = { date: IsoDate; day: SessionDay; caliFocus?: CaliFocus };
const byDate = <T extends { date: IsoDate; entryId?: string }>(a: T, b: T) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.entryId ?? '') < (b.entryId ?? '') ? -1 : 1);

// ---------- All · Gym · Calisthenics ----------

/** The entries logged in calisthenics workouts. */
export function caliEntryIds(d: { sessions: readonly { id: string; day: SessionDay }[]; entries: readonly { id: string; sessionId: string }[] }): Set<string> {
  const cali = new Set(d.sessions.filter((s) => s.day === 'cali').map((s) => s.id));
  return new Set(d.entries.filter((e) => cali.has(e.sessionId)).map((e) => e.id));
}

/** The statistics a chip shows: an exercise you do in both kinds of workout is split by workout. */
export const statsOfKind = (stats: readonly EntryStat[], caliEntries: ReadonlySet<string>, kind: HistoryKind): EntryStat[] =>
  stats.filter((s) => matchesHistoryKind(caliEntries.has(s.entryId) ? 'cali' : 'other', kind));

/** Exercises with calisthenics numbers that you have done in a calisthenics workout: these show as calisthenics exercises. */
export const trainedInCali = (stats: readonly EntryStat[], caliEntries: ReadonlySet<string>): Set<string> =>
  new Set(stats.filter((s) => s.cali && caliEntries.has(s.entryId)).map((s) => s.exerciseId));

// ---------- one exercise ----------

export interface CaliPoint {
  entryId: string;
  date: IsoDate;
  /** Most clean reps in a set, or the longest clean hold in seconds. Null when no set was clean. */
  best: number | null;
  /** Heaviest added kg with enough clean reps. */
  addedKg: number | null;
  pr: boolean;
  deload: boolean;
}

/** One point per workout, oldest first (spec 16.2). */
export function caliPoints(stats: readonly EntryStat[], caliEntries: ReadonlySet<string>, deloadDates: ReadonlySet<IsoDate>): CaliPoint[] {
  return [...stats].filter((s) => s.cali).sort(byDate).map((s) => {
    const reps = Object.values(s.cali!.repsBest);
    return {
      entryId: s.entryId,
      date: s.date,
      best: s.cali!.holdBestS ?? (reps.length > 0 ? Math.max(...reps) : null),
      addedKg: s.cali!.addedTop?.kg ?? null,
      pr: isRecord(s, caliEntries.has(s.entryId)),
      deload: deloadDates.has(s.date),
    };
  });
}

export interface CaliLift {
  exerciseId: string;
  lastDate: IsoDate;
  sessions: number;
  /** The best clean set of the last workout: "9 reps", "42 s", "+10 kg × 5". Null when none was clean. */
  last: string | null;
  big: string;
  bigLabel: string;
  trend: Trend | null;
  /** What the trend and the small line follow: added weight once you use it regularly, else reps or seconds. */
  trendOn: 'best' | 'added';
  spark: number[];
}

/** One row of the Exercises tab. Null when the exercise has no calisthenics numbers. */
export function caliLift(stats: readonly EntryStat[], ex: Pick<Exercise, 'measure'>, today: IsoDate): CaliLift | null {
  const rows = stats.filter((s) => s.cali && s.date <= today).sort(byDate);
  if (rows.length === 0) return null;
  const pts = caliPoints(rows, new Set(), new Set());
  const hold = ex.measure === 'time_s';
  const trendOn = pts.slice(-CALI_ADDED_TREND_SESSIONS).filter((p) => p.addedKg != null).length >= CALI_ADDED_TREND_MIN ? 'added' : 'best';
  const series = pts.flatMap((p) => {
    const v = trendOn === 'added' ? p.addedKg : p.best;
    return v == null ? [] : [{ date: p.date, e1rm: v }];
  });
  const lastRow = rows[rows.length - 1];
  const lastPt = pts[pts.length - 1];
  const top = lastRow.cali!.addedTop;
  const best = Math.max(0, ...series.map((p) => p.e1rm));
  return {
    exerciseId: lastRow.exerciseId,
    lastDate: lastRow.date,
    sessions: rows.length,
    last: top ? `+${formatKg(top.kg)} kg × ${top.reps}` : lastPt.best == null ? null : hold ? `${lastPt.best} s` : `${lastPt.best} ${lastPt.best === 1 ? 'rep' : 'reps'}`,
    big: series.length === 0 ? '–' : trendOn === 'added' ? `+${formatKg(best)}` : String(best),
    bigLabel: trendOn === 'added' ? 'kg added' : hold ? 'longest hold, s' : 'best reps',
    trend: trend(series, today),
    trendOn,
    spark: series.slice(-CALI_SPARK_POINTS).map((p) => p.e1rm),
  };
}

/** The trend line of a row. Added weight goes without a percent: +2.5 kg on +5 kg is half as much again, but not of your strength. */
export function caliTrendText(l: { trend: { pctPerWeek: number; label: Trend['label'] } | null; trendOn: CaliLift['trendOn'] }): string {
  if (!l.trend || l.trendOn === 'best') return trendText(l.trend);
  return `${l.trend.label === 'improving' ? 'Improving' : l.trend.label === 'dropping' ? 'Dropping' : 'Flat'} · added weight`;
}

export interface ExerciseRow {
  exerciseId: string;
  lastDate: IsoDate;
  /** Exactly one of the two: a calisthenics exercise shows reps, seconds or added weight, any other its gym numbers. */
  gym?: LiftSummary;
  cali?: CaliLift;
}

/** The rows of the Exercises tab under a chip, newest workout first. Under Gym every row is the gym one. */
export function exerciseRows(all: readonly EntryStat[], caliEntries: ReadonlySet<string>, exercises: Names, kind: HistoryKind, today: IsoDate): ExerciseRow[] {
  const stats = statsOfKind(all, caliEntries, kind);
  const cali = kind === 'gym' ? new Set<string>() : trainedInCali(stats, caliEntries);
  const own = new Map<string, EntryStat[]>();
  for (const s of stats) if (cali.has(s.exerciseId)) own.set(s.exerciseId, [...(own.get(s.exerciseId) ?? []), s]);
  const rows: ExerciseRow[] = liftSummariesOf(stats.filter((s) => !cali.has(s.exerciseId)), today).map((gym) => ({ exerciseId: gym.exerciseId, lastDate: gym.lastDate, gym }));
  for (const [exerciseId, list] of own) {
    const lift = caliLift(list, exercises.get(exerciseId) ?? { measure: 'reps' }, today);
    if (lift) rows.push({ exerciseId, lastDate: lift.lastDate, cali: lift });
  }
  return rows.sort((a, b) => (a.lastDate < b.lastDate ? 1 : a.lastDate > b.lastDate ? -1 : 0));
}

export interface RecentWork {
  entryId: string;
  sessionId: string;
  date: IsoDate;
  sets: SetRow[];
  /** Working sets where the form broke. */
  formBroke: number;
}

/** The last workouts of a calisthenics exercise, newest first, without greasing the groove days (spec 16.2). */
export function recentWork(h: CaliHistory, exerciseId: string, kind: HistoryKind, count: number): RecentWork[] {
  const day = new Map(h.sessions.map((s) => [s.id, s]));
  return (h.entriesByExercise.get(exerciseId) ?? [])
    .filter((e) => {
      const s = day.get(e.sessionId);
      return s != null && s.caliFocus !== 'gtg' && matchesHistoryKind(s.day, kind);
    })
    .slice(-count)
    .reverse()
    .map((e) => ({ entryId: e.id, sessionId: e.sessionId, date: e.date, sets: e.sets, formBroke: e.sets.filter((s) => s.type !== 'warmup' && s.formBroke).length }));
}

export interface GtgPoint {
  date: IsoDate;
  best: number;
  sets: number;
}

/** Greasing the groove practice of an exercise: the best set of each day, oldest first. Drawn as grey dots; never part of a record. */
export function gtgPoints(h: CaliHistory, ex: Pick<Exercise, 'id' | 'measure'>): GtgPoint[] {
  const gtg = new Set(h.sessions.filter((s) => s.caliFocus === 'gtg').map((s) => s.id));
  const out = new Map<IsoDate, GtgPoint>();
  for (const e of h.entriesByExercise.get(ex.id) ?? []) {
    if (!gtg.has(e.sessionId)) continue;
    for (const s of e.sets) {
      const v = ex.measure === 'time_s' ? s.seconds ?? 0 : s.reps ?? 0;
      const cur = out.get(e.date) ?? { date: e.date, best: 0, sets: 0 };
      out.set(e.date, { date: e.date, best: Math.max(cur.best, v), sets: cur.sets + (s.side === 'r' ? 0 : 1) });
    }
  }
  return [...out.values()].sort(byDate);
}

// ---------- records (logic 8) ----------

export interface RepBest {
  /** "0|", "10|", "0|red": the added kg and the band (records.ts repKey). */
  key: string;
  value: number;
  date: IsoDate;
}
export interface CaliRecords {
  /** Without weight or band when you have done it that way, else your best with help or weight. */
  reps: RepBest | null;
  hold: { seconds: number; date: IsoDate } | null;
  added: { kg: number; reps: number; date: IsoDate } | null;
  /** Best reps with each weight and band: heaviest weight first, then body weight, then bands. */
  byKey: RepBest[];
}

const keyKg = (key: string) => Number(key.split('|')[0]);
const keyBand = (key: string) => key.split('|')[1] ?? '';

/** The bests of one exercise, each with the first date it was reached. */
export function caliRecords(stats: readonly EntryStat[]): CaliRecords {
  const best = new Map<string, RepBest>();
  let hold: CaliRecords['hold'] = null;
  let added: CaliRecords['added'] = null;
  for (const { cali, date } of [...stats].sort(byDate)) {
    if (!cali) continue;
    for (const [key, value] of Object.entries(cali.repsBest)) if (value > (best.get(key)?.value ?? 0)) best.set(key, { key, value, date });
    if (cali.holdBestS != null && cali.holdBestS > (hold?.seconds ?? 0)) hold = { seconds: cali.holdBestS, date };
    const t = cali.addedTop;
    if (t && (!added || t.kg > added.kg || (t.kg === added.kg && t.reps > added.reps))) added = { ...t, date };
  }
  const byKey = [...best.values()].sort((a, b) => keyKg(b.key) - keyKg(a.key) || (keyBand(a.key) < keyBand(b.key) ? -1 : 1));
  const top = byKey.reduce<RepBest | null>((m, r) => (!m || r.value > m.value ? r : m), null);
  return { reps: best.get('0|') ?? top, hold, added, byKey };
}

/** "Body weight", "+7.5 kg", "Red band". */
export function bandKeyText(key: string, bandLabel: (id: string) => string): string {
  const parts = [keyKg(key) > 0 ? `+${formatKg(keyKg(key))} kg` : '', keyBand(key) ? bandLabel(keyBand(key)).replace(/(?<!band)$/i, ' band') : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Body weight';
}

export interface CaliRecordCard {
  exerciseId: string;
  records: CaliRecords;
  latestRecord: IsoDate;
  isNew: boolean;
  workouts: number;
}

const fresh = (date: IsoDate, today: IsoDate) => daysBetween(date, today) >= 0 && daysBetween(date, today) <= NEW_RECORD_DAYS;

/** The calisthenics cards of the record wall (spec 16.4), newest record first. `caliEntries` decides which records each workout can set. */
export function buildCaliRecordCards(stats: readonly EntryStat[], exercises: Names, caliEntries: ReadonlySet<string>, today: IsoDate): CaliRecordCard[] {
  const by = new Map<string, EntryStat[]>();
  for (const s of stats) if (s.cali && s.date <= today) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
  const name = (id: string) => exercises.get(id)?.name ?? id;
  return [...by]
    .map(([exerciseId, list]): CaliRecordCard => {
      const rows = list.sort(byDate);
      const set = rows.filter((s) => isRecord(s, caliEntries.has(s.entryId)));
      return { exerciseId, records: caliRecords(rows), latestRecord: (set[set.length - 1] ?? rows[0]).date, isNew: set.some((s) => fresh(s.date, today)), workouts: rows.length };
    })
    .sort((a, b) => (a.latestRecord < b.latestRecord ? 1 : a.latestRecord > b.latestRecord ? -1 : name(a.exerciseId).localeCompare(name(b.exerciseId))));
}

export interface StepGained {
  ladderId: string;
  ladderName: string;
  /** The step it opened, as a phrase ("pull-ups"), or the top step itself. */
  name: string;
  date: IsoDate;
  isNew: boolean;
}

/** Every ladder step you finished, newest first. */
export function stepsGained(stats: readonly EntryStat[], ladders: readonly Ladder[], exercises: Names, today: IsoDate): StepGained[] {
  return stats
    .flatMap((s): StepGained[] => {
      const rec = s.date <= today ? s.cali?.newStep : undefined;
      const name = newStepName(rec, ladders, exercises);
      return rec && name ? [{ ladderId: rec.ladderId, ladderName: ladders.find((l) => l.id === rec.ladderId)!.name, name, date: s.date, isNew: fresh(s.date, today) }] : [];
    })
    .sort((a, b) => -byDate(a, b));
}

/** The newest step of each ladder (the top of the record wall). */
export function newestSteps(stats: readonly EntryStat[], ladders: readonly Ladder[], exercises: Names, today: IsoDate): StepGained[] {
  const seen = new Set<string>();
  return stepsGained(stats, ladders, exercises, today).filter((s) => !seen.has(s.ladderId) && !!seen.add(s.ladderId));
}

/** "Pull-Up: +10 kg × 5" for the Body weight tab: your best added weight per exercise, heaviest first. */
export function addedWeightBests(stats: readonly EntryStat[], exercises: ReadonlyMap<string, Pick<Exercise, 'loadType'>>): { exerciseId: string; kg: number; reps: number; date: IsoDate }[] {
  const by = new Map<string, EntryStat[]>();
  for (const s of stats) if (s.cali?.addedTop && exercises.get(s.exerciseId)?.loadType === 'bodyweight') by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
  return [...by].flatMap(([exerciseId, list]) => {
    const a = caliRecords(list).added;
    return a ? [{ exerciseId, ...a }] : [];
  }).sort((a, b) => b.kg - a.kg || (a.exerciseId < b.exerciseId ? -1 : 1));
}

// ---------- ladders ----------

/** The level line of every ladder you have trained. */
export function ladderLines(ladders: readonly Ladder[], ctx: LadderCtx): Map<string, LevelPoint[]> {
  return new Map(ladders.map((l) => [l.id, levelLine(l, ctx)] as const).filter(([, line]) => line.length > 0));
}

export interface LadderCardView {
  ladder: Ladder;
  status: LadderStatus;
  spark: number[];
  /** The workout in which the line last moved to a higher step, or null. */
  movedUpOn: IsoDate | null;
}

/** One card per ladder you have trained, last trained first (spec 16.1). */
export function ladderCards(ladders: readonly Ladder[], statuses: ReadonlyMap<string, LadderStatus>, lines: ReadonlyMap<string, LevelPoint[]>): LadderCardView[] {
  return ladders
    .flatMap((ladder): LadderCardView[] => {
      const status = statuses.get(ladder.id);
      const line = lines.get(ladder.id) ?? [];
      if (!status?.lastTrained) return [];
      const up = line.filter((p, i) => i > 0 && p.stepIdx > line[i - 1].stepIdx);
      return [{ ladder, status, spark: line.slice(-CALI_SPARK_POINTS).map((p) => Math.round(p.level * 100) / 100), movedUpOn: up[up.length - 1]?.date ?? null }];
    })
    .sort((a, b) => (a.status.lastTrained! < b.status.lastTrained! ? 1 : a.status.lastTrained! > b.status.lastTrained! ? -1 : 0));
}

// ---------- workouts per week (Balance) ----------

export interface WeekColours {
  weekStart: IsoDate;
  push: number;
  pull: number;
  legs: number;
  /** The gym's Other days and calisthenics core workouts, which share a colour. */
  other: number;
  full: number;
  skill: number;
}

/** Workouts per week by colour: a gym push day and a calisthenics push workout are both Push. */
export function workoutsByColour(sessions: readonly WorkoutDay[], today: IsoDate, kind: HistoryKind, weeks = BALANCE_WEEKS): WeekColours[] {
  const starts = lastWeekStarts(today, weeks);
  const rows = new Map(starts.map((w) => [w, { weekStart: w, push: 0, pull: 0, legs: 0, other: 0, full: 0, skill: 0 }]));
  for (const s of sessions) {
    const row = matchesHistoryKind(s.day, kind) ? rows.get(weekStartMonday(s.date)) : undefined;
    if (!row) continue;
    const scope = dayScope(s.day, s.caliFocus);
    row[scope === 'core' ? 'other' : scope] += 1;
  }
  return [...rows.values()];
}

// ---------- the week and the month ----------

/** Calisthenics workouts by focus, most first. */
function byFocus(sessions: readonly WorkoutDay[], from: IsoDate, to: IsoDate): { focus: CaliFocus; count: number }[] {
  const n = new Map<CaliFocus, number>();
  for (const s of sessions) if (s.day === 'cali' && s.date >= from && s.date <= to) n.set(s.caliFocus ?? 'custom', (n.get(s.caliFocus ?? 'custom') ?? 0) + 1);
  return [...n].map(([focus, count]) => ({ focus, count })).sort((a, b) => b.count - a.count || (a.focus < b.focus ? -1 : 1));
}

export interface WeekLadder {
  ladder: Ladder;
  /** Where the ladder stood before the week. Null in the first week. */
  from: LevelPoint | null;
  to: LevelPoint;
}
export interface CaliWeek {
  focuses: { focus: CaliFocus; count: number }[];
  steps: StepGained[];
  trained: WeekLadder[];
  /** Ready to move up now: only for the week in progress, because it describes today. */
  ready: { ladder: Ladder; next: string }[];
}

/** Calisthenics workouts of one week by focus, most first (the weekly report). */
export const weekFocuses = (sessions: readonly WorkoutDay[], weekStart: IsoDate): CaliWeek['focuses'] => byFocus(sessions, weekStart, addDays(weekStart, 6));

/** "Ladders this week" of the weekly report (spec 16.4). */
export function caliWeek(
  i: { sessions: readonly WorkoutDay[]; stats: readonly EntryStat[]; ladders: readonly Ladder[]; statuses: ReadonlyMap<string, LadderStatus>; lines: ReadonlyMap<string, LevelPoint[]>; exercises: Names; today: IsoDate },
  weekStart: IsoDate,
): CaliWeek {
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (d: IsoDate) => d >= weekStart && d <= weekEnd;
  const trained = i.ladders.flatMap((ladder): WeekLadder[] => {
    const line = i.lines.get(ladder.id) ?? [];
    const mine = line.filter((p) => inWeek(p.date));
    const before = line.filter((p) => p.date < weekStart);
    return mine.length > 0 ? [{ ladder, from: before[before.length - 1] ?? null, to: mine[mine.length - 1] }] : [];
  });
  const ready = weekStart !== weekStartMonday(i.today) ? [] : i.ladders.flatMap((ladder) => {
    const st = i.statuses.get(ladder.id);
    const next = st?.readyToMoveUp ? i.exercises.get(ladder.steps[st.workingIdx + 1]?.exerciseId ?? '') : undefined;
    return next ? [{ ladder, next: exercisePhrase(next) }] : [];
  });
  return { focuses: byFocus(i.sessions, weekStart, weekEnd), steps: stepsGained(i.stats, i.ladders, i.exercises, i.today).filter((s) => inWeek(s.date)), trained, ready };
}

const pct = (p: LevelPoint) => `${Math.round((p.level - p.stepIdx) * 100)}%`;
/** "Step 2 → step 3", "Step 2: 40% → 60%" or "Started at step 1, 40%". */
export function weekLadderText({ from, to }: WeekLadder): string {
  if (!from) return `Started at step ${to.stepIdx + 1}, ${pct(to)}`;
  if (from.stepIdx !== to.stepIdx) return `Step ${from.stepIdx + 1} → step ${to.stepIdx + 1}`;
  return `Step ${to.stepIdx + 1}: ${pct(from) === pct(to) ? pct(to) : `${pct(from)} → ${pct(to)}`}`;
}

export interface CaliMonth {
  workouts: number;
  focuses: { focus: CaliFocus; count: number }[];
  steps: StepGained[];
  longestHold: { exerciseId: string; seconds: number; date: IsoDate } | null;
  /** The test that improved most against its last result before the month: "Push-ups", "12 → 18". */
  testChange: { name: string; text: string } | null;
}

/** The calisthenics part of the monthly recap (spec 16.4). `tests` come latest first. */
export function caliMonth(
  i: { sessions: readonly WorkoutDay[]; stats: readonly EntryStat[]; tests: readonly TestResult[]; testById: ReadonlyMap<string, LevelTest>; ladders: readonly Ladder[]; exercises: Names },
  month: MonthKey,
): CaliMonth {
  const { from, to } = monthBounds(month);
  const inMonth = (d: IsoDate) => d >= from && d <= to;
  const focuses = byFocus(i.sessions, from, to);
  let longestHold: CaliMonth['longestHold'] = null;
  for (const s of [...i.stats].sort(byDate)) {
    const h = inMonth(s.date) ? s.cali?.holdBestS : null;
    if (h != null && h > (longestHold?.seconds ?? 0)) longestHold = { exerciseId: s.exerciseId, seconds: h, date: s.date };
  }
  let testChange: CaliMonth['testChange'] = null;
  let gain = 0;
  for (const test of i.testById.values()) {
    if (test.kind === 'highest_step') continue; // a step has no number to compare; it shows in the steps gained
    const mine = i.tests.filter((r) => r.testId === test.id);
    const now = mine.find((r) => inMonth(r.date));
    const before = mine.find((r) => r.date < from);
    if (!now || !before || now.value <= before.value) continue;
    const g = (now.value - before.value) / Math.max(1, before.value);
    if (g <= gain) continue;
    gain = g;
    const text = (r: TestResult) => resultText(test, r, (id) => id);
    testChange = { name: testShortName(test), text: `${text(before)} → ${text(now)}` };
  }
  return { workouts: focuses.reduce((n, f) => n + f.count, 0), focuses, steps: stepsGained(i.stats, i.ladders, i.exercises, to).filter((s) => inMonth(s.date)), longestHold, testChange };
}

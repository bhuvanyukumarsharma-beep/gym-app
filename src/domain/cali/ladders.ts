// Ladders, steps and position (docs/calisthenics/LOGIC.md 4). Pure: the history index, kit and today are passed in.
// Every function takes the effective ladder (ladderEdits.ts), so your own inserted steps behave like seed steps.
import { addDays, daysBetween } from '../chart';
import { CALI_CURRENT_STEP_WINDOW_DAYS, CALI_DELOAD_WEEK, CALI_GRAD_WINDOW_SESSIONS, CALI_MIN_SETS_FOR_STEP, CALI_STALL_MIN_DAYS, CALI_STALL_SESSIONS } from './constants';
import { isAvailable, missingKit, needsText } from './kit';
import type { CaliHistory } from './history';
import type { Exercise, IsoDate, KitItemId, KitState, Ladder, LadderStep, Session, SessionFormat, SetRow } from '@/types';

export interface LadderCtx {
  history: CaliHistory;
  kit: KitState;
  exercises: ReadonlyMap<string, Exercise>;
  today: IsoDate;
  /** Kit item names for "Needs rings" (lower case). Defaults to the id with spaces. */
  kitLabel?: (id: KitItemId) => string;
  /** The placement step from your latest level test (LOGIC 4.1 rule 4). Arrives with C3; until then nothing. */
  placement?: (ladder: Ladder) => number | null;
  /** Why step `i` is locked by its foundations (LOGIC 4.8, safety.ts `stepLocker`), or null. Without it nothing locks. */
  lock?: (ladder: Ladder, i: number) => string | null;
}

/** A set as it counts for a step: the set and the exercise it was logged on (the step's exercise or an alt). */
export interface StepSet {
  set: SetRow;
  exerciseId: string;
}
/** One workout in which a step (or an alt) was trained with working sets. */
export interface StepSession {
  sessionId: string;
  date: IsoDate;
  startedAt: string;
  sets: StepSet[];
}

export type WorkingSource = 'override' | 'recent' | 'ever' | 'placement' | 'none';

export interface LadderStatus {
  ladderId: string;
  /** Index on the effective ladder. */
  workingIdx: number;
  workingExerciseId: string;
  source: WorkingSource;
  /** False when nothing was ever logged, set or placed: shown as "Not started". */
  started: boolean;
  /** 0–1: how far you are towards the working step's standard (LOGIC 4.4). */
  progress: number;
  /** Working step index + progress, for example 4.6. */
  levelScore: number;
  /** Per step: the date it was graduated, or null. */
  graduated: (IsoDate | null)[];
  /** Per step: you can do it (or an alt) with your kit, and its foundations are met. */
  available: boolean[];
  /** Per step: why it is locked ("Needs rings", "Needs: 10 strict pull-ups"), or null. */
  lockedReasons: (string | null)[];
  readyToMoveUp: boolean;
  stalled: boolean;
  belowRange: boolean;
  /** When you last trained this ladder (a working set on any step), or null. */
  lastTrained: IsoDate | null;
}

// ---------- reading the history ----------
const sessionIndex = new WeakMap<CaliHistory, Map<string, Session>>();
const stepCache = new WeakMap<CaliHistory, Map<string, StepSession[]>>();
/** Sets done against the clock are easy on purpose: they show which step you are on, but never move you up or down (decision C5). */
const AGAINST_CLOCK: ReadonlySet<SessionFormat> = new Set<SessionFormat>(['emom', 'amrap', 'tabata']);
export const againstClock = (s: Pick<Session, 'format'> | undefined): boolean => s?.format != null && AGAINST_CLOCK.has(s.format);

function sessionsById(h: CaliHistory): Map<string, Session> {
  let m = sessionIndex.get(h);
  if (!m) {
    m = new Map(h.sessions.map((s) => [s.id, s]));
    sessionIndex.set(h, m);
  }
  return m;
}

/** Working and failure sets that can move you along a ladder: never warm-ups, GTG sets or level-test sets (LOGIC 4.1). */
function counts(set: SetRow, session: Session | undefined): boolean {
  if (set.type !== 'working' && set.type !== 'failure') return false;
  if (set.gtg) return false;
  if (session?.caliFocus === 'test' || session?.caliFocus === 'gtg') return false;
  return true;
}

/** The ids that count as this step: its exercise and its alts. */
export const stepIds = (step: Pick<LadderStep, 'exerciseId' | 'alts'>): string[] => [step.exerciseId, ...(step.alts ?? [])];

/** Every workout in which this step (or an alt) has sets that judge it, oldest first: not EMOM, AMRAP or Tabata sets. */
export const stepSessions = (step: Pick<LadderStep, 'exerciseId' | 'alts'>, h: CaliHistory): StepSession[] => sessionsOf(step, h, false);
/** The same with EMOM, AMRAP and Tabata sets: which step you are on, and when you last trained it. */
export const trainedSessions = (step: Pick<LadderStep, 'exerciseId' | 'alts'>, h: CaliHistory): StepSession[] => sessionsOf(step, h, true);

/** Cached per history. */
function sessionsOf(step: Pick<LadderStep, 'exerciseId' | 'alts'>, h: CaliHistory, withClock: boolean): StepSession[] {
  let cache = stepCache.get(h);
  if (!cache) {
    cache = new Map();
    stepCache.set(h, cache);
  }
  const key = `${withClock ? 'all#' : ''}${stepIds(step).join('|')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const byId = sessionsById(h);
  const out = new Map<string, StepSession>();
  for (const id of stepIds(step)) {
    for (const e of h.entriesByExercise.get(id) ?? []) {
      const session = byId.get(e.sessionId);
      if (!withClock && againstClock(session)) continue;
      const sets = e.sets.filter((s) => counts(s, session)).map((set) => ({ set, exerciseId: e.exerciseId }));
      if (sets.length === 0) continue;
      const cur = out.get(e.sessionId);
      if (cur) cur.sets.push(...sets);
      else out.set(e.sessionId, { sessionId: e.sessionId, date: e.date, startedAt: session?.startedAt ?? `${e.date}T00:00:00`, sets });
    }
  }
  const list = [...out.values()].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : Date.parse(a.startedAt) - Date.parse(b.startedAt)));
  cache.set(key, list);
  return list;
}

/** The value a set is measured in on this step: reps, or seconds for holds. */
export const valueOf = (step: Pick<LadderStep, 'range'>, s: Pick<SetRow, 'reps' | 'seconds'>): number => (step.range.unit === 's' ? s.seconds ?? 0 : s.reps ?? 0);

/** The lightest band you own (bands are kept from most help to least help). */
export const lightestBand = (kit: KitState): string | undefined => kit.bands[kit.bands.length - 1]?.id;

/**
 * Sets that can meet a standard (LOGIC 4.2): clean (form held), and a band set only on a band exercise and only with your
 * lightest band (decision C2a: banded pull-ups with your lightest band finish the negative step; a band never finishes pull-ups).
 */
export function gradSets(sets: readonly StepSet[], exercises: ReadonlyMap<string, Exercise>, kit: KitState): SetRow[] {
  const lightest = lightestBand(kit);
  return sets
    .filter(({ set, exerciseId }) => {
      if (set.formBroke) return false;
      if (set.band) return exercises.get(exerciseId)?.loadType === 'band' && set.band === lightest;
      return true;
    })
    .map((x) => x.set);
}

const kth = (values: number[], k: number): number => [...values].sort((a, b) => b - a)[k - 1] ?? 0;

/**
 * The session score (LOGIC 4.3): the `standard.sets`-th best clean value; per side for a per-side standard, then the lower
 * side. A set logged without a side counts for both sides. Missing sets count as 0.
 */
export function sessionScore(step: Pick<LadderStep, 'range' | 'standard'>, sets: readonly Pick<SetRow, 'reps' | 'seconds' | 'side'>[]): number {
  const k = step.standard.sets;
  if (step.standard.perSide) {
    const left = sets.filter((s) => s.side !== 'r').map((s) => valueOf(step, s));
    const right = sets.filter((s) => s.side !== 'l').map((s) => valueOf(step, s));
    return Math.min(kth(left, k), kth(right, k));
  }
  return kth(sets.map((s) => valueOf(step, s)), k);
}

/** A session meets the standard: enough clean sets at the standard's value (LOGIC 4.2). */
export const qualifies = (step: Pick<LadderStep, 'range' | 'standard'>, sets: readonly Pick<SetRow, 'reps' | 'seconds' | 'side'>[]): boolean =>
  sessionScore(step, sets) >= step.standard.value;

/** The score of one step session, using only the sets that can meet the standard. */
export function scoreOf(step: LadderStep, s: StepSession, ctx: Pick<LadderCtx, 'exercises' | 'kit'>): number {
  return sessionScore(step, gradSets(s.sets, ctx.exercises, ctx.kit));
}

export interface Graduation {
  done: boolean;
  /** The date of the session that completed the standard. */
  on?: IsoDate;
  sessionId?: string;
  /** The sessions, within the window, that met the standard. */
  qualifying?: number;
}

/**
 * Graduation (LOGIC 4.2): among the last 3 sessions of the step, at least `standard.sessions` meet the standard. Checked at
 * every session in order, so the date is the first session at which it held. Permanent once reached.
 */
const gradCache = new WeakMap<CaliHistory, Map<string, Graduation>>();

export function graduated(ladder: Ladder, stepIdx: number, ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit'>): Graduation {
  const step = ladder.steps[stepIdx];
  if (!step) return { done: false };
  let cache = gradCache.get(ctx.history);
  if (!cache) {
    cache = new Map();
    gradCache.set(ctx.history, cache);
  }
  // The lightest band decides whether banded sets count; the standard and ids decide the rest.
  const key = `${stepIds(step).join('|')}#${JSON.stringify(step.standard)}#${step.range.unit}#${lightestBand(ctx.kit) ?? ''}#${ctx.exercises.size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const result = graduatedUncached(step, ctx);
  cache.set(key, result);
  return result;
}

function graduatedUncached(step: LadderStep, ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit'>): Graduation {
  const list = stepSessions(step, ctx.history);
  const ok = list.map((s) => qualifies(step, gradSets(s.sets, ctx.exercises, ctx.kit)));
  for (let i = 0; i < list.length; i++) {
    const from = Math.max(0, i - CALI_GRAD_WINDOW_SESSIONS + 1);
    const n = ok.slice(from, i + 1).filter(Boolean).length;
    if (ok[i] && n >= step.standard.sessions) return { done: true, on: list[i].date, sessionId: list[i].sessionId, qualifying: n };
  }
  return { done: false };
}

/** Working sets counted once per left/right pair. */
function setCount(sets: readonly StepSet[]): number {
  const notRight = sets.filter((s) => s.set.side !== 'r').length;
  return notRight > 0 ? notRight : sets.length;
}

/** When you last logged any step of this ladder (its workout start), or null. */
export function lastLadderSession(ladder: Ladder, h: CaliHistory): StepSession | null {
  let last: StepSession | null = null;
  for (const step of ladder.steps) {
    const list = trainedSessions(step, h);
    const s = list[list.length - 1];
    if (s && (!last || Date.parse(s.startedAt) > Date.parse(last.startedAt))) last = s;
  }
  return last;
}

/** The working step (LOGIC 4.1), and which rule chose it. */
export function workingStep(ladder: Ladder, ctx: LadderCtx): { idx: number; source: WorkingSource } {
  const h = ctx.history;
  const last = lastLadderSession(ladder, h);
  // 1. "Set my step" after your last logged session on this ladder.
  const o = h.stepOverrides[ladder.id];
  if (o) {
    const idx = ladder.steps.findIndex((s) => stepIds(s).includes(o.exerciseId));
    if (idx >= 0 && (!last || Date.parse(o.setAt) > Date.parse(last.startedAt))) return { idx, source: 'override' };
  }
  // 2. The hardest step with at least 2 working sets in the last 28 days; 3. ever.
  const since = addDays(ctx.today, -CALI_CURRENT_STEP_WINDOW_DAYS);
  const hardest = (from: IsoDate | null): number => {
    for (let i = ladder.steps.length - 1; i >= 0; i--) {
      const sets = trainedSessions(ladder.steps[i], h).filter((s) => s.date <= ctx.today && (from == null || s.date >= from)).flatMap((s) => s.sets);
      if (setCount(sets) >= CALI_MIN_SETS_FOR_STEP) return i;
    }
    return -1;
  };
  const recent = hardest(since);
  if (recent >= 0) return { idx: recent, source: 'recent' };
  const ever = hardest(null);
  if (ever >= 0) return { idx: ever, source: 'ever' };
  // 4. Placement from a level test (C3).
  const placed = ctx.placement?.(ladder);
  if (placed != null && placed >= 0 && placed < ladder.steps.length) return { idx: placed, source: 'placement' };
  // 5. Not started.
  return { idx: 0, source: 'none' };
}

/** Progress within a step (LOGIC 4.4): the best score of its last 3 sessions between the bottom of the range and the standard. */
export function progressWithinStep(ladder: Ladder, idx: number, ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit'>): number {
  const step = ladder.steps[idx];
  if (!step) return 0;
  const recent = stepSessions(step, ctx.history).slice(-CALI_GRAD_WINDOW_SESSIONS);
  if (recent.length === 0) return 0;
  return progressOf(step, Math.max(...recent.map((s) => scoreOf(step, s, ctx))));
}

/** Where a best session score sits between the bottom of the range and the standard (LOGIC 4.4), 0–1. */
export function progressOf(step: Pick<LadderStep, 'range' | 'standard'>, best: number): number {
  const { min } = step.range;
  const target = step.standard.value;
  if (target <= min) return best >= target ? 1 : 0;
  return Math.min(1, Math.max(0, (best - min) / (target - min)));
}

/** Working sets counted once per left/right pair (exported for the level line). */
export const stepSetCount = (sets: readonly StepSet[]): number => setCount(sets);

/** Can you do this step with your kit: its exercise or an alt. A band exercise needs a band in your kit. */
export function stepAvailable(step: LadderStep, ctx: Pick<LadderCtx, 'exercises' | 'kit'>): boolean {
  return availableExerciseOf(step, ctx) != null;
}

/** The exercise to do for a step: its own if you can, else the first alt you can do; null when none. */
export function availableExerciseOf(step: LadderStep, ctx: Pick<LadderCtx, 'exercises' | 'kit'>): Exercise | null {
  for (const id of stepIds(step)) {
    const ex = ctx.exercises.get(id);
    if (!ex || !isAvailable(ex, ctx.kit)) continue;
    if (ex.loadType === 'band' && ctx.kit.bands.length === 0) continue;
    return ex;
  }
  return null;
}

/** The exercise to train step `i` with now, or null: your kit (or an alt) and the step's foundations. */
export const openExerciseOf = (ladder: Ladder, i: number, ctx: LadderCtx): Exercise | null => (ctx.lock?.(ladder, i) ? null : availableExerciseOf(ladder.steps[i], ctx));

const lockedReason = (ladder: Ladder, i: number, ctx: LadderCtx): string | null => [kitReason(ladder.steps[i], ctx), ctx.lock?.(ladder, i)].filter(Boolean).join(' · ') || null;

function kitReason(step: LadderStep, ctx: LadderCtx): string | null {
  if (stepAvailable(step, ctx)) return null;
  const ex = ctx.exercises.get(step.exerciseId);
  if (!ex) return 'Not in your library';
  if (ex.loadType === 'band' && ctx.kit.bands.length === 0 && isAvailable(ex, ctx.kit)) return 'Needs a band';
  const label = ctx.kitLabel ?? ((id: KitItemId) => id.replace(/_/g, ' '));
  return needsText(missingKit(ex, ctx.kit), label) || 'Needs equipment you have not ticked';
}

const inDeload = (s: Session | undefined): boolean => s?.isDeload === true || s?.blockWeek === CALI_DELOAD_WEEK;

/** Everything the screens show about one ladder (LOGIC 4). */
export function ladderStatus(ladder: Ladder, ctx: LadderCtx): LadderStatus {
  const { idx, source } = workingStep(ladder, ctx);
  const step = ladder.steps[idx];
  const grads = ladder.steps.map((_, i) => graduated(ladder, i, ctx));
  const available = ladder.steps.map((_, i) => openExerciseOf(ladder, i, ctx) != null);
  const progress = source === 'none' ? 0 : progressWithinStep(ladder, idx, ctx);
  const list = step ? stepSessions(step, ctx.history) : [];
  const scores = step ? list.map((s) => scoreOf(step, s, ctx)) : [];

  let stalled = false;
  // Deload weeks are light on purpose, and more added weight at the same reps is progress.
  const judged = list.map((x, i) => ({ x, score: scores[i], kg: Math.max(0, ...x.sets.map((s) => s.set.weightKg ?? 0)) })).filter(({ x }) => !inDeload(sessionsById(ctx.history).get(x.sessionId)));
  if (judged.length >= CALI_STALL_SESSIONS) {
    const [first, ...rest] = judged.slice(-CALI_STALL_SESSIONS);
    stalled = daysBetween(first.x.date, rest[rest.length - 1].x.date) >= CALI_STALL_MIN_DAYS && rest.every((r) => r.score <= first.score && r.kg <= first.kg);
  }
  const rawScores = step ? list.map((s) => sessionScore(step, s.sets.map((x) => x.set))) : [];
  const belowRange = !!step && rawScores.length >= 2 && rawScores.slice(-2).every((v) => v < step.range.min);
  const lastSession = lastLadderSession(ladder, ctx.history);

  return {
    ladderId: ladder.id,
    workingIdx: idx,
    workingExerciseId: step?.exerciseId ?? '',
    source,
    started: source !== 'none',
    progress,
    levelScore: idx + progress,
    graduated: grads.map((g) => (g.done ? g.on ?? null : null)),
    available,
    lockedReasons: ladder.steps.map((_, i) => lockedReason(ladder, i, ctx)),
    readyToMoveUp: !!grads[idx]?.done && idx + 1 < ladder.steps.length && available[idx + 1],
    stalled,
    belowRange,
    lastTrained: lastSession?.date ?? null,
  };
}

/** Status of every ladder, keyed by ladder id. */
export function ladderStatuses(ladders: readonly Ladder[], ctx: LadderCtx): Map<string, LadderStatus> {
  return new Map(ladders.map((l) => [l.id, ladderStatus(l, ctx)]));
}

/** "Step 5 of 9". */
export const stepBadge = (idx: number, ladder: Pick<Ladder, 'steps'>): string => `Step ${idx + 1} of ${ladder.steps.length}`;

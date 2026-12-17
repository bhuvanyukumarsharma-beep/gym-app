// What the ladder screens show (calisthenics spec 4.4, 6.3, 6.4, 6.5, 12): the level line over time, node states, the Home
// strip, skill tree sections, the picker's ladder rows, an exercise's places on ladders, prerequisites and your ladder edits.
// Pure: statuses and the history index come in from ladders.ts.
import { addDays } from '../chart';
import { CALI_CURRENT_STEP_WINDOW_DAYS, CALI_GRAD_WINDOW_SESSIONS, CALI_LADDER_STRIP_MAX, CALI_MIN_SETS_FOR_STEP } from './constants';
import { availableExerciseOf, graduated, progressOf, scoreOf, stepIds, stepSessions, stepSetCount, type LadderCtx, type LadderStatus, type StepSession } from './ladders';
import type { CaliArea, CaliFamily, Exercise, IsoDate, Ladder, LadderEdits, LadderStep, Prerequisite, TestResult } from '@/types';

// ---------- the level line (spec 12.2, LOGIC 4.4) ----------

export interface LevelPoint {
  date: IsoDate;
  sessionId: string;
  /** Working step index + progress, as it stood after this workout. */
  level: number;
  stepIdx: number;
  /** A step was finished (graduated) in this workout: drawn as a dot. */
  graduated: boolean;
  /** The first workout on a new working step: labelled with the step's name. */
  newStep: boolean;
}

/**
 * The ladder's level score after each workout that trained it, oldest first. Each point uses only what was logged up to that
 * workout: the hardest step with 2+ working sets in the 28 days before it (else ever), and its best score in its last 3 sessions.
 * Set my step and placement are not replayed: the line shows what you logged.
 */
export function levelLine(ladder: Ladder, ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit' | 'today'>): LevelPoint[] {
  const per = ladder.steps.map((s) => stepSessions(s, ctx.history).filter((x) => x.date <= ctx.today));
  const all = new Map<string, StepSession>();
  for (const list of per) for (const s of list) if (!all.has(s.sessionId)) all.set(s.sessionId, s);
  const order = [...all.values()].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : Date.parse(a.startedAt) - Date.parse(b.startedAt)));
  const gradAt = new Set(ladder.steps.map((_, i) => graduated(ladder, i, ctx).sessionId).filter((id): id is string => !!id));
  const upTo = (list: StepSession[], at: StepSession) => list.filter((x) => x.date < at.date || (x.date === at.date && Date.parse(x.startedAt) <= Date.parse(at.startedAt)));

  const out: LevelPoint[] = [];
  for (const at of order) {
    const since = addDays(at.date, -CALI_CURRENT_STEP_WINDOW_DAYS);
    const hardest = (from: IsoDate | null) => {
      for (let i = ladder.steps.length - 1; i >= 0; i--) {
        const sets = upTo(per[i], at).filter((x) => from == null || x.date >= from).flatMap((x) => x.sets);
        if (stepSetCount(sets) >= CALI_MIN_SETS_FOR_STEP) return i;
      }
      return -1;
    };
    let idx = hardest(since);
    if (idx < 0) idx = hardest(null);
    if (idx < 0) idx = Math.max(0, per.findIndex((list) => list.some((x) => x.sessionId === at.sessionId)));
    const step = ladder.steps[idx];
    const recent = upTo(per[idx], at).slice(-CALI_GRAD_WINDOW_SESSIONS);
    const progress = recent.length === 0 ? 0 : progressOf(step, Math.max(...recent.map((x) => scoreOf(step, x, ctx))));
    const prev = out[out.length - 1];
    out.push({ date: at.date, sessionId: at.sessionId, level: idx + progress, stepIdx: idx, graduated: gradAt.has(at.sessionId), newStep: !prev || prev.stepIdx !== idx });
  }
  return out;
}

// ---------- node states (spec 12.1) ----------

export type NodeState = 'done' | 'current' | 'next' | 'locked' | 'not_started';

/** The state of step `i` on the skill tree. Done wins over current: a finished working step shows its check. */
export function nodeState(status: LadderStatus, i: number): NodeState {
  if (status.graduated[i]) return 'done';
  if (!status.available[i]) return 'locked';
  if (status.started && i === status.workingIdx) return 'current';
  if (status.started && i === status.workingIdx + 1) return 'next';
  if (!status.started && i === 0) return 'next';
  return 'not_started';
}

export const NODE_LABEL: Readonly<Record<NodeState, string>> = {
  done: 'Done',
  current: 'Your step',
  next: 'Next',
  locked: 'Locked',
  not_started: 'Not started',
};

/** "Step 4 of 9 · Your step" for a picker row or a list (spec 6.2); plain "Step 2 of 9" for steps with nothing to say. */
export function stepStatusText(status: LadderStatus | undefined, ladder: Pick<Ladder, 'steps'>, i: number): string {
  const base = `Step ${i + 1} of ${ladder.steps.length}`;
  if (!status) return base;
  const st = nodeState(status, i);
  if (st === 'current' || st === 'next' || st === 'done') return `${base} · ${NODE_LABEL[st]}`;
  return base;
}

// ---------- Home strip (spec 4.4) ----------

/** Ladders trained in the last 28 days, most recent first, at most 4; `more` = how many others were trained. */
export function stripLadders(ladders: readonly Ladder[], statuses: ReadonlyMap<string, LadderStatus>, today: IsoDate, max = CALI_LADDER_STRIP_MAX): { shown: Ladder[]; more: number } {
  const since = addDays(today, -CALI_CURRENT_STEP_WINDOW_DAYS);
  const trained = ladders
    .map((l) => ({ l, last: statuses.get(l.id)?.lastTrained ?? null }))
    .filter((x): x is { l: Ladder; last: IsoDate } => x.last != null && x.last >= since && x.last <= today)
    .sort((a, b) => (a.last !== b.last ? (a.last < b.last ? 1 : -1) : 0));
  return { shown: trained.slice(0, max).map((x) => x.l), more: Math.max(0, trained.length - max) };
}

// ---------- skill tree (spec 12.1, LOGIC 12.6) ----------

export const AREA_ORDER: readonly CaliArea[] = ['push', 'pull', 'legs', 'core', 'skill'];
export const AREA_LABEL: Readonly<Record<CaliArea, string>> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', skill: 'Skills' };

export interface TreeSection {
  area: CaliArea;
  ladders: Ladder[];
  /** Advanced ladders, collapsed behind "Advanced skills (n)" while the setting is off. */
  advanced: Ladder[];
}

/** Five sections by area. With "Show advanced skills" off, advanced ladders go in their own collapsed list. */
export function treeSections(ladders: readonly Ladder[], showAdvanced: boolean): TreeSection[] {
  return AREA_ORDER.map((area) => {
    const inArea = ladders.filter((l) => l.area === area);
    return {
      area,
      ladders: showAdvanced ? inArea : inArea.filter((l) => !l.advanced),
      advanced: showAdvanced ? [] : inArea.filter((l) => l.advanced),
    };
  }).filter((s) => s.ladders.length + s.advanced.length > 0);
}

// ---------- wording (spec 6.4, 12.2) ----------

const amount = (v: number, unit: 'reps' | 's') => (unit === 's' ? `${v} s` : `${v}`);

/** "3 × 15 in 2 sessions", "3 × 20 s in 2 sessions", "3 × 8 a side in 2 sessions". */
export function standardShort(step: Pick<LadderStep, 'range' | 'standard'>): string {
  const { sets, value, sessions, perSide } = step.standard;
  return `${sets} × ${amount(value, step.range.unit)}${perSide ? ' a side' : ''} in ${sessions} sessions`;
}

/** "3 sets of 15 clean reps, in 2 sessions" or "3 holds of 20 s, clean, in 2 sessions" (info sheet, spec 6.4). */
export function standardSentence(step: Pick<LadderStep, 'range' | 'standard'>): string {
  const { sets, value, sessions, perSide } = step.standard;
  const side = perSide ? ' on each side' : '';
  return step.range.unit === 's'
    ? `${sets} ${sets === 1 ? 'hold' : 'holds'} of ${value} s${side}, clean, in ${sessions} sessions`
    : `${sets} ${sets === 1 ? 'set' : 'sets'} of ${value} clean reps${side}, in ${sessions} sessions`;
}

/** "5–8 reps" or "10–20 s". */
export function rangeWords(step: Pick<LadderStep, 'range'>): string {
  const { min, max, unit } = step.range;
  const span = min === max ? `${min}` : `${min}–${max}`;
  return unit === 's' ? `${span} s` : `${span} reps`;
}

// ---------- an exercise's places (info sheet, spec 6.4) ----------

export interface LadderPlace {
  ladder: Ladder;
  index: number;
  /** It is an alternative of the step, not the step itself. */
  alt: boolean;
  easier: string | null;
  harder: string | null;
}

/** Every ladder the exercise is on (as a step or an alt), with the steps either side. */
export function placesOf(exerciseId: string, ladders: readonly Ladder[]): LadderPlace[] {
  const out: LadderPlace[] = [];
  for (const ladder of ladders) {
    const index = ladder.steps.findIndex((s) => stepIds(s).includes(exerciseId));
    if (index < 0) continue;
    out.push({
      ladder, index, alt: ladder.steps[index].exerciseId !== exerciseId,
      easier: ladder.steps[index - 1]?.exerciseId ?? null,
      harder: ladder.steps[index + 1]?.exerciseId ?? null,
    });
  }
  return out;
}

// ---------- picker "Ladders" scope (spec 6.3) ----------

export interface LadderPickRow {
  ladder: Ladder;
  /** What ticking it adds: the working step's exercise, or the next step's when you are ready to move up. Null if you can't do either. */
  exercise: Exercise | null;
  stepIdx: number;
  /** "Negative pull-ups · 60%" or "Not started". */
  detail: string;
  readyToMoveUp: boolean;
}

/** One row per ladder in these families (all of them for Full), advanced ones only when shown. */
export function ladderPickRows(input: {
  ladders: readonly Ladder[];
  statuses: ReadonlyMap<string, LadderStatus>;
  ctx: Pick<LadderCtx, 'exercises' | 'kit'>;
  families: ReadonlySet<CaliFamily>;
  showAdvanced: boolean;
  onlyKit: boolean;
}): LadderPickRow[] {
  const rows: LadderPickRow[] = [];
  for (const ladder of input.ladders) {
    if (!input.families.has(ladder.family)) continue;
    if (ladder.advanced && !input.showAdvanced) continue;
    const st = input.statuses.get(ladder.id);
    if (!st) continue;
    const up = st.readyToMoveUp;
    const stepIdx = up ? st.workingIdx + 1 : st.workingIdx;
    const exercise = availableExerciseOf(ladder.steps[stepIdx], input.ctx);
    if (input.onlyKit && !exercise) continue;
    const name = (input.ctx.exercises.get(ladder.steps[stepIdx].exerciseId)?.name ?? ladder.steps[stepIdx].exerciseId);
    const detail = !st.started ? `${name} · Not started` : up ? `${name} · Next step` : `${name} · ${Math.round(st.progress * 100)}%`;
    rows.push({ ladder, exercise, stepIdx, detail, readyToMoveUp: up });
  }
  return rows;
}

// ---------- prerequisites (LOGIC 4.8; they lock steps from C7) ----------

export interface PrereqStatus {
  prerequisite: Prerequisite;
  met: boolean;
}

/** Whether each prerequisite is met: a test result at or over the minimum, or a step graduated on any ladder. */
export function prereqStatuses(ladder: Ladder, ladders: readonly Ladder[], ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit'>, tests: readonly TestResult[]): PrereqStatus[] {
  const stepDone = (exerciseId: string) =>
    ladders.some((l) => {
      const i = l.steps.findIndex((s) => s.exerciseId === exerciseId);
      return i >= 0 && graduated(l, i, ctx).done;
    });
  const latest = (testId: string) => tests.find((t) => t.testId === testId)?.value;
  return ladder.prerequisites.map((p) => ({
    prerequisite: p,
    met: p.anyOf.some((a) => ('test' in a ? (latest(a.test) ?? -1) >= a.min : stepDone(a.step))),
  }));
}

// ---------- your ladder edits (spec 6.5, 12.2) ----------

/** Where an exercise of yours sits: the ladder and the step it comes after (the ladder id for "before the first step"). */
export function insertedAt(edits: LadderEdits, exerciseId: string): { ladderId: string; afterStep: string } | null {
  for (const [ladderId, e] of Object.entries(edits)) {
    const ins = e.insert.find((x) => x.exerciseId === exerciseId);
    if (ins) return { ladderId, afterStep: ins.afterStep };
  }
  return null;
}

/** Takes your exercise off whatever ladder it is on. Steps inserted after it move to its place. */
export function removeFromLadders(edits: LadderEdits, exerciseId: string): LadderEdits {
  const out: LadderEdits = {};
  for (const [ladderId, e] of Object.entries(edits)) {
    const gone = e.insert.find((x) => x.exerciseId === exerciseId);
    const insert = e.insert
      .filter((x) => x.exerciseId !== exerciseId)
      .map((x) => (gone && x.afterStep === exerciseId ? { ...x, afterStep: gone.afterStep } : x));
    if (insert.length > 0 || e.hide.length > 0) out[ladderId] = { insert, hide: e.hide };
  }
  return out;
}

/**
 * Puts your exercise on a ladder after `afterStep` (a step's exercise id, or the ladder id for first). Its range and standard
 * come from the step before it when the unit matches (reps or seconds); otherwise from your rep range, 3 sets at the top of it.
 * Anything already inserted at that spot comes after it. It is taken off any other ladder first: one place per exercise.
 */
export function putOnLadder(
  edits: LadderEdits,
  ladder: Ladder,
  afterStep: string,
  exercise: Pick<Exercise, 'id' | 'measure' | 'repMin' | 'repMax' | 'unilateral'>,
): LadderEdits {
  const base = removeFromLadders(edits, exercise.id);
  const unit: 'reps' | 's' = exercise.measure === 'time_s' ? 's' : 'reps';
  const before = ladder.steps.find((s) => s.exerciseId === afterStep) ?? (afterStep === ladder.id ? ladder.steps[0] : undefined);
  const range = before && before.range.unit === unit ? before.range : { min: exercise.repMin, max: exercise.repMax, unit };
  const standard = before && before.range.unit === unit
    ? { ...before.standard, ...(exercise.unilateral ? { perSide: true } : {}) }
    : { sets: 3, value: range.max, sessions: 2, ...(exercise.unilateral ? { perSide: true } : {}) };
  const e = base[ladder.id] ?? { insert: [], hide: [] };
  const insert = e.insert.map((x) => (x.afterStep === afterStep ? { ...x, afterStep: exercise.id } : x));
  return { ...base, [ladder.id]: { insert: [...insert, { exerciseId: exercise.id, afterStep, range, standard }], hide: e.hide } };
}

/** Your edits without steps whose exercise no longer exists (a deleted custom exercise). */
export function liveEdits(edits: LadderEdits | undefined, exists: (id: string) => boolean): LadderEdits {
  let out: LadderEdits = edits ?? {};
  for (const e of Object.values(edits ?? {})) for (const x of e.insert) if (!exists(x.exerciseId)) out = removeFromLadders(out, x.exerciseId);
  return out;
}

// ---------- the current step's recent sessions (spec 12.2) ----------

/** The last `n` sessions of a step, oldest first: "12 Dec · 10, 9, 8". Working sets only; per-side sets as "8/7". */
export function recentStepSessions(step: LadderStep, ctx: Pick<LadderCtx, 'history' | 'today'>, n = 3): { date: IsoDate; values: string[] }[] {
  return stepSessions(step, ctx.history)
    .filter((s) => s.date <= ctx.today)
    .slice(-n)
    .map((s) => {
      const v = (x: { reps: number | null; seconds?: number | null }) => (step.range.unit === 's' ? `${x.seconds ?? 0} s` : `${x.reps ?? 0}`);
      const values: string[] = [];
      const sets = s.sets.map((x) => x.set);
      for (let i = 0; i < sets.length; i++) {
        const a = sets[i];
        const b = sets[i + 1];
        if (a.side === 'l' && b?.side === 'r') {
          values.push(`${v(a)}/${v(b)}`);
          i++;
        } else values.push(v(a));
      }
      return { date: s.date, values };
    });
}

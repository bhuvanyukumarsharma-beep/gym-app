// Plans (docs/calisthenics/LOGIC.md 10, SPEC 14). Pure: a plan is a template plus your goal, days, minutes and level. This file
// makes one, knows its rotation, blocks and breaks, and prescribes one slot; planSession.ts resolves a whole session.
import { addDays, daysBetween, weekStartMonday } from '../chart';
import type { GymProfile } from '../loads';
import {
  CALI_BLOCK_THIS_WEEK_UNTIL, CALI_BLOCK_WEEKS, CALI_DELOAD_WEEK, CALI_LONG_BREAK_DAYS, CALI_MAX_SLOT_SETS, CALI_PULL_KIT, CALI_SETUP_S_PER_SLOT,
  CALI_SKILL_REST_MIN_S, CALI_TOP_UP_SPARE_MIN, CALI_TRIM_MIN_SETS, CALI_WARMUP_MIN, CALI_WELCOME_BACK_DAYS,
} from './constants';
import type { CaliHistory } from './history';
import { placeOf } from './ladderEdits';
import { availableExerciseOf, lastLadderSession, trainedSessions, workingStep, type LadderCtx } from './ladders';
import { prescribe, prescribeOwnRange, type Prescription } from './prescribe';
import type {
  CaliFocus, Exercise, Goal, IsoDate, IsoDateTime, KitState, Ladder, MuscleId, PainMark, Plan, PlanTemplate, PrereqOverrides, Session, TemplateSession,
  TemplateSlot, TrainingLevel, TrainingMode,
} from '@/types';

export type Templates = ReadonlyMap<string, PlanTemplate>;
export type Goals = ReadonlyMap<string, Goal>;

/** Everything a plan session is worked out from, gathered by the repo. */
export interface PlanEnv {
  ctx: LadderCtx;
  /** The effective ladders (with your edits). */
  ladders: readonly Ladder[];
  gym: GymProfile;
  pain: readonly PainMark[];
  bodyweightKg: number | null;
  templates: Templates;
  goals: Goals;
  prereqOverrides: PrereqOverrides;
  muscleLabel?: (id: MuscleId) => string;
}

// ---------- making a plan ----------

/** Which template a goal, a number of days and your kit give (LOGIC 10.1). */
export function pickTemplate(goal: Goal, days: number, kit: Pick<KitState, 'items'>, mode: TrainingMode): string {
  const forDays = goal.templates[String(days) as keyof Goal['templates']];
  if (forDays === 'conditioning') return forDays;
  if (!CALI_PULL_KIT.some((id) => kit.items.includes(id))) return 'home_no_bar';
  if (mode === 'both' && days === 2) return 'hybrid2';
  return forDays;
}

const SPREAD: Readonly<Record<number, number[]>> = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
/** Days spread across the week, 1 = Monday (SPEC 3.2 step 5). */
export const spreadDays = (days: number): number[] => [...(SPREAD[days] ?? [])];

/** The Monday a block starts: this week's up to Wednesday, else next week's. */
export function blockStartFor(today: IsoDate): IsoDate {
  const monday = weekStartMonday(today);
  return daysBetween(monday, today) < CALI_BLOCK_THIS_WEEK_UNTIL ? monday : addDays(monday, 7);
}

/** "My first pull-up, 5 days": a template that fits several day counts is named after yours. */
export const planName = (t: PlanTemplate, days: number): string => (t.days.length > 1 ? t.name.replace(/, \d days$/, `, ${days} days`) : t.name);

export interface GeneratePlanInput {
  id: string;
  goal: Goal;
  days: number;
  minutes: number;
  preferredDays: number[];
  level: TrainingLevel;
  kit: Pick<KitState, 'items'>;
  mode: TrainingMode;
  templates: Templates;
  /** A template you chose yourself; otherwise the goal picks it. */
  templateId?: string;
  /** Short skill practice on the days between (SPEC 14.6); only with a goal that has a skill. */
  skillPractice?: boolean;
  today: IsoDate;
  now: IsoDateTime;
}

export function generatePlan(i: GeneratePlanInput): Plan {
  const templateId = i.templateId ?? pickTemplate(i.goal, i.days, i.kit, i.mode);
  return {
    id: i.id,
    name: planName(i.templates.get(templateId)!, i.days),
    goalId: i.goal.id,
    templateId,
    daysPerWeek: i.days,
    minutes: i.minutes,
    level: i.level,
    preferredDays: [...i.preferredDays].sort((a, b) => a - b),
    status: 'active',
    createdAt: i.now,
    updatedAt: i.now,
    blockNumber: 1,
    blockStartedOn: blockStartFor(i.today),
    skillPractice: i.skillPractice === true && i.goal.skillLadder != null,
  };
}

// ---------- sessions and rotation ----------

const GOAL_SKILL_SLOT: TemplateSlot = { key: 'S', role: 'skill', goalSkill: true, optional: true, sets: { beginner: 3, intermediate: 4, advanced: 5 }, restS: CALI_SKILL_REST_MIN_S };

/** The order sessions come in. */
export function planRotation(plan: Plan, templates: Templates): string[] {
  return plan.customRotation ?? templates.get(plan.templateId)?.rotation ?? [];
}

/** The plan's sessions, in rotation order. Your own edits replace the template's (C4b). */
export function planSessions(plan: Plan, templates: Templates, goals: Goals): TemplateSession[] {
  const t = templates.get(plan.templateId);
  let list = plan.customSessions ?? [...(t?.sessions ?? []), ...((t?.extends && templates.get(t.extends)?.sessions) || [])];
  // The no-bar template has no skill slot: a goal with a skill gets the standard one (decision C4a).
  if (!plan.customSessions && plan.templateId === 'home_no_bar' && goals.get(plan.goalId)?.skillLadder) list = list.map((s) => ({ ...s, slots: [GOAL_SKILL_SLOT, ...s.slots] }));
  const order = [...new Set(planRotation(plan, templates))];
  return order.map((key) => list.find((s) => s.key === key)).filter((s): s is TemplateSession => !!s);
}

/** The plan as its template gives it, without your edits. */
export const asTemplate = (plan: Plan): Plan => {
  const { customSessions: _s, customRotation: _r, ...rest } = plan;
  return rest;
};
/**
 * Did you change this session's exercises? Only then do your own sets and rest apply as they are. A session you only renamed, or
 * that was copied along with another one, still follows the template's rules: goal extras and fitting your minutes.
 */
export function isEditedSession(plan: Plan, key: string, env: Pick<PlanEnv, 'templates' | 'goals'>): boolean {
  if (!plan.customSessions) return false;
  const slots = (list: readonly TemplateSession[]) => JSON.stringify(list.find((s) => s.key === key)?.slots ?? null);
  return slots(plan.customSessions) !== slots(planSessions(asTemplate(plan), env.templates, env.goals));
}

/**
 * Skill practice (SPEC 14.6): a small session beside the plan. It has its own key, not the template's 'SK', which the five-day
 * plan's skill day already uses, so doing it never moves the plan on.
 */
export const SKILL_PRACTICE_KEY = 'addon:SK';
const SKILL_PRACTICE_TEMPLATE = 'skill_addon';
export function skillPracticeSession(plan: Pick<Plan, 'skillPractice'>, templates: Templates): TemplateSession | null {
  const s = plan.skillPractice ? templates.get(SKILL_PRACTICE_TEMPLATE)?.sessions[0] : undefined;
  return s ? { ...s, key: SKILL_PRACTICE_KEY } : null;
}

/** Finished workouts of the plan's own sessions, oldest first: not tests, greasing the groove or skill practice. */
const planDone = (plan: Pick<Plan, 'id'>, sessions: readonly Session[]): Session[] =>
  sessions
    .filter((s) => s.planId === plan.id && s.planSessionKey && s.planSessionKey !== SKILL_PRACTICE_KEY && s.status === 'finished' && s.caliFocus !== 'test' && s.caliFocus !== 'gtg')
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

/**
 * Next up (LOGIC 10.5): the session after the last finished plan session in the rotation, however long ago that was. Walks the
 * history, so a rotation that repeats a session (A, A, B) keeps its place.
 */
export function nextUp(plan: Pick<Plan, 'id'>, rotation: readonly string[], sessions: readonly Session[]): string {
  let pos = 0;
  for (const s of planDone(plan, sessions)) {
    for (let i = 0; i < rotation.length; i++) {
      if (rotation[(pos + i) % rotation.length] !== s.planSessionKey) continue;
      pos = (pos + i + 1) % rotation.length;
      break;
    }
  }
  return rotation[pos] ?? '';
}

/** When each session was last done, by key ("Last done" in Other session). */
export function lastDone(plan: Pick<Plan, 'id'>, sessions: readonly Session[]): Map<string, IsoDate> {
  return new Map(planDone(plan, sessions).map((s) => [s.planSessionKey!, s.startedAt.slice(0, 10) as IsoDate]));
}

/** Offer skill practice today: not one of your days, and no plan session or practice done yet today. */
export function skillPracticeDue(plan: Pick<Plan, 'id' | 'skillPractice' | 'preferredDays'>, sessions: readonly Session[], today: IsoDate): boolean {
  if (!plan.skillPractice || plan.preferredDays.includes(daysBetween(weekStartMonday(today), today) + 1)) return false;
  return !sessions.some((s) => s.planId === plan.id && s.planSessionKey && s.status === 'finished' && s.startedAt.slice(0, 10) === today);
}

// ---------- blocks and breaks ----------

/** The week of the block (LOGIC 10.6), counted in Monday weeks. Before the block starts it is week 1; past week 4 the block is over. */
export function blockWeek(plan: Pick<Plan, 'blockStartedOn'>, today: IsoDate): number {
  return Math.max(1, Math.floor(daysBetween(plan.blockStartedOn, today) / 7) + 1);
}
export const isDeloadWeek = (plan: Pick<Plan, 'blockStartedOn'>, today: IsoDate): boolean => blockWeek(plan, today) === CALI_DELOAD_WEEK;
/** Week 4 has passed and no new block was started: normal training goes on, and "Start block 2" is offered. */
export const blockOver = (plan: Pick<Plan, 'blockStartedOn'>, today: IsoDate): boolean => blockWeek(plan, today) > CALI_BLOCK_WEEKS;

/** "Week 2 of 4", "Deload week" or, when the block has ended, "Between blocks" (SPEC 4.2, 7.1). */
export function planStatusLine(v: { week: number; deload: boolean }): string {
  if (v.week > CALI_BLOCK_WEEKS) return v.deload ? 'Deload week' : 'Between blocks';
  const week = `Week ${v.week} of ${CALI_BLOCK_WEEKS}`;
  return v.deload ? (v.week === CALI_DELOAD_WEEK ? 'Deload week' : `${week} · Deload week`) : week;
}

export type Break = 'short' | 'long' | null;
/** How long since your last calisthenics workout (LOGIC 10.7): 'short' from 10 days, 'long' from 28. Null with no workout yet. Easy GTG sets don't count. */
export function breakSince(history: Pick<CaliHistory, 'sessions'>, today: IsoDate): Break {
  const last = history.sessions.filter((s) => s.day === 'cali' && s.caliFocus !== 'gtg').map((s) => s.startedAt.slice(0, 10)).sort().pop();
  if (!last) return null;
  const gap = daysBetween(last as IsoDate, today);
  return gap >= CALI_LONG_BREAK_DAYS ? 'long' : gap >= CALI_WELCOME_BACK_DAYS ? 'short' : null;
}

export interface WeekDay {
  date: IsoDate;
  preferred: boolean;
  today: boolean;
  done: { key: string; focus: CaliFocus | undefined }[];
}
/** This week, Monday to Sunday: your days, today, and the plan sessions you finished. */
export function weekStrip(plan: Pick<Plan, 'id' | 'preferredDays'>, sessions: readonly Session[], today: IsoDate): { days: WeekDay[]; done: number } {
  const monday = weekStartMonday(today);
  const finished = planDone(plan, sessions);
  const days = Array.from({ length: 7 }, (_, i): WeekDay => {
    const date = addDays(monday, i);
    return {
      date,
      preferred: plan.preferredDays.includes(i + 1),
      today: date === today,
      done: finished.filter((s) => s.startedAt.slice(0, 10) === date).map((s) => ({ key: s.planSessionKey!, focus: s.caliFocus })),
    };
  });
  return { days, done: days.reduce((n, d) => n + d.done.length, 0) };
}

// ---------- one slot's prescription ----------

export interface RxOpts {
  level: TrainingLevel;
  rangeBias: Goal['rangeBias'];
  deload: boolean;
  back: Break;
}
export interface SlotSpec {
  exercise: Exercise;
  /** The ladder the slot uses; an exercise can sit on two. Null for an exercise on no ladder. */
  ladderId: string | null;
  sets: number;
  restS: number;
  hold?: boolean;
}

/** Where an exercise sits, looking on this ladder first: chest-to-bar pull-ups are on the pull-up and the muscle-up ladder. */
export function placeOn(exerciseId: string, ladders: readonly Ladder[], ladderId: string | null | undefined) {
  const first = ladderId ? ladders.filter((l) => l.id === ladderId) : [];
  return (first.length > 0 ? placeOf(exerciseId, first) : null) ?? placeOf(exerciseId, ladders);
}

/**
 * The step a ladder gives you today: your working step, or the nearest easier one you have kit for. A ladder you haven't started
 * may begin a little higher, on an early step you can do (no box for pike holds: start with wall walks).
 */
export function usableStep(ladder: Ladder, ctx: LadderCtx): { idx: number; exercise: Exercise } | null {
  const { idx, source } = workingStep(ladder, ctx);
  const early = (i: number) => ladder.steps[i].stage === 'foundation' || ladder.steps[i].stage === 'beginner';
  const order: number[] = [];
  for (let i = idx; i >= 0; i--) order.push(i);
  if (source === 'none') for (let i = idx + 1; i < ladder.steps.length && early(i); i++) order.push(i);
  for (const i of order) {
    const exercise = availableExerciseOf(ladder.steps[i], ctx);
    if (exercise) return { idx: i, exercise };
  }
  return null;
}

/**
 * The prescription for a plan exercise. The same call serves the plan screen, the start of a workout and every refresh while it
 * is open, so an exercise the rules moved you onto keeps the reason: "You hit 3 × 15 clean…", or the step down for now.
 */
export function prescribeSlot(env: PlanEnv, spec: SlotSpec, o: RxOpts): Prescription | null {
  const { exercise } = spec;
  const place = placeOn(exercise.id, env.ladders, spec.ladderId);
  const input = {
    ladders: place ? [place.ladder, ...env.ladders] : env.ladders,
    ctx: env.ctx, level: o.level, rangeBias: o.rangeBias, deload: o.deload, comingBack: o.back != null, pain: env.pain, gym: env.gym, bodyweightKg: env.bodyweightKg,
    slot: { sets: spec.sets, restS: spec.restS },
    ...(spec.hold ? { hold: true } : {}),
    ...(env.muscleLabel ? { muscleLabel: env.muscleLabel } : {}),
  };
  if (!place) return prescribeOwnRange({ ...input, exercise });
  const own = prescribe({ ...input, exercise });
  const working = spec.hold ? null : usableStep(place.ladder, env.ctx)?.exercise;
  if (!working || working.id === exercise.id) return own;
  const from = prescribe({ ...input, exercise: working });
  if (from?.exerciseId !== exercise.id) return own;
  // Stepped down: the target on the easier step. Moved up: the new step's own target, with the reason you are on it.
  if (from.ruleId === 'C4') return { ...from, last: [] };
  return own?.exerciseId === exercise.id ? { ...own, why: [...from.why, ...own.why] } : own;
}

/** "New step" or "Easier step" against the hardest step of your last session on this ladder (SPEC 14.7). Null when it is the same, or the first time. */
export function stepChange(ladder: Ladder, idx: number, ctx: Pick<LadderCtx, 'history'>): 'up' | 'down' | null {
  const last = lastLadderSession(ladder, ctx.history);
  if (!last) return null;
  for (let i = ladder.steps.length - 1; i >= 0; i--) {
    if (trainedSessions(ladder.steps[i], ctx.history).some((s) => s.sessionId === last.sessionId)) return idx > i ? 'up' : idx < i ? 'down' : null;
  }
  return null;
}

// ---------- time (LOGIC 10.4) ----------

export interface TimedSlot {
  key: string;
  role: TemplateSlot['role'];
  sets: number;
  restS: number;
  /** Seconds of work in one set, both sides together. */
  workS: number;
  pair?: string;
  optional?: boolean;
  /** Filled from the goal's own skill: never cut for time. */
  goalSkill?: boolean;
}

function sessionSeconds(slots: readonly TimedSlot[]): number {
  const groups = new Map<string, TimedSlot[]>();
  for (const s of slots) groups.set(s.pair ?? `#${s.key}`, [...(groups.get(s.pair ?? `#${s.key}`) ?? []), s]);
  let total = CALI_WARMUP_MIN * 60 + slots.length * CALI_SETUP_S_PER_SLOT;
  for (const g of groups.values()) {
    for (let round = 0; round < Math.max(...g.map((s) => s.sets)); round++) {
      const on = g.filter((s) => s.sets > round);
      total += on.reduce((n, s) => n + s.workS, 0) + Math.max(...on.map((s) => s.restS));
    }
  }
  return total;
}
/** Minutes for these exercises with the warm-up: a pair's round is both sets plus the longer rest. */
export const estimateMinutes = (slots: readonly TimedSlot[]): number => Math.round(sessionSeconds(slots) / 60);

/**
 * Fits a session into your minutes, in this order until it fits: leave out optional exercises (last first), take accessory and
 * core to 2 sets, then strength to 2 sets, then a circuit to 2 rounds, then leave out a skill that isn't your goal. With over 10 minutes to spare,
 * intermediate and advanced get one more set on each strength exercise, once, if that still fits.
 */
export function trimToMinutes<S extends TimedSlot>(input: readonly S[], minutes: number, level: TrainingLevel): { slots: S[]; dropped: string[] } {
  const limit = minutes * 60;
  let slots = [...input];
  const dropped: string[] = [];
  const over = () => sessionSeconds(slots) > limit;
  const dropWhere = (test: (s: S) => boolean) => {
    for (const s of [...slots].reverse()) {
      if (!over() || slots.length === 1 || !test(s)) continue;
      slots = slots.filter((x) => x !== s);
      dropped.push(s.key);
    }
  };
  dropWhere((s) => !!s.optional && !s.goalSkill);
  for (const roles of [['accessory', 'core'], ['strength'], ['conditioning']]) {
    const cut = (s: S) => roles.includes(s.role) && s.sets > CALI_TRIM_MIN_SETS;
    while (over() && slots.some(cut)) slots = slots.map((s) => (cut(s) ? { ...s, sets: s.sets - 1 } : s));
  }
  dropWhere((s) => s.role === 'skill' && !s.goalSkill);

  if (level !== 'beginner' && limit - sessionSeconds(input) > CALI_TOP_UP_SPARE_MIN * 60) {
    const more = slots.map((s) => (s.role === 'strength' && s.sets < CALI_MAX_SLOT_SETS ? { ...s, sets: s.sets + 1 } : s));
    if (sessionSeconds(more) <= limit) slots = more;
  }
  return { slots, dropped };
}

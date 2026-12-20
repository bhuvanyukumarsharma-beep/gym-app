// Resolving a plan session (docs/calisthenics/LOGIC.md 10.2–10.4): each slot's exercise and target today, what was left out and
// why, and about how long it takes. Pure; done on the plan screen and again every time a session starts.
import { CALI_MAX_SLOT_SETS, CALI_PUSH_SKILL_LADDERS, CALI_SECONDS_PER_REP, CALI_SKILL_REST_MIN_S, CALI_WARMUP_MIN } from './constants';
import { exercisePhrase } from './format';
import { fitFormatPlan, formatPlanToday, prescribeTimed, templateFormatPlan, timedSets } from './formats';
import { isAvailable, missingKit, needsText } from './kit';
import { placeOf } from './ladderEdits';
import { prereqStatuses } from './ladderView';
import { availableExerciseOf, workingStep } from './ladders';
import {
  SKILL_PRACTICE_KEY, estimateMinutes, isEditedSession, planSessions, prescribeSlot, skillPracticeSession, stepChange, trimToMinutes, usableStep, type Break, type PlanEnv, type RxOpts, type TimedSlot,
} from './plan';
import type { Prescription } from './prescribe';
import { isTimed, scheduleSeconds, type IntervalSlot, type TimedFormat } from './schedule';
import type { CaliFocus, Exercise, FormatPlan, Goal, KitItemId, Ladder, Plan, SessionFormat, TemplateSession, TemplateSlot, TrainingLevel } from '@/types';

export interface ResolvedSlot {
  key: string;
  role: TemplateSlot['role'];
  exerciseId: string;
  ladderId: string | null;
  stepIdx: number | null;
  /** Sets in a normal week; a deload or a break lowers `prescription.sets`. */
  sets: number;
  restS: number;
  pair?: string;
  optional?: boolean;
  goalSkill?: boolean;
  hold?: boolean;
  prescription: Prescription;
  stepChange: 'up' | 'down' | null;
  /** "Dip ladder needs dip bars: using pike push-ups instead." */
  note?: string;
}
export interface DroppedSlot {
  key: string;
  kind: 'kit' | 'prereq' | 'duplicate' | 'first_step' | 'time';
  reason: string;
}
export interface ResolvedSession {
  key: string;
  name: string;
  focus: CaliFocus;
  format: SessionFormat;
  /** A circuit's rounds, or an EMOM's or AMRAP's minutes, today. */
  formatPlan?: FormatPlan;
  slots: ResolvedSlot[];
  dropped: DroppedSlot[];
  minutes: number;
  /** Longer than your minutes even after trimming: the app says "About N min". */
  over: boolean;
  /** You edited its exercises: your sets and rest are kept as they are, and nothing is cut to fit your minutes. */
  edited?: true;
}
export interface ResolveOpts {
  deload?: boolean;
  back?: Break;
  /** false: don't trim to your minutes. */
  fit?: boolean;
}

/** Seconds of work in one set of this prescription, both sides. */
export const workSeconds = (p: Pick<Prescription, 'targets' | 'unit' | 'perSide'>): number =>
  (p.targets.reduce((a, b) => a + b, 0) / Math.max(1, p.targets.length)) * (p.unit === 'reps' ? CALI_SECONDS_PER_REP : 1) * (p.perSide ? 2 : 1);

const and = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** "Dip ladder needs dip bars" */
function kitReason(name: string, ex: Exercise | undefined, env: PlanEnv): string {
  const label = env.ctx.kitLabel ?? ((id: KitItemId) => id.replace(/_/g, ' '));
  if (ex?.loadType === 'band' && isAvailable(ex, env.ctx.kit)) return `${name} needs a band`;
  return `${name} ${(ex && lowerFirst(needsText(missingKit(ex, env.ctx.kit), label))) || 'needs equipment you have not ticked'}`;
}

const canDo = (ex: Exercise, env: PlanEnv): boolean => isAvailable(ex, env.ctx.kit) && !(ex.loadType === 'band' && env.ctx.kit.bands.length === 0);

/** Why the goal's skill isn't in the plan yet, or null when you can train it: prerequisites met, unlocked by you, or already trained. */
export function skillLock(ladder: Ladder, env: Pick<PlanEnv, 'ctx' | 'ladders' | 'prereqOverrides'>): string | null {
  if (env.prereqOverrides[ladder.id] || ['override', 'recent', 'ever'].includes(workingStep(ladder, env.ctx).source)) return null;
  const missing = prereqStatuses(ladder, env.ladders, env.ctx, env.ctx.history.tests).filter((p) => !p.met && !p.prerequisite.fromStep);
  return missing.length === 0 ? null : `${ladder.name.replace(/ ladder$/, '')} starts once you can do ${and(missing.map((p) => lowerFirst(p.prerequisite.label)))}.`;
}

/** The skill ladder a goalSkill slot uses in this session, or null when the slot isn't for this goal. */
function goalSkillFor(plan: Plan, session: TemplateSession, goal: Goal | undefined): string | null {
  const skill = goal?.skillLadder ?? null;
  if (session.key === SKILL_PRACTICE_KEY) return skill;
  if (plan.templateId === 'ppl6' && skill) return CALI_PUSH_SKILL_LADDERS.includes(skill) === (session.focus === 'push') ? skill : null;
  return skill ?? (plan.templateId === 'ul4_plus_skill' && session.focus === 'skill' ? 'handstand_ladder' : null);
}

/** A circuit, EMOM, AMRAP or Tabata session's format and normal size; null for an ordinary session. */
function timedFormat(session: TemplateSession, level: TrainingLevel): { type: TimedFormat; plan: FormatPlan } | null {
  const f = session.format;
  return f && isTimed(f.type) ? { type: f.type, plan: templateFormatPlan(f, level) } : null;
}

type Filled = Omit<ResolvedSlot, 'prescription' | 'stepChange'> & TimedSlot;

/** Fills a session's slots one by one, using each exercise once, and keeps the reason for every slot it leaves out. */
class SlotFiller {
  readonly filled: Filled[] = [];
  readonly dropped: DroppedSlot[] = [];
  private readonly used = new Set<string>();
  /** The first reason this slot could not be filled as written. */
  private why: Omit<DroppedSlot, 'key'> | null = null;

  constructor(
    private readonly plan: Plan,
    private readonly session: TemplateSession,
    private readonly env: PlanEnv,
    private readonly rx: RxOpts,
    private readonly goal: Goal | undefined,
    private readonly edited: boolean,
  ) {}

  private ladder(id: string | null | undefined): Ladder | undefined {
    return id ? this.env.ladders.find((l) => l.id === id) : undefined;
  }
  private fail(kind: DroppedSlot['kind'], reason: string): false {
    this.why ??= { kind, reason };
    return false;
  }
  /** "Dip ladder needs dip bars: using pike push-ups instead." when an earlier choice failed for equipment. */
  private insteadNote(ex: Exercise): string | undefined {
    return this.why?.kind === 'kit' ? `${this.why.reason.slice(0, -1)}: using ${exercisePhrase(ex)} instead.` : undefined;
  }

  private sets(slot: TemplateSlot, ladderId: string | null, hold: boolean): number {
    const { level, rangeBias } = this.rx;
    const format = timedFormat(this.session, level);
    if (format) return timedSets(format.type, format.plan, 0, this.session.slots.length);
    const base = slot.sets[level];
    if (this.edited) return base;
    const more = (slot.role === 'strength' && rangeBias === 'high' && level !== 'beginner' ? 1 : 0) + (ladderId && !hold && this.goal?.emphasis.includes(ladderId) ? 1 : 0);
    return Math.max(base, Math.min(CALI_MAX_SLOT_SETS, base + more));
  }

  /**
   * Puts an exercise in the slot, on the step its ladder's rules name: up after graduating, down for now after two low sessions.
   * A deload keeps the same exercises as a normal week; the first session back never changes a step.
   */
  private put(slot: TemplateSlot, start: Exercise, ladderId: string | null, hold: boolean, extra: Partial<Filled> = {}): boolean {
    const { env } = this;
    const sets = this.sets(slot, ladderId, hold);
    const restS = slot.role === 'skill' && !this.edited ? Math.max(slot.restS, CALI_SKILL_REST_MIN_S) : slot.restS;
    const steer: RxOpts = { ...this.rx, deload: false };
    let exercise = start;
    let keep = hold;
    for (let hop = 0; !keep; hop++) {
      const to = prescribeSlot(env, { exercise, ladderId, sets, restS }, steer)?.exerciseId;
      const next = to && to !== exercise.id ? env.ctx.exercises.get(to) : undefined;
      if (!next) break;
      exercise = next;
      keep = hop === 2; // the rules disagree with each other: stay here
    }
    if (this.used.has(exercise.id)) return this.fail('duplicate', `Already in this session: ${exercisePhrase(exercise)}.`);
    const p = prescribeSlot(env, { exercise, ladderId, sets, restS, hold: keep }, { ...steer, back: null });
    if (!p) return false;
    this.used.add(exercise.id);
    this.filled.push({
      key: slot.key, role: slot.role, exerciseId: exercise.id, ladderId: p.ladderId, stepIdx: p.stepIdx, sets, restS, workS: workSeconds(p),
      ...(slot.pair ? { pair: slot.pair } : {}), ...(slot.optional ? { optional: true } : {}), ...(keep ? { hold: true } : {}), ...extra,
    });
    return true;
  }

  private putLadder(slot: TemplateSlot, ladder: Ladder, goalSkill = false): boolean {
    const { ctx } = this.env;
    let step = usableStep(ladder, ctx);
    if (!step) return this.fail('kit', `${kitReason(ladder.name, ctx.exercises.get(ladder.steps[workingStep(ladder, ctx).idx]?.exerciseId), this.env)}.`);
    let note = this.insteadNote(step.exercise);
    if (this.rx.back === 'long' && ladder.kind === 'skill') {
      for (let i = step.idx - 1; i >= 0; i--) {
        const exercise = availableExerciseOf(ladder.steps[i], ctx);
        if (!exercise) continue;
        step = { idx: i, exercise };
        note = 'One step easier after your break.';
        break;
      }
    }
    return this.put(slot, step.exercise, ladder.id, false, { ...(goalSkill ? { goalSkill: true } : {}), ...(note ? { note } : {}) });
  }

  private putFixed(slot: TemplateSlot, id: string): boolean {
    const ex = this.env.ctx.exercises.get(id);
    if (!ex || !canDo(ex, this.env)) return this.fail('kit', `${kitReason(ex?.name ?? id, ex, this.env)}.`);
    const place = placeOf(ex.id, this.env.ladders);
    const note = this.insteadNote(ex);
    return this.put(slot, ex, place?.ladder.id ?? null, place != null, note ? { note } : {});
  }

  private putSupport(slot: TemplateSlot, ladder: Ladder, offset: number): boolean {
    const { ctx } = this.env;
    const step = usableStep(ladder, ctx);
    if (!step) return this.fail('kit', `${kitReason(ladder.name, ctx.exercises.get(ladder.steps[0].exerciseId), this.env)}.`);
    for (let i = step.idx + offset; i >= 0; i--) {
      const ex = availableExerciseOf(ladder.steps[i], ctx);
      if (ex && !this.used.has(ex.id)) return this.put(slot, ex, ladder.id, true);
    }
    return this.fail('first_step', `You are on the first step of the ${lowerFirst(ladder.name)}, so there is no easier one yet.`);
  }

  fill(slot: TemplateSlot): void {
    this.why = null;
    const wantsSkill = slot.goalSkill || slot.support?.ladder === '@goalSkill';
    const skill = wantsSkill ? this.ladder(goalSkillFor(this.plan, this.session, this.goal)) : undefined;
    if (wantsSkill && !skill) return; // not for this goal: nothing to explain
    const lock = skill ? skillLock(skill, this.env) : null;
    if (lock) {
      this.dropped.push({ key: slot.key, kind: 'prereq', reason: lock });
      return;
    }
    const emphasised = (l: Ladder) => (this.goal?.emphasis.includes(l.id) ? 0 : 1);
    const listed = (slot.choose ?? []).map((id) => this.ladder(id)).filter((l): l is Ladder => !!l).sort((a, b) => emphasised(a) - emphasised(b));
    const support = slot.support ? skill ?? this.ladder(slot.support.ladder) : undefined;
    const done =
      (slot.goalSkill && skill ? this.putLadder(slot, skill, this.goal?.skillLadder === skill.id) : false) ||
      (support && slot.support ? this.putSupport(slot, support, slot.support.offset) : false) ||
      listed.some((l) => this.putLadder(slot, l)) ||
      [...(slot.exercise ? [slot.exercise] : []), ...(slot.fallback ?? [])].some((id) => this.putFixed(slot, id));
    if (!done) this.dropped.push({ key: slot.key, ...(this.why ?? { kind: 'kit', reason: 'Needs equipment you have not ticked.' }) });
  }
}

/** One plan session today. */
export function resolveSession(plan: Plan, sessionKey: string, env: PlanEnv, opts: ResolveOpts = {}): ResolvedSession {
  const practice = sessionKey === SKILL_PRACTICE_KEY;
  const session = practice ? skillPracticeSession(plan, env.templates) : planSessions(plan, env.templates, env.goals).find((s) => s.key === sessionKey);
  if (!session) throw new Error(`This plan has no session "${sessionKey}"`);
  const goal = env.goals.get(plan.goalId);
  const level = plan.level ?? 'beginner';
  const rx: RxOpts = { level, rangeBias: goal?.rangeBias ?? 'mid', deload: opts.deload ?? false, back: opts.back ?? null };

  const edited = !practice && isEditedSession(plan, sessionKey, env);
  const filler = new SlotFiller(plan, session, env, rx, goal, edited);
  for (const slot of session.slots) filler.fill(slot);
  const { filled, dropped } = filler;

  const format = timedFormat(session, level);
  if (format) return timedSession(session, format, filler, { plan, env, rx, edited, fit: opts.fit !== false && !edited });

  const fit = opts.fit === false || edited || practice ? { slots: filled, dropped: [] as string[] } : trimToMinutes(filled, plan.minutes, level);
  for (const key of fit.dropped) {
    const ex = env.ctx.exercises.get(filled.find((x) => x.key === key)!.exerciseId)!;
    dropped.push({ key, kind: 'time', reason: `Left out to fit ${plan.minutes} minutes: ${exercisePhrase(ex)}.` });
  }

  const inPair = (letter: string) => fit.slots.filter((s) => s.pair === letter).length > 1;
  const slots = fit.slots.map(({ workS: _workS, pair, ...s }): ResolvedSlot => {
    const ladder = env.ladders.find((l) => l.id === s.ladderId);
    return {
      ...s,
      ...(pair && inPair(pair) ? { pair } : {}),
      prescription: prescribeSlot(env, { exercise: env.ctx.exercises.get(s.exerciseId)!, ladderId: s.ladderId, sets: s.sets, restS: s.restS, hold: s.hold }, rx)!,
      stepChange: ladder && s.stepIdx != null && !s.hold ? stepChange(ladder, s.stepIdx, env.ctx) : null,
    };
  });
  const minutes = estimateMinutes(slots.map(timed));
  return {
    key: session.key,
    name: session.name,
    focus: session.focus,
    format: session.format?.type ?? (slots.some((s) => s.pair) ? 'pairs' : 'straight'),
    slots,
    dropped,
    minutes,
    over: !practice && minutes > plan.minutes,
    ...(edited ? { edited: true as const } : {}),
  };
}

/** A circuit, EMOM, AMRAP or Tabata (LOGIC 10.10): the same exercises, with the size and the targets of the format. */
function timedSession(
  session: TemplateSession,
  { type, plan: normal }: { type: TimedFormat; plan: FormatPlan },
  { filled, dropped }: SlotFiller,
  { plan, env, rx, edited, fit }: { plan: Plan; env: PlanEnv; rx: RxOpts; edited: boolean; fit: boolean },
): ResolvedSession {
  const toSlots = (list: readonly { key: string; restS: number; workS: number }[]): IntervalSlot[] => list.map((s) => ({ key: s.key, label: '', restS: s.restS, workS: s.workS }));
  const size = fit ? fitFormatPlan(type, normal, toSlots(filled), plan.minutes) : normal;
  const formatPlan = formatPlanToday(size, rx);
  const slots = filled.map(({ workS: _workS, pair: _pair, ...s }, index): ResolvedSlot => {
    const ladder = env.ladders.find((l) => l.id === s.ladderId);
    const spec = { exercise: env.ctx.exercises.get(s.exerciseId)!, ladderId: s.ladderId, sets: s.sets, restS: s.restS };
    return {
      ...s,
      sets: timedSets(type, size, index, filled.length),
      prescription: prescribeTimed(env, spec, rx, { format: type, plan: formatPlan, index, count: filled.length })!,
      stepChange: ladder && s.stepIdx != null && !s.hold ? stepChange(ladder, s.stepIdx, env.ctx) : null,
    };
  });
  const seconds = scheduleSeconds(type, { ...formatPlan, slots: toSlots(slots.map((s) => ({ key: s.key, restS: s.restS, workS: workSeconds(s.prescription) }))) });
  const minutes = CALI_WARMUP_MIN + Math.round(seconds / 60);
  return { key: session.key, name: session.name, focus: session.focus, format: type, formatPlan, slots, dropped, minutes, over: minutes > plan.minutes, ...(edited ? { edited: true as const } : {}) };
}

/** A slot as the time estimate reads it: today's sets, with a transition's "finish with" sets counted in. */
function timed(s: ResolvedSlot): TimedSlot {
  const { prescription: p } = s;
  const sets = p.sets + (p.mixed?.sets ?? 0);
  const work = workSeconds(p) * p.sets + (p.mixed ? workSeconds({ ...p.mixed, perSide: false }) * p.mixed.sets : 0);
  return { key: s.key, role: s.role, sets, restS: s.restS, workS: work / sets, ...(s.pair ? { pair: s.pair } : {}) };
}

/** Every session of the plan, in rotation order. */
export function resolvePlan(plan: Plan, env: PlanEnv, opts: ResolveOpts = {}): ResolvedSession[] {
  return planSessions(plan, env.templates, env.goals).map((s) => resolveSession(plan, s.key, env, opts));
}

/** Why skill practice has nothing to do yet, or null when it is ready. */
export const skillWaits = (practice: Pick<ResolvedSession, 'slots' | 'dropped'>): string | null =>
  practice.slots.length > 0 ? null : practice.dropped[0]?.reason ?? 'It needs equipment you have not ticked.';

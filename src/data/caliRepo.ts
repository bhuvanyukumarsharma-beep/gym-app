// Calisthenics storage (calisthenics brief 4.2). Reached through `repo.cali`; like repo.ts, the only code here that
// touches Dexie is through the database handle it is given. Screens reach it through caliHooks.ts.
import type { GymDB } from './db';
import { DEFAULT_KIT, GOAL_BY_ID, KIT_BY_ID, LADDERS, TEMPLATES, TEMPLATE_BY_ID, TEST_BY_ID, kitLabel } from './caliSeed';
import { muscleLabel } from './seed';
import { historyAround, indexHistory, type CaliHistory } from '@/domain/cali/history';
import { ladderProgressLines, type LadderProgressLine } from '@/domain/cali/summary';
import { isoDateLocal, isoDateTimeLocal, newId } from '@/domain/time';
import { bodyweightOn } from '@/domain/body';
import { normaliseGym, type GymProfile } from '@/domain/loads';
import { effectiveLadder, effectiveLadders, placeOf } from '@/domain/cali/ladderEdits';
import { liveEdits, putOnLadder, removeFromLadders, type LevelPoint } from '@/domain/cali/ladderView';
import { ladderLines } from '@/domain/cali/progress';
import { availableExerciseOf, ladderStatuses, openExerciseOf, type LadderCtx, type LadderStatus } from '@/domain/cali/ladders';
import {
  latestResults, placementOf, resultsAsOf, startingSteps, stepIndexOf, stepTestSet, strengthProfile, testHomeCard, testLines, testSessions, testTrends, trainingLevel,
  trainingStageFrom, typicalSets, type StartingStep, type StrengthProfile, type TestEnv, type TestLine, type TestTrend,
} from '@/domain/cali/tests';
import { prescribe, type Prescription } from '@/domain/cali/prescribe';
import { openLadders, stepLocker, type GateOpts } from '@/domain/cali/safety';
import type { CaliRuleData } from '@/domain/rules/cali';
import type { CaliCoachInput } from '@/domain/cali/coachBlock';
import {
  SKILL_PRACTICE_KEY, blockOver, blockStartFor, blockWeek, breakSince, generatePlan, isDeloadWeek, isEditedSession, lastDone, nextUp, placeOn, planRotation,
  prescribeSlot, skillPracticeDue, skillPracticeSession, weekStrip, type Break, type PlanEnv, type WeekDay,
} from '@/domain/cali/plan';
import { copySessions, editableSession, goalChange, withGoal } from '@/domain/cali/planEdit';
import { resolvePlan, resolveSession, skillLock, type ResolvedSession } from '@/domain/cali/planSession';
import { formatPlanOf, prescribeTimed } from '@/domain/cali/formats';
import { amrapToSets, isTimed, type Phase } from '@/domain/cali/schedule';
import type { IntervalState } from '@/domain/cali/intervalTimer';
import { gtgExercises, gtgSuggestedSize, gtgToday, gtgWarnings } from '@/domain/cali/gtg';
import { fromSnapshot, planSessionRx, type RxEntry } from '@/domain/cali/sessionRx';
import { exercisePhrase } from '@/domain/cali/format';
import { startupMode, type WhatsNewState } from '@/domain/cali/mode';
import { welcomeNeeded } from '@/domain/cali/onboarding';
import { usualExercises } from '@/domain/session';
import { USUAL_LOOKBACK_SESSIONS } from '@/domain/constants';
import { CALI_CIRCUIT_REST_S, CALI_GTG_DEFAULT_SETS, CALI_GTG_MAX_SETS, CALI_GTG_MIN_SETS } from '@/domain/cali/constants';
import type {
  CaliFocus,
  Entry,
  Exercise,
  FormatPlan,
  Goal,
  GtgSetup,
  IsoDate,
  Ladder,
  MuscleId,
  PainMark,
  KitItemId,
  KitState,
  LadderEdits,
  Plan,
  PrereqOverrides,
  SessionDay,
  Session,
  SetRow,
  Settings,
  StepOverrides,
  TemplateSession,
  TestResult,
  TrainingLevel,
  TrainingMode,
} from '@/types';

/** The calisthenics fields a 'cali' workout may carry (a subset of Session). */
type StartExtra = Partial<{ format: import('@/types').SessionFormat; formatPlan: FormatPlan; planId: string; planSessionKey: string; blockNumber: number; blockWeek: number; isDeload: true }>;
type StartSession = (day: SessionDay, exerciseIds: string[], now?: Date, extra?: { caliFocus?: CaliFocus } & StartExtra, entryFields?: readonly Pick<Entry, 'slotKey' | 'group' | 'ladderId' | 'slot'>[]) => Promise<string>;

type LogInput = { type?: SetRow['type']; typeSource?: SetRow['typeSource']; weightKg: number | null; reps?: number | null; seconds?: number; note?: string; gtg?: boolean; band?: string; formBroke?: boolean };
/** The shared workout writes this file uses: they also keep statistics and suggestions right. */
interface WorkoutWrites {
  startSession: StartSession;
  logSet: (entryId: string, set: LogInput, now?: Date) => Promise<string>;
  logSides: (entryId: string, base: LogInput, left: number, right: number, now?: Date, field?: 'reps' | 'seconds') => Promise<string[]>;
  /** The calisthenics rules look again: your plan, goal, step or a locked ladder changed. */
  refreshCali: (now?: Date) => Promise<void>;
}
/** Rows already read by the caller, so the whole history isn't read twice. */
export interface LoadedRows {
  sessions: readonly Session[];
  entries: readonly Entry[];
  sets: readonly SetRow[];
  exercises: readonly Exercise[];
}

export const CALI_KV = {
  kit: 'cali.kit',
  stepOverrides: 'cali.stepOverrides',
  prereqOverrides: 'cali.prereqOverrides',
  ladderEdits: 'cali.ladderEdits',
  whatsNew: 'cali.whatsNew',
  tryDismissed: 'cali.tryDismissed',
  freshInstall: 'cali.freshInstall',
  /** The level test in progress: which tests you picked and skipped (not backed up). */
  testRun: 'cali.testRun',
  /** The goal you chose last (a seed goal id). */
  goal: 'cali.goal',
  /** When you read the safety note (SPEC 3.3). */
  safety: 'cali.safetyAcknowledgedAt',
  /** You finished or skipped the welcome flow: it never opens by itself again. */
  welcomeSeen: 'cali.welcomeSeen',
  /** A level test started from the welcome flow or the plan wizard: where its results lead back to (not backed up). */
  onboarding: 'cali.onboarding',
  /** Greasing the groove: the exercise, set size and sets a day (SPEC 15.1). */
  gtg: 'cali.gtg',
  /** Your place in the interval timer (SPEC 9, not backed up). */
  timerRun: 'cali.timerRun',
} as const;

/** Your place in a workout's interval timer: kept so leaving or a reload only pauses it. */
export interface TimerRun {
  sessionId: string;
  phases: Phase[];
  state: IntervalState;
  /** When it was last saved, in ms. */
  savedAt: number;
}
/** One set you confirmed on the timer. `unit` 's' on a reps exercise: a Tabata interval with no reps counted. */
export interface TimedValue {
  amount: number;
  unit: 'reps' | 's';
}

/** The level test in progress (SPEC 13.2): kept so the flow survives a reload. */
export interface TestRun {
  sessionId: string;
  picked: string[];
  skipped: string[];
  warmupDone: boolean;
}

/** A stored kit made safe: known ids only, no repeats, 'floor' always present; bands and weights cleaned. */
export function normaliseKit(raw: Partial<KitState> | null | undefined): KitState {
  if (!raw) return { ...DEFAULT_KIT, items: [...DEFAULT_KIT.items] };
  const items = new Set<KitItemId>(['floor']);
  for (const id of raw.items ?? []) if (KIT_BY_ID.has(id)) items.add(id);
  const seenBands = new Set<string>();
  const bands = (raw.bands ?? []).filter((b) => {
    if (!b || typeof b.id !== 'string' || typeof b.label !== 'string' || b.label.trim() === '' || seenBands.has(b.id)) return false;
    seenBands.add(b.id);
    return true;
  });
  const weights = [...new Set((raw.addedWeightsKg ?? []).filter((w) => Number.isFinite(w) && w > 0))].sort((a, b) => a - b);
  return { items: [...items], bands: bands.map((b) => ({ id: b.id, label: b.label.trim() })), addedWeightsKg: weights };
}

export function createCaliRepo(d: GymDB, { startSession, logSet, logSides, refreshCali }: WorkoutWrites) {
  async function kvGet<T>(key: string): Promise<T | undefined> {
    return (await d.kv.get(key))?.value as T | undefined;
  }
  async function kvPut(key: string, value: unknown): Promise<void> {
    await d.kv.put({ key, value });
  }

  /** Finished calisthenics workouts of one focus, newest first. */
  async function finishedOfFocus(focus: CaliFocus): Promise<Session[]> {
    return (await d.sessions.where('day').equals('cali').toArray())
      .filter((s) => s.status === 'finished' && s.caliFocus === focus)
      .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  }
  /** Per workout, the exercises that have sets, in workout order. */
  async function logged(sessionIds: string[]): Promise<Map<string, string[]>> {
    const entries = await d.entries.where('sessionId').anyOf(sessionIds).toArray();
    const withSets = new Set((await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray()).map((x) => x.entryId));
    const out = new Map<string, string[]>();
    for (const e of entries.filter((x) => withSets.has(x.id)).sort((a, b) => a.order - b.order)) out.set(e.sessionId, [...(out.get(e.sessionId) ?? []), e.exerciseId]);
    return out;
  }
  async function lastSessionExercises(focus: CaliFocus): Promise<string[]> {
    const sessions = await finishedOfFocus(focus);
    const ids = await logged(sessions.map((s) => s.id));
    for (const s of sessions) if ((ids.get(s.id) ?? []).length > 0) return ids.get(s.id)!;
    return [];
  }

  /** Everything prescriptions and ladder statuses read, gathered once (spec 18.3, brief 4.3). */
  async function ladderEnv(now: Date, rows?: LoadedRows): Promise<LadderEnv> {
    const today = isoDateLocal(now);
    const [history, kitRaw, edits, exercises, gymRow, pain, logs, prereqRaw, settings] = await Promise.all([
      buildCaliHistory(today, rows),
      kvGet<Partial<KitState>>(CALI_KV.kit),
      kvGet<LadderEdits>(CALI_KV.ladderEdits),
      rows?.exercises ?? d.exercises.toArray(),
      d.kv.get('gym'),
      d.pain.toArray(),
      d.bodyLogs.toArray(),
      kvGet<PrereqOverrides>(CALI_KV.prereqOverrides),
      kvGet<Partial<Settings>>('settings'),
    ]);
    const prereqOverrides = prereqRaw ?? {};
    const ctx: LadderCtx = { history, kit: normaliseKit(kitRaw), exercises: new Map(exercises.map((e) => [e.id, e])), today, kitLabel };
    const ids = new Set(exercises.map((e) => e.id));
    const ladders = effectiveLadders(LADDERS, liveEdits(edits, (id) => ids.has(id)));
    // LOGIC 4.1 rule 4: where your level tests place you, for ladders you haven't logged (C3).
    const testEnv: TestEnv = { tests: TEST_BY_ID, ladders: new Map(ladders.map((l) => [l.id, l])) };
    const placed = new Map<string, number | null>();
    ctx.placement = (l) => {
      if (!placed.has(l.id)) placed.set(l.id, placementOf(l, history.tests, testEnv, (step) => openExerciseOf(l, l.steps.indexOf(step), ctx) != null));
      return placed.get(l.id)!;
    };
    // LOGIC 4.8: steps whose foundations are missing.
    const gate: GateOpts = { overrides: prereqOverrides, showAdvanced: settings?.cali?.showAdvanced === true };
    ctx.lock = stepLocker(ladders, ctx, gate);
    return {
      ctx, ladders, testEnv, gym: normaliseGym(gymRow?.value as Partial<GymProfile> | undefined), pain, bodyweightKg: bodyweightOn(today, logs),
      templates: TEMPLATE_BY_ID, goals: GOAL_BY_ID, prereqOverrides, gate, muscleLabel: (m: MuscleId) => muscleLabel(m),
    };
  }

  /** One test workout's report, from an env already read. Null when it has no results. */
  function reportFrom(env: LadderEnv, sessionId: string): TestReport | null {
    const all = env.ctx.history.tests;
    const mine = all.filter((r) => r.sessionId === sessionId);
    if (mine.length === 0) return null;
    const statuses = ladderStatuses(env.ladders, env.ctx);
    const ladderById = env.testEnv.ladders;
    const earlier = latestResults(resultsAsOf(all, sessionId, false));
    const profile = strengthProfile(latestResults(resultsAsOf(all, sessionId, true)), env.testEnv, trainingStageFrom(ladderById, statuses));
    const level = trainingLevel(profile);
    const nameOf = (id: string) => env.ctx.exercises.get(id)?.name ?? id;
    return {
      date: mine[0].date,
      profile,
      before: earlier.size > 0 ? strengthProfile(earlier, env.testEnv) : null,
      lines: testLines(mine, earlier, env.testEnv, nameOf),
      starting: startingSteps(env.ladders, statuses, (l) => env.ctx.placement!(l)),
      level,
      typicalSets: level ? typicalSets(TEMPLATES, level) : null,
      isLatest: all[0]?.sessionId === sessionId,
    };
  }

  /** Your training level now: from your tests, and your training where you have no test (LOGIC 9.6). Null when you have neither. */
  function levelNow(env: LadderEnv): TrainingLevel | null {
    const stage = trainingStageFrom(env.testEnv.ladders, ladderStatuses(env.ladders, env.ctx));
    return trainingLevel(strengthProfile(latestResults(env.ctx.history.tests), env.testEnv, stage));
  }

  async function activePlan(): Promise<Plan | null> {
    const active = await d.plans.where('status').equals('active').toArray();
    active.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    return active[0] ?? null;
  }

  /** Is today in a deload: week 4 of the plan's block, or a deload week you started yourself. */
  async function deloadOn(plan: Plan, today: IsoDate): Promise<boolean> {
    const until = (await kvGet<Partial<Settings>>('settings'))?.deloadUntil;
    return isDeloadWeek(plan, today) || (until != null && today <= until);
  }

  /** A plan with its sessions worked out for today (SPEC 14.3). */
  async function viewOf(plan: Plan, env: LadderEnv): Promise<PlanView> {
    const { today, history } = env.ctx;
    const deload = await deloadOn(plan, today);
    const back = breakSince(history, today);
    const week = weekStrip(plan, history.sessions, today);
    const practice = plan.skillPractice ? resolveSession(plan, SKILL_PRACTICE_KEY, env, { deload, back }) : null;
    return {
      plan,
      goal: GOAL_BY_ID.get(plan.goalId) ?? null,
      week: blockWeek(plan, today),
      deload,
      over: blockOver(plan, today),
      back,
      next: nextUp(plan, planRotation(plan, TEMPLATE_BY_ID), history.sessions),
      sessions: resolvePlan(plan, env, { deload, back }),
      lastDone: lastDone(plan, history.sessions),
      days: week.days,
      doneThisWeek: week.done,
      practice,
      practiceToday: !!practice && practice.slots.length > 0 && skillPracticeDue(plan, history.sessions, today),
    };
  }

  async function planFrom(input: PlanInput, env: LadderEnv, now: Date): Promise<Plan> {
    const goal = GOAL_BY_ID.get(input.goalId);
    if (!goal) throw new Error(`Unknown goal "${input.goalId}"`);
    const mode: TrainingMode = input.mode ?? (await modeNow());
    return generatePlan({
      id: newId(), goal, days: input.days, minutes: input.minutes, preferredDays: input.preferredDays, level: levelNow(env) ?? 'beginner', kit: env.ctx.kit, mode,
      templates: TEMPLATE_BY_ID, today: env.ctx.today, now: isoDateTimeLocal(now),
      ...(input.templateId ? { templateId: input.templateId } : {}), ...(input.skillPractice ? { skillPractice: true } : {}),
    });
  }
  const modeNow = async (): Promise<TrainingMode> => (await kvGet<Partial<Settings>>('settings'))?.trainingMode ?? 'cali';

  /** One set (or a left and right pair) with these numbers. */
  async function logAmount(entryId: string, ex: Exercise, v: TimedValue, base: LogInput, now: Date): Promise<string[]> {
    const field = v.unit === 's' ? 'seconds' : 'reps';
    const set: LogInput = { type: 'working', typeSource: 'manual', ...base };
    if (ex.unilateral) return logSides(entryId, set, v.amount, v.amount, now, field);
    return [await logSet(entryId, { ...set, reps: v.unit === 's' ? null : v.amount, ...(v.unit === 's' ? { seconds: v.amount } : {}) }, now)];
  }

  async function getGtg(): Promise<NonNullable<GtgSetup> | null> {
    return (await kvGet<NonNullable<GtgSetup>>(CALI_KV.gtg)) ?? null;
  }
  /** Saves a checked setup: an exercise made for it, 3 to 10 sets a day, at least 1 rep. */
  async function saveGtg(setup: NonNullable<GtgSetup>): Promise<void> {
    const ex = await d.exercises.get(setup.exerciseId);
    if (!ex?.cali?.gtgOk) return;
    const dailySets = Math.min(CALI_GTG_MAX_SETS, Math.max(CALI_GTG_MIN_SETS, Math.round(setup.dailySets)));
    await kvPut(CALI_KV.gtg, { exerciseId: ex.id, setSize: Math.max(1, Math.round(setup.setSize)), dailySets, on: setup.on });
  }

  /** The prescription of one entry: its plan slot in a plan workout, the format's target in a timed one, else the free-workout default. */
  function entryRx(env: LadderEnv, entry: Entry, ex: Exercise, session: Session, plan: Plan | undefined, o: { deload: boolean; back: Break }, all: readonly Entry[]): Prescription | null {
    const level = plan?.level ?? 'beginner';
    const rangeBias = GOAL_BY_ID.get(plan?.goalId ?? '')?.rangeBias ?? 'mid';
    if (isTimed(session.format)) {
      const own = all.filter((e) => !e.transitionOf).sort((a, b) => a.order - b.order);
      const spec = { exercise: ex, ladderId: entry.ladderId ?? null, sets: entry.slot?.sets ?? 0, restS: entry.slot?.restS ?? (session.format === 'circuit' ? CALI_CIRCUIT_REST_S : 0) };
      return prescribeTimed(env, spec, session.planId ? { level, rangeBias, ...o } : { level, rangeBias, deload: false, back: null }, {
        format: session.format, plan: formatPlanOf(session), index: own.findIndex((e) => e.id === entry.id), count: Math.max(1, own.length),
      });
    }
    if (!session.planId) return rxFor(env, ex, false);
    if (!entry.slot) return rxFor(env, ex, o.deload);
    const { sets, restS, hold } = entry.slot;
    return prescribeSlot(env, { exercise: ex, ladderId: entry.ladderId ?? null, sets, restS, hold }, { level, rangeBias, ...o });
  }
  /** What applies while a workout is open: a plan workout marked as a deload gets deload targets, and a break its easier start. */
  const openRx = (env: LadderEnv, session: Session) => ({ deload: session.isDeload, back: breakSince(env.ctx.history, env.ctx.today) });

  async function buildCaliHistory(today: IsoDate, rows?: LoadedRows): Promise<CaliHistory> {
    const [sessions, entries, sets, exercises, stepOverrides] = await Promise.all([
      rows?.sessions ?? d.sessions.where('status').equals('finished').toArray(),
      rows?.entries ?? d.entries.toArray(),
      rows?.sets ?? d.sets.toArray(),
      rows?.exercises ?? d.exercises.toArray(),
      kvGet<StepOverrides>(CALI_KV.stepOverrides),
    ]);
    const caliIds = new Set(exercises.filter((e) => e.cali).map((e) => e.id));
    return indexHistory({ sessions, entries, sets, caliIds, stepOverrides: stepOverrides ?? {}, today, testById: TEST_BY_ID });
  }

  /**
   * Brings an open calisthenics workout's prescription snapshots and transition ("finish with") entries up to date. Called
   * when the workout starts, when the workout screen or the logger opens. Finished workouts are frozen: nothing changes.
   */
  async function refreshSessionRx(sessionId: string, now = new Date()): Promise<void> {
    const session = await d.sessions.get(sessionId);
    if (!session || session.status !== 'active' || session.day !== 'cali') return;
    const env = await ladderEnv(now);
    const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
    const counts = new Map<string, number>();
    for (const s of await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray()) counts.set(s.entryId, (counts.get(s.entryId) ?? 0) + 1);
    const planRow = session.planId ? await d.plans.get(session.planId) : undefined;
    const entryById = new Map(entries.map((e) => [e.id, e]));
    const rows: RxEntry[] = entries.map((e) => ({ id: e.id, exerciseId: e.exerciseId, order: e.order, transitionOf: e.transitionOf, prescription: e.prescription, setCount: counts.get(e.id) ?? 0 }));
    const plan = planSessionRx(rows, (e) => {
      const ex = env.ctx.exercises.get(e.exerciseId);
      return ex ? entryRx(env, entryById.get(e.id)!, ex, session, planRow, openRx(env, session), entries) : null;
    });
    if (plan.snapshots.length + plan.add.length + plan.remove.length + plan.detach.length === 0) return;
    await d.transaction('rw', d.entries, async () => {
      for (const { entryId, snapshot } of plan.snapshots) await d.entries.update(entryId, { prescription: snapshot });
      for (const id of plan.remove) await d.entries.delete(id);
      for (const id of plan.detach) await d.entries.update(id, { transitionOf: undefined });
      for (const a of plan.add) {
        const main = entryById.get(a.afterId)!;
        await d.entries.add({ id: newId(), sessionId, exerciseId: a.exerciseId, order: main.order + 0.5, date: main.date, transitionOf: main.id, prescription: a.snapshot, ...(main.ladderId ? { ladderId: main.ladderId } : {}) });
      }
      const all = (await d.entries.where('sessionId').equals(sessionId).toArray()).sort((x, y) => x.order - y.order);
      await Promise.all(all.map((e, i) => (e.order === i ? null : d.entries.update(e.id, { order: i }))));
    });
  }

  /** What the calisthenics rules read on top of the shared history (LOGIC 11). */
  async function ruleData(now: Date, rows: LoadedRows): Promise<CaliRuleData> {
    const [env, plan, settings, run] = await Promise.all([ladderEnv(now, rows), activePlan(), kvGet<Partial<Settings>>('settings'), kvGet<TestRun>(CALI_KV.testRun)]);
    const sessions = plan ? resolvePlan(plan, env, { deload: false, back: null }) : [];
    return {
      ctx: env.ctx, ladders: env.ladders, statuses: ladderStatuses(env.ladders, env.ctx), overrides: env.prereqOverrides,
      rx: (ex, ladder) => rxFor({ ...env, ladders: [ladder, ...env.ladders] }, ex, false),
      plan, goal: GOAL_BY_ID.get(plan?.goalId ?? '') ?? null,
      planLadders: new Set(sessions.flatMap((s) => s.slots.flatMap((x) => (x.ladderId ? [x.ladderId] : [])))),
      retest: settings?.cali?.retest ?? 'block', testing: run != null,
      open: rows.sessions.find((s) => s.status === 'active' && s.day === 'cali') ?? null,
    };
  }

  /** What the Coach's calisthenics block is built from (C9). Read-only; the block itself is built by the pure domain. */
  async function coachInput(now: Date, rows?: LoadedRows): Promise<Omit<CaliCoachInput, 'mode'>> {
    const [env, plan] = await Promise.all([ladderEnv(now, rows), activePlan()]);
    return {
      ladders: env.ladders, statuses: ladderStatuses(env.ladders, env.ctx), ctx: env.ctx, testEnv: env.testEnv,
      plan: plan ? { plan, template: TEMPLATE_BY_ID.get(plan.templateId)?.name ?? plan.name, deload: await deloadOn(plan, env.ctx.today) } : null,
    };
  }

  return {
    ruleData,
    coachInput,
    // ---------- training mode and the Home cards ----------
    /** On app start (spec 3.1, 3.4): an owner with data gets 'gym' and the What's new card; a fresh install is remembered. */
    async applyStartupMode(): Promise<void> {
      const stored = ((await d.kv.get('settings'))?.value ?? {}) as Partial<Settings>;
      const hasData = (await d.sessions.count()) > 0 || (await d.bodyLogs.count()) > 0;
      const r = startupMode({ trainingMode: stored.trainingMode, hasData, freshInstall: (await kvGet<boolean>(CALI_KV.freshInstall)) === true });
      if (r.setMode) await kvPut('settings', { ...stored, trainingMode: r.setMode });
      if (r.queueWhatsNew) await kvPut(CALI_KV.whatsNew, 'pending' satisfies WhatsNewState);
      if (r.markFresh) await kvPut(CALI_KV.freshInstall, true);
    },
    async getHomeFlags(): Promise<{ whatsNew: WhatsNewState | undefined; tryDismissed: boolean; welcome: boolean }> {
      const { trainingMode } = ((await d.kv.get('settings'))?.value ?? {}) as Partial<Settings>;
      const hasData = trainingMode != null || (await d.sessions.count()) > 0 || (await d.bodyLogs.count()) > 0;
      return {
        whatsNew: await kvGet<WhatsNewState>(CALI_KV.whatsNew),
        tryDismissed: (await kvGet<boolean>(CALI_KV.tryDismissed)) === true,
        welcome: welcomeNeeded({ trainingMode, hasData, seen: (await kvGet<boolean>(CALI_KV.welcomeSeen)) === true }),
      };
    },
    /** You skipped or finished the welcome flow (SPEC 3.1). */
    async markWelcomeSeen(): Promise<void> {
      await kvPut(CALI_KV.welcomeSeen, true);
    },
    /** When you read the safety note, or null (SPEC 3.3). */
    async getSafetyAcknowledged(): Promise<string | null> {
      return (await kvGet<string>(CALI_KV.safety)) ?? null;
    },
    async acknowledgeSafety(now = new Date()): Promise<void> {
      await kvPut(CALI_KV.safety, isoDateTimeLocal(now));
    },
    /** Remembers which page a level test goes back to when it was started while making a plan, also after a reload. */
    async setTestReturn(sessionId: string, to: string): Promise<void> {
      await kvPut(CALI_KV.onboarding, { sessionId, to });
    },
    async getTestReturn(sessionId: string): Promise<string | null> {
      const v = await kvGet<{ sessionId: string; to: string }>(CALI_KV.onboarding);
      return v?.sessionId === sessionId ? v.to : null;
    },
    async dismissWhatsNew(): Promise<void> {
      await kvPut(CALI_KV.whatsNew, 'dismissed' satisfies WhatsNewState);
    },
    async dismissTryLink(): Promise<void> {
      await kvPut(CALI_KV.tryDismissed, true);
    },

    /** Per exercise: the sets of the last finished workout it had sets in (not GTG days), and that date. One pass, for the picker rows (spec 6.2). */
    async lastSets(): Promise<Map<string, { date: IsoDate; sets: SetRow[] }>> {
      const [sessions, entries, sets] = await Promise.all([d.sessions.where('status').equals('finished').toArray(), d.entries.toArray(), d.sets.toArray()]);
      const startedAt = new Map(sessions.filter((s) => s.caliFocus !== 'gtg').map((s) => [s.id, s.startedAt]));
      const byEntry = new Map<string, SetRow[]>();
      for (const s of sets) byEntry.set(s.entryId, [...(byEntry.get(s.entryId) ?? []), s]);
      const out = new Map<string, { date: IsoDate; sets: SetRow[]; at: string }>();
      for (const e of entries) {
        const at = startedAt.get(e.sessionId);
        const mine = byEntry.get(e.id);
        if (!at || !mine) continue;
        const cur = out.get(e.exerciseId);
        if (!cur || at > cur.at) out.set(e.exerciseId, { date: e.date, at, sets: mine.sort((a, b) => a.order - b.order) });
      }
      return new Map([...out].map(([id, { date, sets: s }]) => [id, { date, sets: s }]));
    },

    // ---------- free workouts (spec 5) ----------
    /** Your usual for a focus: the gym rule (2 of the last 4 workouts, by median position) over calisthenics workouts of that focus. */
    async usualFor(focus: CaliFocus): Promise<string[]> {
      const sessions = (await finishedOfFocus(focus)).slice(0, USUAL_LOOKBACK_SESSIONS);
      const ids = await logged(sessions.map((s) => s.id));
      return usualExercises(sessions.filter((s) => (ids.get(s.id) ?? []).length > 0), ids, 'cali');
    },
    lastSessionExercises,
    /** Same as last time: a new workout with the exercises of the last finished one of this focus. Null when there is none. */
    async startLike(focus: CaliFocus, now = new Date()): Promise<string | null> {
      return (await this.startLikeWithSteps(focus, now))?.id ?? null;
    },
    /**
     * Same as last time (spec 5), with each ladder exercise on your current working step when you have moved up since:
     * "Using pull-ups instead of negative pull-ups: you moved up." Null when there is no last workout of this focus.
     */
    async startLikeWithSteps(focus: CaliFocus, now = new Date()): Promise<{ id: string; note: string | null } | null> {
      if ((await d.sessions.where('status').equals('active').count()) > 0) throw new Error('A workout is already open');
      const ids = await lastSessionExercises(focus);
      if (ids.length === 0) return null;
      const env = await ladderEnv(now);
      const statuses = ladderStatuses(env.ladders, env.ctx);
      const notes: string[] = [];
      const next = ids.map((id) => {
        const place = placeOf(id, env.ladders);
        const status = place && statuses.get(place.ladder.id);
        if (!place || !status || status.workingIdx <= place.index) return id;
        const step = place.ladder.steps[status.workingIdx];
        const ex = availableExerciseOf(step, env.ctx);
        const from = env.ctx.exercises.get(id);
        if (!ex || ids.includes(ex.id) || !from) return id;
        notes.push(`Using ${exercisePhrase(ex)} instead of ${exercisePhrase(from)}: you moved up.`);
        return ex.id;
      });
      const id = await startSession('cali', [...new Set(next)], now, { caliFocus: focus });
      await refreshSessionRx(id, now);
      return { id, note: notes.length > 0 ? notes.join(' ') : null };
    },

    // ---------- kit ----------
    async getKit(): Promise<KitState> {
      return normaliseKit(await kvGet<Partial<KitState>>(CALI_KV.kit));
    },
    async saveKit(kit: Partial<KitState>): Promise<KitState> {
      const clean = normaliseKit({ items: [], bands: [], addedWeightsKg: [], ...kit });
      await kvPut(CALI_KV.kit, clean);
      return clean;
    },

    // ---------- plans (one active at a time) ----------
    async listPlans(): Promise<Plan[]> {
      return (await d.plans.toArray()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
    },
    getActivePlan: activePlan,
    /** The goal you chose last, or null. */
    async getGoal(): Promise<string | null> {
      return (await kvGet<string>(CALI_KV.goal)) ?? null;
    },
    /** The active plan with its sessions worked out for today: Home's Next up and the plan screen. Null without a plan. */
    async planView(now = new Date()): Promise<PlanView | null> {
      const plan = await activePlan();
      return plan && viewOf(plan, await ladderEnv(now));
    },
    /** Goals whose skill you can't train yet ("Needs a base first", SPEC 3.2): choosing one is fine, the plan builds the base. */
    async lockedGoals(now = new Date()): Promise<Set<string>> {
      const env = await ladderEnv(now);
      const locked = (g: Goal) => {
        const ladder = env.ladders.find((l) => l.id === g.skillLadder);
        return ladder != null && skillLock(ladder, env) != null;
      };
      return new Set([...GOAL_BY_ID.values()].filter(locked).map((g) => g.id));
    },
    /** The wizard's result before you accept it (SPEC 3.2 step 7). Nothing is saved. */
    async previewPlan(input: PlanInput, now = new Date()): Promise<PlanView> {
      const env = await ladderEnv(now);
      return viewOf(await planFrom(input, env, now), env);
    },
    /** Start using this plan: saves it as the active plan (the old one is archived) and remembers the goal. */
    async createPlan(input: PlanInput, now = new Date()): Promise<Plan> {
      const plan = await planFrom(input, await ladderEnv(now), now);
      await this.savePlan(plan, now);
      await kvPut(CALI_KV.goal, plan.goalId);
      const gtgId = input.gtg ? GOAL_BY_ID.get(plan.goalId)?.gtgExercise : undefined;
      if (gtgId) await this.startGtg(gtgId, now);
      await d.kv.delete(CALI_KV.onboarding); // the plan is made: a test's results no longer lead back to it
      return plan;
    },
    /** "Update my plan" after a level test (SPEC 13.4): the plan takes your level now. Its exercises follow your ladders by themselves. */
    async updatePlanLevel(now = new Date()): Promise<Plan | null> {
      const plan = await activePlan();
      const level = plan && levelNow(await ladderEnv(now));
      if (!plan || !level) return plan;
      const next = { ...plan, level };
      await this.savePlan(next, now);
      return next;
    },
    /** Start the next block (LOGIC 10.6): this Monday up to Wednesday, else next Monday. */
    async startNewBlock(planId: string, now = new Date()): Promise<void> {
      const plan = await d.plans.get(planId);
      if (!plan) return;
      await d.plans.update(planId, { blockNumber: plan.blockNumber + 1, blockStartedOn: blockStartFor(isoDateLocal(now)), updatedAt: isoDateTimeLocal(now) });
      await refreshCali(now);
    },
    /**
     * Starts a plan session (SPEC 14.7, brief 4.3): resolves every slot against your ladders and kit, trims it to your minutes and
     * opens a workout with the exercises in slot order, each with its slot, pair letter, ladder and target.
     */
    async startPlanSession(planId: string, sessionKey: string, now = new Date()): Promise<string> {
      if ((await d.sessions.where('status').equals('active').count()) > 0) throw new Error('A workout is already open');
      const plan = await d.plans.get(planId);
      if (!plan) throw new Error('This plan is not on this phone');
      const env = await ladderEnv(now);
      const deload = await deloadOn(plan, env.ctx.today);
      const r = resolveSession(plan, sessionKey, env, { deload, back: breakSince(env.ctx.history, env.ctx.today) });
      const id = await startSession(
        'cali',
        r.slots.map((s) => s.exerciseId),
        now,
        {
          caliFocus: r.focus, format: r.format, ...(r.formatPlan ? { formatPlan: r.formatPlan } : {}), planId, planSessionKey: r.key, blockNumber: plan.blockNumber, blockWeek: blockWeek(plan, env.ctx.today),
          ...(deload ? { isDeload: true as const } : {}),
        },
        r.slots.map((s) => ({
          slotKey: s.key, ...(s.pair ? { group: s.pair } : {}), ...(s.ladderId ? { ladderId: s.ladderId } : {}),
          slot: { sets: s.sets, restS: s.restS, ...(s.hold ? { hold: true } : {}) },
        })),
      );
      await refreshSessionRx(id, now);
      return id;
    },
    /** A plan workout's names for its header and summary: "Full body A", week 2. Null for a workout outside a plan, or when the plan was deleted. */
    async planSessionInfo(sessionId: string): Promise<PlanSessionInfo | null> {
      const s = await d.sessions.get(sessionId);
      const plan = s?.planId ? await d.plans.get(s.planId) : undefined;
      if (!s || !plan) return null;
      // Every session of the plan, also one you took out of the order since.
      const sessions = copySessions(plan, { templates: TEMPLATE_BY_ID, goals: GOAL_BY_ID });
      const nameOf = (key: string | undefined) => sessions.find((x) => x.key === key)?.name ?? null;
      const name = s.planSessionKey === SKILL_PRACTICE_KEY ? skillPracticeSession({ skillPractice: true }, TEMPLATE_BY_ID)!.name : nameOf(s.planSessionKey);
      if (!name) return null;
      const finished = await d.sessions.where('status').equals('finished').toArray();
      const next = plan.status === 'active' ? nameOf(nextUp(plan, planRotation(plan, TEMPLATE_BY_ID), finished)) : null;
      return { name, week: s.blockWeek ?? 1, deload: s.isDeload, next };
    },
    /** Saves a plan. Saving an active plan archives every other active plan in the same transaction. */
    async savePlan(plan: Plan, now = new Date()): Promise<void> {
      const at = isoDateTimeLocal(now);
      await d.transaction('rw', d.plans, async () => {
        if (plan.status === 'active') {
          const others = await d.plans.where('status').equals('active').toArray();
          for (const o of others) if (o.id !== plan.id) await d.plans.update(o.id, { status: 'archived', archivedAt: at, updatedAt: at });
        }
        await d.plans.put({ ...plan, updatedAt: at });
      });
      await refreshCali(now);
    },
    async archivePlan(id: string, now = new Date()): Promise<void> {
      const at = isoDateTimeLocal(now);
      await d.plans.update(id, { status: 'archived', archivedAt: at, updatedAt: at });
      await refreshCali(now);
    },
    /** Makes an archived plan the active one again (SPEC 14.5), in a new block; the current plan is archived. */
    async activatePlan(id: string, now = new Date()): Promise<void> {
      const plan = await d.plans.get(id);
      if (!plan || plan.status === 'active') return;
      const { archivedAt: _a, ...rest } = plan;
      const trained = (await d.sessions.filter((s) => s.planId === id && s.status === 'finished').count()) > 0;
      await this.savePlan({ ...rest, status: 'active', blockNumber: plan.blockNumber + (trained ? 1 : 0), blockStartedOn: blockStartFor(isoDateLocal(now)) }, now);
      await kvPut(CALI_KV.goal, plan.goalId);
    },
    /** Every plan for the plans list: the active one first, then the newest, with how many workouts you finished on it. */
    async planRows(): Promise<PlanRow[]> {
      const done = new Map<string, number>();
      for (const s of await d.sessions.where('day').equals('cali').toArray()) if (s.planId && s.status === 'finished') done.set(s.planId, (done.get(s.planId) ?? 0) + 1);
      return (await this.listPlans())
        .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'))
        .map((plan) => ({ plan, goal: GOAL_BY_ID.get(plan.goalId) ?? null, done: done.get(plan.id) ?? 0 }));
    },
    /**
     * Changes a plan with one of the pure edits in domain/cali/planEdit.ts and saves it at once. Returns the plan as it was, for
     * Undo, or null when nothing changed.
     */
    async editPlan(id: string, change: (plan: Plan, env: PlanEnv) => Plan, now = new Date()): Promise<Plan | null> {
      const env = await ladderEnv(now);
      return d.transaction('rw', d.plans, async () => {
        const plan = await d.plans.get(id);
        const next = plan && change(plan, env);
        if (!plan || !next || next === plan) return null;
        await d.plans.put({ ...next, updatedAt: isoDateTimeLocal(now) });
        return plan;
      });
    },
    /** The plan editor (SPEC 14.4): each session as you edit it, next to what it gives today in a normal week. Null without that plan. */
    async planEditor(id: string, now = new Date()): Promise<PlanEditorView | null> {
      const plan = await d.plans.get(id);
      if (!plan) return null;
      const env = await ladderEnv(now);
      const rotation = planRotation(plan, TEMPLATE_BY_ID);
      const locks = new Map<string, string>();
      for (const l of env.ladders) {
        const why = l.prerequisites.length > 0 ? skillLock(l, env) : null;
        if (why) locks.set(l.id, why);
      }
      return {
        plan,
        goal: GOAL_BY_ID.get(plan.goalId) ?? null,
        rotation,
        sessions: copySessions(plan, env).map((s) => ({
          session: editableSession(plan, s.key, env),
          resolved: resolveSession({ ...plan, customRotation: [s.key] }, s.key, env),
          edited: isEditedSession(plan, s.key, env),
        })),
        ladders: env.ladders,
        locks,
      };
    },
    /**
     * A new goal (SPEC 14.8). Without a plan it is remembered for the next one. With a plan that fits the goal, the plan and your
     * edits stay. Otherwise nothing changes and it answers 'new': the screen offers a new plan.
     */
    async changeGoal(goalId: string, now = new Date()): Promise<'saved' | 'new'> {
      const goal = GOAL_BY_ID.get(goalId);
      if (!goal) throw new Error(`Unknown goal "${goalId}"`);
      const plan = await activePlan();
      if (plan) {
        const change = goalChange(plan, goal, normaliseKit(await kvGet<Partial<KitState>>(CALI_KV.kit)), await modeNow());
        if (change === 'new') return 'new';
        if (change === 'keep') {
          await this.editPlan(plan.id, (p) => withGoal(p, goal), now);
          await refreshCali(now);
        }
      }
      await kvPut(CALI_KV.goal, goal.id);
      return 'saved';
    },
    /** Deletes the plan only; workouts logged under it keep their planId. The screen must confirm first. */
    async deletePlan(id: string): Promise<void> {
      await d.plans.delete(id);
      await refreshCali();
    },

    // ---------- "Set my step" and prerequisite overrides ----------
    async getStepOverrides(): Promise<StepOverrides> {
      return (await kvGet<StepOverrides>(CALI_KV.stepOverrides)) ?? {};
    },
    async setStepOverride(ladderId: string, exerciseId: string, now = new Date()): Promise<void> {
      const all = (await kvGet<StepOverrides>(CALI_KV.stepOverrides)) ?? {};
      await kvPut(CALI_KV.stepOverrides, { ...all, [ladderId]: { exerciseId, setAt: isoDateTimeLocal(now) } });
      await refreshCali(now);
    },
    async clearStepOverride(ladderId: string): Promise<void> {
      const { [ladderId]: _gone, ...rest } = (await kvGet<StepOverrides>(CALI_KV.stepOverrides)) ?? {};
      await kvPut(CALI_KV.stepOverrides, rest);
      await refreshCali();
    },
    async getPrereqOverrides(): Promise<PrereqOverrides> {
      return (await kvGet<PrereqOverrides>(CALI_KV.prereqOverrides)) ?? {};
    },
    /** "I understand, show it anyway" (LOGIC 4.8): that ladder opens, also in your plan. */
    async setPrereqOverride(ladderId: string, now = new Date()): Promise<void> {
      const all = (await kvGet<PrereqOverrides>(CALI_KV.prereqOverrides)) ?? {};
      if (all[ladderId]) return;
      await kvPut(CALI_KV.prereqOverrides, { ...all, [ladderId]: isoDateTimeLocal(now) });
      await refreshCali(now);
    },
    async getLadderEdits(): Promise<LadderEdits> {
      return (await kvGet<LadderEdits>(CALI_KV.ladderEdits)) ?? {};
    },
    async saveLadderEdits(edits: LadderEdits): Promise<void> {
      await kvPut(CALI_KV.ladderEdits, edits);
    },
    /** "Put it on a ladder" (spec 6.5): your exercise goes after `afterStep` (a step's exercise id, or the ladder id for first). */
    async putOnLadder(exerciseId: string, ladderId: string, afterStep: string): Promise<void> {
      const seed = LADDERS.find((l) => l.id === ladderId);
      const ex = await d.exercises.get(exerciseId);
      if (!seed || !ex) return;
      const edits = (await kvGet<LadderEdits>(CALI_KV.ladderEdits)) ?? {};
      await kvPut(CALI_KV.ladderEdits, putOnLadder(edits, effectiveLadder(seed, removeFromLadders(edits, exerciseId)), afterStep, ex));
    },
    /** Takes your exercise off its ladder (spec 12.2 "Your edits" → Remove). Its logged sets stay. */
    async takeOffLadder(exerciseId: string): Promise<void> {
      const edits = (await kvGet<LadderEdits>(CALI_KV.ladderEdits)) ?? {};
      await kvPut(CALI_KV.ladderEdits, removeFromLadders(edits, exerciseId));
    },

    // ---------- workouts ----------
    /** A new open 'cali' workout. */
    async startCaliSession(focus: CaliFocus, exerciseIds: string[], now = new Date(), extra: StartExtra = {}): Promise<string> {
      const id = await startSession('cali', exerciseIds, now, { ...extra, caliFocus: focus });
      await refreshSessionRx(id, now);
      return id;
    },

    /**
     * The history index the calisthenics domain reads (CaliHistory): finished workouts up to `today`, entries of
     * exercises with calisthenics metadata (shared ones too, from any workout), oldest first, and test results, latest first.
     */
    buildCaliHistory,
    ladderEnv,
    refreshSessionRx,

    /** Every ladder's status today, with the effective ladders (spec 12, logic 4); `open`: the advanced ladders that show (logic 12.6). */
    async ladderStatuses(now = new Date()): Promise<{ ladders: Ladder[]; statuses: Map<string, LadderStatus>; ctx: LadderCtx; gate: GateOpts; open: Set<string> }> {
      const env = await ladderEnv(now);
      return { ladders: env.ladders, statuses: ladderStatuses(env.ladders, env.ctx), ctx: env.ctx, gate: env.gate, open: openLadders(env.ladders, env.ctx, env.gate) };
    },

    /**
     * The live prescription for one entry (spec 18.3: the logger reads the live one), with its ladder and status. A "finish with"
     * entry shows the target its main entry gave it. Null prescription for an exercise on no ladder.
     */
    async prescriptionFor(entryId: string, now = new Date()): Promise<EntryRx | null> {
      const entry = await d.entries.get(entryId);
      if (!entry) return null;
      const env = await ladderEnv(now);
      const ex = env.ctx.exercises.get(entry.exerciseId);
      if (!ex) return null;
      const place = placeOn(ex.id, env.ladders, entry.ladderId);
      const status = place ? ladderStatuses([place.ladder], env.ctx).get(place.ladder.id) ?? null : null;
      const session = await d.sessions.get(entry.sessionId);
      let prescription: Prescription | null;
      const stored = () => (entry.prescription && (place || entry.slot) ? fromSnapshot(entry.prescription, ex.id, place?.ladder.id ?? null, place?.index ?? null) : null);
      if (!session || session.status === 'finished') prescription = stored();
      else if (entry.transitionOf && entry.prescription && place) prescription = stored();
      else prescription = entryRx(env, entry, ex, session, session.planId ? await d.plans.get(session.planId) : undefined, openRx(env, session), await d.entries.where('sessionId').equals(session.id).toArray());
      return { entry, prescription, ladder: place?.ladder ?? null, stepIdx: place?.index ?? null, status };
    },

    /**
     * The summary's calisthenics parts (spec 10): ladder progress before → after this workout, the next prescription per
     * exercise, and which entries started a step for the first time ("Started a new step: pull-ups").
     */
    async sessionSummary(sessionId: string, now = new Date()): Promise<CaliSummary> {
      const env = await ladderEnv(now);
      const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
      const trained = new Set<string>();
      for (const e of entries) {
        const place = placeOf(e.exerciseId, env.ladders);
        if (place && env.ctx.history.entriesByExercise.get(e.exerciseId)?.some((x) => x.sessionId === sessionId)) trained.add(place.ladder.id);
      }
      const touched = env.ladders.filter((l) => trained.has(l.id));
      const session = await d.sessions.get(sessionId);
      const around = (including: boolean) => (session ? historyAround(env.ctx.history, session, including) : env.ctx.history);
      const beforeCtx = { ...env.ctx, history: around(false) };
      const before = ladderStatuses(touched, beforeCtx);
      const after = ladderStatuses(touched, { ...env.ctx, history: around(true) });
      const next = new Map<string, Prescription>();
      const planRow = session?.planId ? await d.plans.get(session.planId) : undefined;
      const started = new Set<string>();
      for (const e of entries) {
        const ex = env.ctx.exercises.get(e.exerciseId);
        if (!ex || e.transitionOf) continue;
        const p = session ? entryRx(env, e, ex, session, planRow, { deload: false, back: null }, entries) : rxFor(env, ex, false);
        if (p) next.set(e.id, p);
        const place = placeOf(ex.id, env.ladders);
        if (!place) continue;
        const step = place.ladder.steps[place.index];
        const ids = [step.exerciseId, ...(step.alts ?? [])];
        const earlier = ids.some((id) => beforeCtx.history.entriesByExercise.get(id)?.some((x) => x.sets.some((s) => s.type === 'working' || s.type === 'failure')));
        if (!earlier && trained.has(place.ladder.id)) started.add(e.id);
      }
      return { ladders: env.ladders, progress: ladderProgressLines(touched, trained, before, after), next, startedStep: started };
    },

    /** Next session's prescription for each of these exercises (the summary's "Next" lines). */
    async nextPrescriptions(exerciseIds: string[], now = new Date()): Promise<Map<string, Prescription>> {
      const env = await ladderEnv(now);
      const out = new Map<string, Prescription>();
      for (const id of exerciseIds) {
        const ex = env.ctx.exercises.get(id);
        const p = ex ? rxFor(env, ex, false) : null;
        if (p) out.set(id, p);
      }
      return out;
    },

    // ---------- warm-up, timed workouts (SPEC 7.2, 9) ----------
    /** The warm-up or cool-down items you ticked. They are never logged as sets. */
    async setTicks(sessionId: string, which: 'warmupDone' | 'cooldownDone', exerciseIds: string[]): Promise<void> {
      await d.sessions.update(sessionId, which === 'warmupDone' ? { warmupDone: exerciseIds } : { cooldownDone: exerciseIds });
    },
    /** Logs the sets you confirmed on the timer, with the band or added weight of the target. Only into an open workout. */
    async logTimed(entryId: string, values: readonly TimedValue[], now = new Date()): Promise<void> {
      const entry = await d.entries.get(entryId);
      const session = entry && (await d.sessions.get(entry.sessionId));
      const ex = entry && (await d.exercises.get(entry.exerciseId));
      if (!entry || !ex || session?.status !== 'active') return;
      const rx = entry.prescription;
      for (const v of values) await logAmount(entryId, ex, v, { weightKg: rx?.addedKg ?? null, ...(rx?.band ? { band: rx.band } : {}) }, now);
    },
    /** An AMRAP's result (SPEC 9): kept on the workout and turned into sets per exercise (CA-24). */
    async saveAmrap(sessionId: string, rounds: number, extraReps: number, now = new Date()): Promise<void> {
      const entries = (await d.entries.where('sessionId').equals(sessionId).sortBy('order')).filter((e) => e.prescription);
      await d.sessions.update(sessionId, { amrapRounds: rounds, amrapExtraReps: extraReps });
      const result = amrapToSets(rounds, extraReps, entries.map((e) => ({ key: e.id, target: e.prescription!.targets[0] ?? 0 })));
      for (const [i, { key, values }] of result.entries()) await this.logTimed(key, values.map((amount) => ({ amount, unit: entries[i].prescription!.unit })), now);
    },
    /** Your place in this workout's timer, or null. */
    async getTimerRun(sessionId: string): Promise<TimerRun | null> {
      const run = await kvGet<TimerRun>(CALI_KV.timerRun);
      return run?.sessionId === sessionId && (await d.sessions.get(sessionId))?.status === 'active' ? run : null;
    },
    async saveTimerRun(run: TimerRun): Promise<void> {
      await kvPut(CALI_KV.timerRun, run);
    },
    async endTimerRun(): Promise<void> {
      await d.kv.delete(CALI_KV.timerRun);
    },

    // ---------- greasing the groove (SPEC 15, LOGIC 10.9) ----------
    getGtg,
    saveGtg,
    /** Turns it on for an exercise you can do, half your best set at a time. */
    async startGtg(exerciseId: string, now = new Date()): Promise<void> {
      const env = await ladderEnv(now);
      const ex = gtgExercises([...env.ctx.exercises.values()], env.ctx.kit, exerciseId).find((e) => e.id === exerciseId);
      if (ex) await saveGtg({ exerciseId, setSize: gtgSuggestedSize(ex, env.ctx.history, env.ctx.today, env.ladders), dailySets: (await getGtg())?.dailySets ?? CALI_GTG_DEFAULT_SETS, on: true });
    },
    /** The setup screen: what you can choose, your goal's exercise first, each with a suggested set size. */
    async gtgChoices(now = new Date()): Promise<{ exercise: Exercise; size: number }[]> {
      const env = await ladderEnv(now);
      const goal = GOAL_BY_ID.get((await activePlan())?.goalId ?? (await kvGet<string>(CALI_KV.goal)) ?? '');
      return gtgExercises([...env.ctx.exercises.values()], env.ctx.kit, goal?.gtgExercise).map((exercise) => ({ exercise, size: gtgSuggestedSize(exercise, env.ctx.history, env.ctx.today, env.ladders) }));
    },
    /** The Home card: today's sets of your exercise. Null while GTG is off. */
    async gtgState(now = new Date()): Promise<GtgState | null> {
      // Read the tables directly, not through another async function: after one of those, Dexie no longer follows the reads
      // below, and the card would not refresh after a tap.
      const setup = ((await d.kv.get(CALI_KV.gtg))?.value ?? null) as GtgSetup;
      const exercise = setup?.on ? await d.exercises.get(setup.exerciseId) : undefined;
      if (!setup || !exercise) return null;
      const session = gtgToday(await d.sessions.where('day').equals('cali').toArray(), isoDateLocal(now));
      const entries = session ? await d.entries.where('sessionId').equals(session.id).toArray() : [];
      const mine = entries.find((e) => e.exerciseId === exercise.id);
      const sets = mine ? await d.sets.where('entryId').equals(mine.id).sortBy('order') : [];
      return { setup, exercise, done: sets.filter((s) => s.side !== 'r').length, warnings: gtgWarnings(sets) };
    },
    /**
     * One GTG set into today's session, made on the first tap and finished from the start, so it never blocks another workout
     * (decision C5). A set tomorrow goes into a new one (CA-25). Returns the new set ids, for Undo; null while GTG is off.
     */
    async logGtgSet(o: { amount?: number; formBroke?: boolean }, now = new Date()): Promise<string[] | null> {
      const setup = await getGtg();
      const ex = setup?.on ? await d.exercises.get(setup.exerciseId) : undefined;
      if (!setup || !ex) return null;
      const at = isoDateTimeLocal(now);
      const today = isoDateLocal(now);
      const entryId = await d.transaction('rw', d.sessions, d.entries, async () => {
        const open = gtgToday(await d.sessions.where('day').equals('cali').toArray(), today);
        const sessionId = open?.id ?? newId();
        if (open) await d.sessions.update(sessionId, { endedAt: at });
        else await d.sessions.add({ id: sessionId, day: 'cali', startedAt: at, endedAt: at, status: 'finished', isDeload: false, caliFocus: 'gtg' });
        const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
        const mine = entries.find((e) => e.exerciseId === ex.id);
        if (mine) return mine.id;
        const id = newId();
        await d.entries.add({ id, sessionId, exerciseId: ex.id, order: entries.length, date: today });
        return id;
      });
      return logAmount(entryId, ex, { amount: o.amount ?? setup.setSize, unit: ex.measure === 'time_s' ? 's' : 'reps' }, { weightKg: null, gtg: true, ...(o.formBroke ? { formBroke: true } : {}) }, now);
    },

    // ---------- level tests (SPEC 13, LOGIC 9) ----------
    /** Starts a level test: an open 'cali' workout with focus 'test', and the tests you picked. */
    async startTestSession(testIds: string[], now = new Date()): Promise<string> {
      const id = await startSession('cali', [], now, { caliFocus: 'test' });
      await kvPut(CALI_KV.testRun, { sessionId: id, picked: testIds, skipped: [], warmupDone: false } satisfies TestRun);
      return id;
    },
    /** The test in progress, or null when there is none (or its workout is no longer open). */
    async getTestRun(): Promise<TestRun | null> {
      const run = await kvGet<TestRun>(CALI_KV.testRun);
      if (!run) return null;
      const session = await d.sessions.get(run.sessionId);
      return session?.status === 'active' && session.caliFocus === 'test' ? run : null;
    },
    async updateTestRun(patch: Partial<Omit<TestRun, 'sessionId'>>): Promise<void> {
      const run = await kvGet<TestRun>(CALI_KV.testRun);
      if (run) await kvPut(CALI_KV.testRun, { ...run, ...patch });
    },
    async endTestRun(): Promise<void> {
      await d.kv.delete(CALI_KV.testRun);
    },
    /**
     * Saves one test result (SPEC 13.3): an entry with the test id and one working set — reps or seconds; for a highest-step test
     * the entry is the step you reached, with that step's test standard. Saving the same test again replaces it.
     */
    async saveTestResult(sessionId: string, testId: string, value: number, stepExerciseId?: string, now = new Date()): Promise<string | null> {
      const test = TEST_BY_ID.get(testId);
      const session = await d.sessions.get(sessionId);
      if (!test || !session || session.status !== 'active') return null;
      const exerciseId = test.kind === 'highest_step' ? stepExerciseId : test.exerciseId ?? undefined;
      if (!exerciseId) return null;
      let set: { reps: number | null; seconds?: number };
      if (test.kind === 'max_hold') set = { reps: null, seconds: Math.max(0, Math.round(value)) };
      else if (test.kind === 'max_reps') set = { reps: Math.max(0, Math.round(value)) };
      else {
        const ladder = LADDERS.find((l) => l.id === test.ladderId);
        const step = ladder?.steps[stepIndexOf(ladder, exerciseId)];
        if (!step) return null;
        const t = stepTestSet(step, await d.exercises.get(exerciseId));
        set = { reps: t.reps, ...(t.seconds != null ? { seconds: t.seconds } : {}) };
      }
      const entryId = newId();
      await d.transaction('rw', d.entries, d.sets, async () => {
        const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
        for (const old of entries.filter((e) => e.testId === testId)) {
          await d.sets.where('entryId').equals(old.id).delete();
          await d.entries.delete(old.id);
        }
        const order = entries.filter((e) => e.testId !== testId).reduce((m, e) => Math.max(m, e.order), -1) + 1;
        await d.entries.add({ id: entryId, sessionId, exerciseId, order, date: session.startedAt.slice(0, 10) as IsoDate, testId, ...(test.ladderId ? { ladderId: test.ladderId } : {}) });
        await d.sets.add({ id: newId(), entryId, order: 0, type: 'working', typeSource: 'manual', weightKg: null, ...set, completedAt: isoDateTimeLocal(now) });
      });
      return entryId;
    },
    /** This open test workout's results so far, by test id. */
    async openTestResults(sessionId: string): Promise<Map<string, { value: number; stepExerciseId?: string }>> {
      const entries = (await d.entries.where('sessionId').equals(sessionId).toArray()).filter((e) => e.testId);
      const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
      const out = new Map<string, { value: number; stepExerciseId?: string }>();
      for (const e of entries) {
        const test = TEST_BY_ID.get(e.testId!);
        const s = sets.find((x) => x.entryId === e.id);
        if (!test || !s) continue;
        out.set(e.testId!, { value: test.kind === 'max_hold' ? s.seconds ?? 0 : s.reps ?? 0, ...(test.kind === 'highest_step' ? { stepExerciseId: e.exerciseId } : {}) });
      }
      return out;
    },
    /** Your latest result of each test (a skipped test keeps its earlier one). */
    async latestTestResults(now = new Date()): Promise<Map<string, TestResult>> {
      return latestResults((await buildCaliHistory(isoDateLocal(now))).tests);
    },
    /** Test workouts, latest first, with their results. */
    async testHistory(now = new Date()) {
      return testSessions((await buildCaliHistory(isoDateLocal(now))).tests);
    },
    /** Everything the results screen shows for one test workout (SPEC 13.4). Null when it has no results. */
    async testReport(sessionId: string, now = new Date()): Promise<TestReport | null> {
      return reportFrom(await ladderEnv(now), sessionId);
    },
    /** Progress → Tests (SPEC 13.5): the latest test's report, a line per test over time, and the test workouts, latest first. */
    async testProgress(now = new Date()): Promise<TestProgress> {
      const env = await ladderEnv(now);
      const results = env.ctx.history.tests;
      return {
        report: results[0] ? reportFrom(env, results[0].sessionId) : null,
        trends: testTrends(results, env.testEnv, (id) => env.ctx.exercises.get(id)?.name ?? id),
        sessions: testSessions(results),
      };
    },
    /** The level test card on calisthenics Home: the first test, a retest that is due, or null (SPEC 4.1, 4.5). */
    async testCard(now = new Date()): Promise<{ kind: 'first' | 'retest'; lastTestDate: IsoDate | null } | null> {
      const today = isoDateLocal(now);
      const [history, run, settings, plan] = await Promise.all([buildCaliHistory(today), this.getTestRun(), kvGet<Settings>('settings'), activePlan()]);
      const lastTestDate = history.tests[0]?.date ?? null;
      const block = plan ? { week: blockWeek(plan, today), startedOn: plan.blockStartedOn } : null;
      const kind = testHomeCard({ lastTestDate, block, retest: settings?.cali?.retest ?? 'block', testing: run != null, today });
      return kind && { kind, lastTestDate };
    },
    /** Ladders with their lines, tests and plans for the Progress tabs, the weekly report and the recap (SPEC 16). */
    async progressData(now = new Date()): Promise<CaliProgress> {
      const [plans, env] = await Promise.all([d.plans.toArray(), ladderEnv(now)]);
      const { ladders, ctx, testEnv, prereqOverrides } = env;
      return { ladders, ctx, statuses: ladderStatuses(ladders, ctx), lines: ladderLines(ladders, ctx), testEnv, plans, prereqOverrides };
    },
    /** Your ladders (with your edits) and every test result, latest first, without reading the rest of the history. */
    async laddersAndTests(): Promise<{ ladders: Ladder[]; tests: TestResult[] }> {
      const [exercises, edits, cali] = await Promise.all([d.exercises.toArray(), kvGet<LadderEdits>(CALI_KV.ladderEdits), d.sessions.where('day').equals('cali').toArray()]);
      const sessions = cali.filter((s) => s.status === 'finished' && s.caliFocus === 'test');
      // One bulk read per workout and entry: filter() and anyOf() walk row by row, which is slow on a phone with years of history.
      const entries = (await Promise.all(sessions.map((s) => d.entries.where('sessionId').equals(s.id).toArray()))).flat();
      const sets = (await Promise.all(entries.map((e) => d.sets.where('entryId').equals(e.id).toArray()))).flat();
      const ids = new Set(exercises.map((e) => e.id));
      const { tests } = indexHistory({ sessions, entries, sets, caliIds: new Set(exercises.filter((e) => e.cali).map((e) => e.id)), stepOverrides: {}, today: '9999-12-31', testById: TEST_BY_ID });
      return { ladders: effectiveLadders(LADDERS, liveEdits(edits, (id) => ids.has(id))), tests };
    },
    /** Have you finished a calisthenics workout yet (tests count)? Progress shows the Tests tab from then on (SPEC 16.1). */
    async hasTrained(): Promise<boolean> {
      return (await d.sessions.where('day').equals('cali').toArray()).some((s) => s.status === 'finished' && s.caliFocus !== 'gtg');
    },
  };
}

export interface GtgState {
  setup: NonNullable<GtgSetup>;
  exercise: Exercise;
  done: number;
  warnings: string[];
}

export interface TestProgress {
  report: TestReport | null;
  trends: TestTrend[];
  sessions: ReturnType<typeof testSessions>;
}

export interface TestReport {
  date: IsoDate;
  profile: StrengthProfile;
  /** The profile from your earlier tests, for the faint outline; null on a first test. */
  before: StrengthProfile | null;
  lines: TestLine[];
  starting: StartingStep[];
  level: TrainingLevel | null;
  typicalSets: number | null;
  /** Starting steps and Move up are only offered on your latest test. */
  isLatest: boolean;
}

/** What Progress, the weekly report and the recap read about calisthenics beside the stored statistics (SPEC 16). */
export interface CaliProgress {
  ladders: Ladder[];
  ctx: LadderCtx;
  statuses: Map<string, LadderStatus>;
  lines: Map<string, LevelPoint[]>;
  testEnv: TestEnv;
  plans: Plan[];
  prereqOverrides: PrereqOverrides;
}

export interface LadderEnv extends PlanEnv {
  ladders: Ladder[];
  testEnv: TestEnv;
  pain: PainMark[];
  /** Your choices that open a locked ladder. */
  gate: GateOpts;
}

/** What the plan wizard asks (SPEC 14.2). */
export interface PlanInput {
  goalId: string;
  days: number;
  minutes: number;
  /** 1 = Monday … 7 = Sunday. */
  preferredDays: number[];
  /** A plan you chose yourself; otherwise the goal picks it. */
  templateId?: string | null;
  skillPractice?: boolean;
  /** Turn on greasing the groove for the goal's exercise (SPEC 14.2). */
  gtg?: boolean;
  /** The training mode you are choosing in the welcome flow, before it is saved. */
  mode?: TrainingMode | null;
}

export interface PlanRow {
  plan: Plan;
  goal: Goal | null;
  done: number;
}

export interface PlanEditorView {
  plan: Plan;
  goal: Goal | null;
  rotation: string[];
  sessions: { session: TemplateSession; resolved: ResolvedSession; edited: boolean }[];
  ladders: Ladder[];
  /** Ladders you can't train yet, with the reason. */
  locks: Map<string, string>;
}

/** A plan worked out for today. */
export interface PlanView {
  plan: Plan;
  goal: Goal | null;
  /** Week of the block, from 1; over 4 when the block has ended and no new one was started. */
  week: number;
  deload: boolean;
  over: boolean;
  back: Break;
  /** The key of the session that is next up. */
  next: string;
  sessions: ResolvedSession[];
  lastDone: Map<string, IsoDate>;
  days: WeekDay[];
  doneThisWeek: number;
  /** Skill practice, when the plan has it; no exercises while the skill still waits for its prerequisites. */
  practice: ResolvedSession | null;
  /** Show the skill practice card on Home today. */
  practiceToday: boolean;
}

export interface PlanSessionInfo {
  name: string;
  week: number;
  deload: boolean;
  /** The name of the plan's next session; null when the plan is no longer active. */
  next: string | null;
}

export interface CaliSummary {
  ladders: Ladder[];
  progress: LadderProgressLine[];
  /** Per entry id: next session's prescription. */
  next: Map<string, Prescription>;
  /** Entries that were the first time on their step. */
  startedStep: Set<string>;
}

export interface EntryRx {
  entry: Entry;
  prescription: Prescription | null;
  ladder: Ladder | null;
  stepIdx: number | null;
  status: LadderStatus | null;
}

/** A free-workout prescription (logic 5.7): 3 sets, rest by role, mid range. A deload only applies inside a plan workout. */
export function rxFor(env: LadderEnv, ex: Exercise, deload: boolean): Prescription | null {
  return prescribe({
    exercise: ex, ladders: env.ladders, ctx: env.ctx, level: 'beginner', rangeBias: 'mid', deload, pain: env.pain,
    gym: env.gym, bodyweightKg: env.bodyweightKg, muscleLabel: (m: MuscleId) => muscleLabel(m),
  });
}

export type CaliRepo = ReturnType<typeof createCaliRepo>;

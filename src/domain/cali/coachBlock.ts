// The calisthenics part of the Coach payload (calisthenics brief C9). Pure: the repo reads the history, ladders, statuses and
// plan; `today` is passed in. Only seed names are sent: a custom exercise is "Custom exercise", because its name may be personal.
import { addDays, weekStartMonday } from '../chart';
import { PAYLOAD_CAPS, type CoachCali, type CoachCaliArea, type CoachCaliLadder } from '../coachSchema';
import { CALI_CURRENT_STEP_WINDOW_DAYS } from './constants';
import { scoreOf, stepSessions, type LadderCtx, type LadderStatus } from './ladders';
import { blockWeek, weekStrip } from './plan';
import { latestResults, PROFILE_AREAS, resultsAsOf, strengthProfile, type TestEnv } from './tests';
import type { Exercise, IsoDate, Ladder, Plan, TrainingMode } from '@/types';

export const CUSTOM_EXERCISE_NAME = 'Custom exercise';

export interface CaliCoachInput {
  mode: TrainingMode;
  /** The effective ladders (with your edits). */
  ladders: readonly Ladder[];
  statuses: ReadonlyMap<string, LadderStatus>;
  ctx: Pick<LadderCtx, 'history' | 'exercises' | 'kit'>;
  testEnv: TestEnv;
  /** The active plan, its template's name and whether today is in a deload week. */
  plan: null | { plan: Pick<Plan, 'id' | 'blockNumber' | 'blockStartedOn' | 'daysPerWeek' | 'preferredDays'>; template: string; deload: boolean };
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

/** A custom calisthenics exercise is sent without its name. */
export function coachExerciseName(ex: (Pick<Exercise, 'name'> & Partial<Pick<Exercise, 'source' | 'discipline'>>) | undefined): string {
  if (!ex) return 'Exercise';
  if (ex.source === 'custom' && (ex.discipline === 'cali' || ex.discipline === 'both')) return CUSTOM_EXERCISE_NAME;
  return cut(ex.name.trim() || 'Exercise', PAYLOAD_CAPS.name);
}

const AREA: Record<(typeof PROFILE_AREAS)[number], CoachCaliArea> = { push: 'push', pull: 'pull', legs: 'legs', core: 'core', skills: 'skills' };

/**
 * The block, or null in Gym mode or with no calisthenics at all (no ladder trained in 28 days, no plan, no test and nothing this
 * week). Same input, same output: ladders by last trained (newest first), then name.
 */
export function buildCaliCoachBlock(input: CaliCoachInput, today: IsoDate): CoachCali | null {
  if (input.mode === 'gym') return null;
  const { history, exercises } = input.ctx;
  const nameOf = (id: string) => coachExerciseName(exercises.get(id));

  // ---- ladders trained in the last 28 days ----
  const from = addDays(today, -(CALI_CURRENT_STEP_WINDOW_DAYS - 1));
  const trained = input.ladders
    .map((ladder) => ({ ladder, status: input.statuses.get(ladder.id) }))
    .filter((x): x is { ladder: Ladder; status: LadderStatus } => !!x.status && x.status.lastTrained != null && x.status.lastTrained >= from && x.status.lastTrained <= today)
    .sort((a, b) => cmp(b.status.lastTrained!, a.status.lastTrained!) || cmp(a.ladder.name, b.ladder.name) || cmp(a.ladder.id, b.ladder.id))
    .slice(0, PAYLOAD_CAPS.ladders);
  const ladders: CoachCaliLadder[] = trained.map(({ ladder, status }) => {
    const step = ladder.steps[status.workingIdx];
    const next = ladder.steps[status.workingIdx + 1];
    const scores = stepSessions(step, history)
      .filter((s) => s.date <= today)
      .slice(-PAYLOAD_CAPS.ladderScores)
      .reverse()
      .map((s) => scoreOf(step, s, input.ctx));
    return {
      name: cut(ladder.name, PAYLOAD_CAPS.name),
      step: nameOf(status.workingExerciseId),
      stepNumber: status.workingIdx + 1,
      steps: ladder.steps.length,
      standard: { sets: step.standard.sets, value: step.standard.value, unit: step.range.unit, sessions: step.standard.sessions, perSide: step.standard.perSide === true },
      nextStep: next ? nameOf(next.exerciseId) : null,
      progressPct: Math.max(0, Math.min(100, Math.round(status.progress * 100))),
      readyToMoveUp: status.readyToMoveUp,
      stalled: status.stalled,
      lastScores: scores,
      lastTrained: status.lastTrained!,
    };
  });

  // ---- the latest level test, against the one before ----
  const results = history.tests.filter((r) => r.date <= today);
  let latestTest: CoachCali['latestTest'] = null;
  if (results.length > 0) {
    const { sessionId, date } = results[0];
    const now = strengthProfile(latestResults(results), input.testEnv);
    const before = strengthProfile(latestResults(resultsAsOf(results, sessionId, false)), input.testEnv);
    const areas = PROFILE_AREAS.filter((a) => now[a].from === 'test' && now[a].level != null).map((a) => {
      const level = Math.round(now[a].level!);
      const was = before[a].from === 'test' ? before[a].level : null;
      return { area: AREA[a], level, change: was == null ? null : level - Math.round(was) };
    });
    latestTest = { date, areas };
  }

  // ---- this week ----
  const monday = weekStartMonday(today);
  const thisWeek = new Map(history.sessions.filter((s) => s.day === 'cali' && s.startedAt.slice(0, 10) >= monday && s.startedAt.slice(0, 10) <= today).map((s) => [s.id, s]));
  const gtgThisWeek = { sets: 0, reps: 0, seconds: 0 };
  let workingSetsThisWeek = 0;
  for (const list of history.entriesByExercise.values()) {
    for (const e of list) {
      const s = thisWeek.get(e.sessionId);
      if (!s || s.caliFocus === 'test') continue;
      for (const set of e.sets) {
        if (s.caliFocus === 'gtg') {
          gtgThisWeek.sets += 1;
          gtgThisWeek.reps += set.reps ?? 0;
          gtgThisWeek.seconds += Math.round(set.seconds ?? 0);
        } else if (set.type === 'working') workingSetsThisWeek += 1;
      }
    }
  }

  // ---- the plan ----
  let plan: CoachCali['plan'] = null;
  if (input.plan) {
    const p = input.plan.plan;
    plan = {
      template: cut(input.plan.template, PAYLOAD_CAPS.name),
      block: p.blockNumber,
      week: blockWeek(p, today),
      deload: input.plan.deload,
      workoutsThisWeek: weekStrip(p, history.sessions, today).done,
      plannedPerWeek: p.daysPerWeek,
    };
  }

  if (!plan && ladders.length === 0 && !latestTest && thisWeek.size === 0) return null;
  return { trainingMode: input.mode, plan, ladders, latestTest, gtgThisWeek, workingSetsThisWeek };
}

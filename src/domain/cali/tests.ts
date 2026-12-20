// Level tests (docs/calisthenics/LOGIC.md 9, SPEC 13): levels, placement on ladders, the strength profile, training level,
// when a retest is due, and what the test flow and results screen show. Pure: the seed tests and ladders, the kit and today
// are passed in.
import { addDays, daysBetween } from '../chart';
import {
  CALI_DELOAD_WEEK, CALI_PULL_LEVEL_CAP_WITHOUT_PULL_UPS, CALI_RETEST_6W_DAYS, CALI_RETEST_DAYS, CALI_ROW_TEST_BELOW_PULL_UPS,
  CALI_TEST_STEP_HOLD_S, CALI_TEST_STEP_REPS_BOTH, CALI_TEST_STEP_REPS_ONE_SIDE, CALI_TRAINING_LEVEL_ADVANCED, CALI_TRAINING_LEVEL_INTERMEDIATE,
} from './constants';
import { stepIds, type LadderStatus } from './ladders';
import { cooldownItems } from './warmup';
import type { CaliSettings, Exercise, IsoDate, KitState, Ladder, LadderStep, LevelTest, PlanTemplate, StepStage, TestResult, TrainingLevel, WarmupBlock } from '@/types';

/** The order tests run in (LOGIC 9.3): dead hang, pull-ups (or rows), push-ups, dips, squat step, hollow hold, then skills. */
export const TEST_ORDER: readonly string[] = ['t_dead_hang', 't_pull_up', 't_row', 't_push_up', 't_dip', 't_squat_step', 't_hollow', 't_wall_handstand', 't_l_sit'];
const orderOf = (id: string) => {
  const i = TEST_ORDER.indexOf(id);
  return i < 0 ? TEST_ORDER.length : i;
};

export type ProfileArea = 'push' | 'pull' | 'legs' | 'core' | 'skills';
export const PROFILE_AREAS: readonly ProfileArea[] = ['push', 'pull', 'legs', 'core', 'skills'];
export const PROFILE_AREA_LABEL: Record<ProfileArea, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', skills: 'Skills' };
/** The ladder whose working step stands in for an area with no test result (LOGIC 9.6). */
export const MAIN_LADDER: Record<Exclude<ProfileArea, 'skills'>, string> = {
  push: 'push_up_ladder',
  pull: 'pull_up_ladder',
  legs: 'pistol_ladder',
  core: 'core_anti_extension_ladder',
};
/** A step's stage as a level 1–5 (LOGIC 4.5). */
export const STAGE_LEVEL: Record<StepStage, number> = { foundation: 1, beginner: 2, intermediate: 3, advanced: 4, elite: 5 };

/** The seed, as the functions here read it (effective ladders, so your own steps count). */
export interface TestEnv {
  tests: ReadonlyMap<string, LevelTest>;
  ladders: ReadonlyMap<string, Ladder>;
}

// ---------- results ----------

/** The latest result of each test, from results listed latest first. A skipped test keeps its earlier result (LOGIC 9.3). */
export function latestResults(results: readonly TestResult[]): Map<string, TestResult> {
  const out = new Map<string, TestResult>();
  for (const r of results) if (!out.has(r.testId)) out.set(r.testId, r);
  return out;
}

/** The results (latest first) as they stood around one test workout: up to and including it, or only before it. */
export function resultsAsOf(results: readonly TestResult[], sessionId: string, including: boolean): TestResult[] {
  const first = results.findIndex((r) => r.sessionId === sessionId);
  if (first < 0) return [...results];
  const rest = results.slice(first);
  return including ? rest : rest.filter((r) => r.sessionId !== sessionId);
}

/** Test workouts, latest first, each with its results. */
export function testSessions(results: readonly TestResult[]): { sessionId: string; date: IsoDate; results: TestResult[] }[] {
  const out: { sessionId: string; date: IsoDate; results: TestResult[] }[] = [];
  for (const r of results) {
    const last = out[out.length - 1];
    if (last && last.sessionId === r.sessionId) last.results.push(r);
    else out.push({ sessionId: r.sessionId, date: r.date, results: [r] });
  }
  return out;
}

// ---------- levels ----------

/** A step's index on a ladder, matching its exercise or an alt; -1 when it isn't there. */
export const stepIndexOf = (ladder: Pick<Ladder, 'steps'>, exerciseId: string): number => ladder.steps.findIndex((s) => stepIds(s).includes(exerciseId));

/**
 * The level 1–5 of a result (LOGIC 9.4): the highest level whose lower bound is at most the value. For a highest-step test, the
 * step's level from the seed; a step of your own takes the level of the nearest easier seed step. Null when it can't be told.
 */
export function levelFor(test: LevelTest, result: Pick<TestResult, 'value' | 'stepExerciseId'>, ladder?: Ladder): number | null {
  if (test.kind === 'highest_step') {
    const id = result.stepExerciseId;
    if (!id || !test.stepLevels) return null;
    if (test.stepLevels[id] != null) return test.stepLevels[id];
    if (!ladder) return null;
    for (let i = stepIndexOf(ladder, id); i >= 0; i--) {
      const lvl = stepIds(ladder.steps[i]).map((x) => test.stepLevels![x]).find((x) => x != null);
      if (lvl != null) return lvl;
    }
    return null;
  }
  const levels = test.levels ?? [];
  let level: number | null = null;
  levels.forEach((bound, i) => {
    if (result.value >= bound) level = i + 1;
  });
  return level;
}

// ---------- placement ----------

/**
 * The step a ladder's placement rules give from your latest results (LOGIC 9.5): the first rule that matches, top to bottom;
 * step 0 when results exist for the ladder's tests but no rule matches; null when none of its tests was ever taken.
 */
export function placeOnLadder(ladder: Ladder, latest: ReadonlyMap<string, TestResult>, env: TestEnv): number | null {
  if (!ladder.placement.some((r) => latest.has(r.test))) return null;
  for (const rule of ladder.placement) {
    const r = latest.get(rule.test);
    if (!r) continue;
    let target: string | null = null;
    if ('min' in rule) target = r.value >= rule.min ? rule.step : null;
    else if ('max' in rule) target = r.value <= rule.max ? rule.step : null;
    else if (rule.step === '@result') target = r.stepExerciseId ?? null;
    else if ('stepAtLeast' in rule) {
      const testLadder = env.ladders.get(env.tests.get(rule.test)?.ladderId ?? '');
      const reached = testLadder && r.stepExerciseId ? stepIndexOf(testLadder, r.stepExerciseId) : -1;
      const needed = testLadder ? stepIndexOf(testLadder, rule.stepAtLeast) : -1;
      target = reached >= 0 && needed >= 0 && reached >= needed ? rule.step : null;
    } else target = rule.step; // the test was taken at all
    if (target == null) continue;
    const idx = stepIndexOf(ladder, target);
    if (idx >= 0) return idx;
  }
  return 0;
}

/** The nearest step at or below `idx` you can do with your kit; the step itself when none below is available. */
export function nearestAvailable(ladder: Ladder, idx: number, available: (step: LadderStep) => boolean): number {
  for (let i = idx; i >= 0; i--) if (available(ladder.steps[i])) return i;
  return idx;
}

/**
 * Where your level tests place you on a ladder (LOGIC 4.1 rule 4): the highest step any of your test workouts placed you on, so
 * a weaker retest never moves a ladder down (CA-18, decision C3-1), then the nearest easier step your kit allows. Null when no test applies.
 */
export function placementOf(ladder: Ladder, results: readonly TestResult[], env: TestEnv, available: (step: LadderStep) => boolean): number | null {
  let best: number | null = null;
  for (const s of testSessions(results)) {
    const p = placeOnLadder(ladder, latestResults(resultsAsOf(results, s.sessionId, true)), env);
    if (p != null && (best == null || p > best)) best = p;
  }
  return best == null ? null : nearestAvailable(ladder, best, available);
}

// ---------- profile and training level ----------

export interface AreaLevel {
  level: number | null;
  /** 'training': no test result, so the stage of your working step on the area's main ladder. */
  from: 'test' | 'training' | null;
}
export type StrengthProfile = Record<ProfileArea, AreaLevel>;

/**
 * The strength profile (LOGIC 9.6). `trainingStage` gives the stage of your working step on an area's main ladder, or null when
 * you haven't started it; it fills an area that has no test result ("from your training").
 */
export function strengthProfile(
  latest: ReadonlyMap<string, TestResult>,
  env: TestEnv,
  trainingStage: (area: Exclude<ProfileArea, 'skills'>) => StepStage | null = () => null,
): StrengthProfile {
  const lv = (id: string): number | null => {
    const r = latest.get(id);
    const t = env.tests.get(id);
    return r && t ? levelFor(t, r, env.ladders.get(t.ladderId ?? '')) : null;
  };
  const top = (...xs: (number | null)[]): number | null => xs.reduce<number | null>((m, x) => (x == null ? m : m == null || x > m ? x : m), null);
  const cap = (x: number | null) => (x == null ? null : Math.min(CALI_PULL_LEVEL_CAP_WITHOUT_PULL_UPS, x));

  const pullUps = latest.get('t_pull_up');
  let pull: number | null;
  if (pullUps && pullUps.value >= 1) pull = lv('t_pull_up');
  else {
    const rest = top(cap(lv('t_row')), cap(lv('t_dead_hang')));
    pull = pullUps || rest != null ? Math.max(1, rest ?? 1) : null;
  }
  const tested: Record<ProfileArea, number | null> = {
    push: top(lv('t_push_up'), lv('t_dip')),
    pull,
    legs: lv('t_squat_step'),
    core: lv('t_hollow'),
    skills: top(lv('t_wall_handstand'), lv('t_l_sit')),
  };
  const out = {} as StrengthProfile;
  for (const area of PROFILE_AREAS) {
    if (tested[area] != null) out[area] = { level: tested[area], from: 'test' };
    else if (area !== 'skills' && trainingStage(area)) out[area] = { level: STAGE_LEVEL[trainingStage(area)!], from: 'training' };
    else out[area] = { level: null, from: null };
  }
  return out;
}

/** The stage of your working step on each area's main ladder, from the ladder statuses (only ladders you've started). */
export function trainingStageFrom(ladders: ReadonlyMap<string, Ladder>, statuses: ReadonlyMap<string, LadderStatus>) {
  return (area: Exclude<ProfileArea, 'skills'>): StepStage | null => {
    const ladder = ladders.get(MAIN_LADDER[area]);
    const st = statuses.get(MAIN_LADDER[area]);
    if (!ladder || !st || !st.started) return null;
    return ladder.steps[st.workingIdx]?.stage ?? null;
  };
}

/** The level in words. */
export const TRAINING_LEVEL_WORD: Readonly<Record<TrainingLevel, string>> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

/** Training level (LOGIC 9.6): the mean of push, pull, legs and core (the ones known) — below 2.5 beginner, below 4 intermediate. */
export function trainingLevel(profile: StrengthProfile): TrainingLevel | null {
  const xs = (['push', 'pull', 'legs', 'core'] as const).map((a) => profile[a].level).filter((x): x is number => x != null);
  if (xs.length === 0) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return mean < CALI_TRAINING_LEVEL_INTERMEDIATE ? 'beginner' : mean < CALI_TRAINING_LEVEL_ADVANCED ? 'intermediate' : 'advanced';
}

/** The usual number of sets per exercise in the plan templates at a level (the median slot), for "Plans will use about 3 sets". */
export function typicalSets(templates: readonly PlanTemplate[], level: TrainingLevel): number {
  const xs = templates.flatMap((t) => t.sessions.flatMap((s) => s.slots.filter((x) => x.role === 'strength').map((x) => x.sets[level]))).sort((a, b) => a - b);
  return xs.length === 0 ? 3 : xs[Math.floor((xs.length - 1) / 2)];
}

// ---------- retest ----------

/** Where you are in a plan block (C4): its week 1–4 and the day it started. Null without a plan. */
export interface BlockInfo {
  week: number;
  startedOn: IsoDate;
}

/**
 * Is a retest due (LOGIC 9.7, 11 C7)? 'block': once week 4 of a plan block has passed (unless you tested in it or since) or 28 days
 * after the last test, whichever comes first. '6w': 42 days after. 'off': never. Never before a first test (the Home card asks for that).
 */
export function retestDue(lastTestDate: IsoDate | null, block: BlockInfo | null, retest: CaliSettings['retest'], today: IsoDate): boolean {
  if (!lastTestDate || retest === 'off') return false;
  const days = daysBetween(lastTestDate, today);
  if (retest === '6w') return days >= CALI_RETEST_6W_DAYS;
  if (block && block.week > CALI_DELOAD_WEEK && lastTestDate < addDays(block.startedOn, (CALI_DELOAD_WEEK - 1) * 7)) return true;
  return days >= CALI_RETEST_DAYS;
}

/**
 * Which level test card calisthenics Home shows (SPEC 4.1, 4.5): 'first' until you have taken a test, 'retest' when one is due,
 * null otherwise and while a test is open (the resume card is there). C7 turns 'retest' into rule C7.
 */
export function testHomeCard(i: { lastTestDate: IsoDate | null; block: BlockInfo | null; retest: CaliSettings['retest']; testing: boolean; today: IsoDate }): 'first' | 'retest' | null {
  if (i.testing) return null;
  if (!i.lastTestDate) return 'first';
  return retestDue(i.lastTestDate, i.block, i.retest, i.today) ? 'retest' : null;
}

// ---------- the test flow ----------

/** Do you have the kit a test needs: one item from each group. */
export function testAvailable(test: Pick<LevelTest, 'needs'>, kit: Pick<KitState, 'items'>): boolean {
  return test.needs.every((group) => group.some((id) => kit.items.includes(id)));
}

export interface IntroRow {
  test: LevelTest;
  /** Required tests are always in; optional ones can be unticked. */
  required: boolean;
  ticked: boolean;
  /** "If you do fewer than 5 pull-ups", or null. */
  note: string | null;
}

/**
 * The intro list (SPEC 13.1): tests your kit allows, in test order. Required ones are in; dips (optional, no condition) start
 * ticked; rows join when you do fewer than 5 pull-ups or have no bar; the goal-led skill tests start unticked until goals arrive (C4).
 */
export function introRows(tests: readonly LevelTest[], kit: Pick<KitState, 'items'>): IntroRow[] {
  const pullUpTest = tests.find((t) => t.id === 't_pull_up');
  const canPull = !!pullUpTest && testAvailable(pullUpTest, kit);
  return tests
    .filter((t) => testAvailable(t, kit))
    .sort((a, b) => orderOf(a.id) - orderOf(b.id))
    .map((test) => {
      if (!test.optional) return { test, required: true, ticked: true, note: null };
      if (test.showIf === 'pull_up_below_5') return { test, required: false, ticked: true, note: canPull ? `If you do fewer than ${CALI_ROW_TEST_BELOW_PULL_UPS} pull-ups` : null };
      if (test.showIf) return { test, required: false, ticked: false, note: null };
      return { test, required: false, ticked: true, note: null };
    });
}

/**
 * The tests to run, in order, given what you picked and what this workout has so far. Rows drop out when your pull-ups today (or,
 * if you skipped them, your last result) reach 5.
 */
export function flowTests(picked: readonly string[], today: ReadonlyMap<string, TestResult>, before: ReadonlyMap<string, TestResult>): string[] {
  const pullUps = today.get('t_pull_up')?.value ?? before.get('t_pull_up')?.value;
  return [...new Set(picked)]
    .filter((id) => id !== 't_row' || pullUps == null || pullUps < CALI_ROW_TEST_BELOW_PULL_UPS)
    .sort((a, b) => orderOf(a) - orderOf(b));
}

/** The next test to do: the first in order not yet saved or skipped; null when the test is done. */
export function nextTest(order: readonly string[], done: ReadonlySet<string>): string | null {
  return order.find((id) => !done.has(id)) ?? null;
}

/** The warm-up for a test (SPEC 13.2): the general block and the wrist, shoulder and leg blocks, minus items for kit you lack. */
export const testWarmup = (blocks: readonly WarmupBlock[], kit: Pick<KitState, 'items'>): WarmupBlock[] =>
  blocks.map((b) => ({ ...b, items: cooldownItems(b.items, kit) })).filter((b) => b.items.length > 0);

/** What a step of a highest-step test asks for, and the set saved for it: 5 each side, 20 reps, or a 10 s hold. */
export function stepTestSet(step: Pick<LadderStep, 'range'>, ex: Pick<Exercise, 'unilateral'> | undefined): { reps: number | null; seconds?: number; text: string } {
  if (step.range.unit === 's') return { reps: null, seconds: CALI_TEST_STEP_HOLD_S, text: `${CALI_TEST_STEP_HOLD_S} s` };
  if (ex?.unilateral) return { reps: CALI_TEST_STEP_REPS_ONE_SIDE, text: `${CALI_TEST_STEP_REPS_ONE_SIDE} each side` };
  return { reps: CALI_TEST_STEP_REPS_BOTH, text: `${CALI_TEST_STEP_REPS_BOTH} reps` };
}

// ---------- results ----------

const SHORT_NAME: Record<string, string> = {
  t_push_up: 'Push-ups', t_pull_up: 'Pull-ups', t_row: 'Rows', t_dip: 'Dips', t_dead_hang: 'Dead hang',
  t_hollow: 'Hollow hold', t_squat_step: 'Squat', t_wall_handstand: 'Wall handstand', t_l_sit: 'L-sit',
};
/** A test's short name for result lines: "Push-ups" for "Max push-ups". */
export const testShortName = (test: Pick<LevelTest, 'id' | 'name'>): string => SHORT_NAME[test.id] ?? test.name;

/** A result in words: "17", "35 s", or the step's name. */
export function resultText(test: Pick<LevelTest, 'kind'>, r: Pick<TestResult, 'value' | 'stepExerciseId'>, nameOf: (exerciseId: string) => string): string {
  if (test.kind === 'highest_step') return r.stepExerciseId ? nameOf(r.stepExerciseId) : '—';
  return test.kind === 'max_hold' ? `${r.value} s` : String(r.value);
}

export interface TestLine {
  test: LevelTest;
  result: TestResult;
  level: number | null;
  before: TestResult | null;
  levelBefore: number | null;
  /** "Push-ups: 17, level 3" or "Push-ups 12 → 17, level 2 → 3". */
  text: string;
}

/** One line per test in this workout (SPEC 13.4), with the change since your previous result of that test. */
export function testLines(sessionResults: readonly TestResult[], earlier: ReadonlyMap<string, TestResult>, env: TestEnv, nameOf: (exerciseId: string) => string): TestLine[] {
  const out: TestLine[] = [];
  for (const result of sessionResults) {
    const test = env.tests.get(result.testId);
    if (!test) continue;
    const ladder = env.ladders.get(test.ladderId ?? '');
    const before = earlier.get(test.id) ?? null;
    const level = levelFor(test, result, ladder);
    const levelBefore = before ? levelFor(test, before, ladder) : null;
    const now = resultText(test, result, nameOf);
    const lvl = (x: number | null) => (x == null ? '' : `level ${x}`);
    const text = before
      ? `${testShortName(test)} ${resultText(test, before, nameOf)} → ${now}${level != null ? `, ${levelBefore != null && levelBefore !== level ? `${lvl(levelBefore)} → ${level}` : lvl(level)}` : ''}`
      : `${testShortName(test)}: ${now}${level != null ? `, ${lvl(level)}` : ''}`;
    out.push({ test, result, level, before, levelBefore, text });
  }
  return out.sort((a, b) => orderOf(a.test.id) - orderOf(b.test.id));
}

export interface TrendPoint {
  text: string;
  level: number | null;
  date: IsoDate;
}
export interface TestTrend {
  test: LevelTest;
  latest: TrendPoint;
  before: TrendPoint | null;
  /** Every result, oldest first: reps, seconds, or the step's place on its ladder (a step no longer there is left out). */
  values: number[];
}

/** One line per test you have taken, in test order, over all your tests (SPEC 13.5). Results come latest first. */
export function testTrends(results: readonly TestResult[], env: TestEnv, nameOf: (exerciseId: string) => string): TestTrend[] {
  const byTest = new Map<string, TestResult[]>();
  for (const r of results) byTest.set(r.testId, [...(byTest.get(r.testId) ?? []), r]);
  const out: TestTrend[] = [];
  for (const [id, rs] of byTest) {
    const test = env.tests.get(id);
    if (!test) continue;
    const ladder = env.ladders.get(test.ladderId ?? '');
    const point = (r: TestResult): TrendPoint => ({ text: resultText(test, r, nameOf), level: levelFor(test, r, ladder), date: r.date });
    const valueOf = (r: TestResult) => (test.kind !== 'highest_step' ? r.value : ladder && r.stepExerciseId ? stepIndexOf(ladder, r.stepExerciseId) : -1);
    out.push({ test, latest: point(rs[0]), before: rs[1] ? point(rs[1]) : null, values: rs.map(valueOf).filter((v) => v >= 0).reverse() });
  }
  return out.sort((a, b) => orderOf(a.test.id) - orderOf(b.test.id));
}

export type StartingAction = 'start' | 'same' | 'move_up' | 'ahead';
export interface StartingStep {
  ladder: Ladder;
  placedIdx: number;
  workingIdx: number;
  /**
   * 'start': you haven't logged this ladder, so the test sets where you start. 'same': it matches your step. 'move_up': the test
   * suggests a harder step than yours (Move up sets it). 'ahead': you've already logged past it; nothing changes (CA-18).
   */
  action: StartingAction;
}

/**
 * Your starting steps after a test (SPEC 13.4), for the ladders the test placed: the everyday ladders, plus advanced ones you've
 * started. A test never moves a ladder down: a lower placement is 'ahead' and offers nothing.
 */
export function startingSteps(ladders: readonly Ladder[], statuses: ReadonlyMap<string, LadderStatus>, placement: (ladder: Ladder) => number | null): StartingStep[] {
  const out: StartingStep[] = [];
  for (const ladder of ladders) {
    const st = statuses.get(ladder.id);
    const placedIdx = placement(ladder);
    if (!st || placedIdx == null) continue;
    const logged = st.source === 'override' || st.source === 'recent' || st.source === 'ever';
    if (ladder.advanced && !logged) continue;
    const action: StartingAction = !logged ? 'start' : placedIdx > st.workingIdx ? 'move_up' : placedIdx === st.workingIdx ? 'same' : 'ahead';
    out.push({ ladder, placedIdx, workingIdx: st.workingIdx, action });
  }
  return out;
}

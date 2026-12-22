// The AI coach (M11): what the app sends and what comes back, and the one validator for each.
// Pure and self-contained (no imports from the app), because the Netlify function imports this file too:
// the function and the app check the same rules with the same code.

/** The version the app sends (C9: 2, with calisthenics). The function still accepts 1 from phones that have not updated yet. */
export const COACH_SCHEMA_VERSION = 2;
export type CoachSchemaVersion = 1 | 2;
export const COACH_SCHEMA_VERSIONS: readonly CoachSchemaVersion[] = [1, 2];

export type CoachIsoDate = string; // YYYY-MM-DD, never a time
export type CoachWeekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export type CoachGoal = 'gain' | 'lose' | 'maintain' | 'unspecified';
/** 'cali' only from version 2; version 1 sent calisthenics workouts as 'other'. */
export type CoachDay = 'push' | 'pull' | 'legs' | 'other' | 'cali';
export type CoachSetType = 'warmup' | 'drop' | 'failure';
export type CoachPainType = 'strain' | 'joint' | 'tingling';

export interface CoachSet {
  kg: number | null;
  reps: number | null;
  rir?: number;
  /** Only when the set is not a working set. */
  type?: CoachSetType;
  side?: 'l' | 'r';
  seconds?: number;
  metres?: number;
}

export interface CoachExercise {
  name: string;
  sets: CoachSet[];
  felt: { region: string; level: 1 | 2 }[];
  pain: { region: string; severity: 1 | 2 | 3; type: CoachPainType | null }[];
}

export interface CoachLift {
  name: string;
  /** Newest first, at most 4. */
  recent: { date: CoachIsoDate; bestSet: { kg: number | null; reps: number | null }; e1rmKg: number | null }[];
  trend: 'up' | 'flat' | 'down' | 'unknown';
  prInLast14Days: boolean;
}

/** One ladder you trained in the last 28 days (C9). Names come from the seed; a custom exercise is "Custom exercise". */
export interface CoachCaliLadder {
  name: string;
  step: string;
  /** 1-based, of `steps`. */
  stepNumber: number;
  steps: number;
  /** The standard that moves you up from this step: `sets` clean sets of `value` reps or seconds, in `sessions` of the last 3 workouts. */
  standard: { sets: number; value: number; unit: 'reps' | 's'; sessions: number; perSide: boolean };
  /** The step after this one, or null at the top. */
  nextStep: string | null;
  /** 0–100: how far you are towards the standard. */
  progressPct: number;
  readyToMoveUp: boolean;
  stalled: boolean;
  /** Session scores on this step, newest first, at most 3 (the standard's value is what counts as done). */
  lastScores: number[];
  lastTrained: CoachIsoDate;
}

export type CoachCaliArea = 'push' | 'pull' | 'legs' | 'core' | 'skills';

/** The calisthenics part of the payload (C9). Only sent in Calisthenics or Both mode. */
export interface CoachCali {
  trainingMode: 'cali' | 'both';
  plan: null | {
    template: string;
    block: number;
    /** Week of the block (4 is the deload and retest week; over 4 when the block has ended). */
    week: number;
    deload: boolean;
    workoutsThisWeek: number;
    plannedPerWeek: number;
  };
  ladders: CoachCaliLadder[];
  latestTest: null | {
    date: CoachIsoDate;
    /** Levels 1–5 from the test; `change` against the test before, null when there was none. */
    areas: { area: CoachCaliArea; level: number; change: number | null }[];
  };
  gtgThisWeek: { sets: number; reps: number; seconds: number };
  /** Working sets in calisthenics workouts this week (not GTG and not level tests). */
  workingSetsThisWeek: number;
}

export interface CoachPayload {
  schemaVersion: CoachSchemaVersion;
  today: CoachIsoDate;
  weekday: CoachWeekday;
  goal: CoachGoal;
  bodyweight: { recent: { date: CoachIsoDate; kg: number }[]; avg7Kg: number | null };
  lastSession: null | { date: CoachIsoDate; day: CoachDay; exercises: CoachExercise[] };
  last14Days: { date: CoachIsoDate; day: CoachDay; exercises: number; sets: number; volumeKg: number }[];
  lifts: CoachLift[];
  weeklySets: { region: string; sets: number; targetMin: number; targetMax: number }[];
  heatmap: { under: string[]; within: string[]; over: string[] };
  pain: { kind: 'muscle' | 'joint'; location: string; side: 'l' | 'r' | 'both' | null; severity: 1 | 2 | 3; type: CoachPainType | null; date: CoachIsoDate }[];
  ruleSuggestions: { ruleId: string; title: string; reason: string }[];
  limits: { sessionsInLast28Days: number; sessionsTotal: number; daysIntoWeek: number; setsTruncated: boolean; painTruncated: boolean };
  /** Version 2 only, and only in Calisthenics or Both mode. */
  cali?: CoachCali;
}

/** Version 1 areas; version 2 adds 'skill'. */
export const COACH_AREAS_V1 = ['load', 'volume', 'balance', 'recovery', 'form', 'consistency', 'bodyweight'] as const;
export const COACH_AREAS = [...COACH_AREAS_V1, 'skill'] as const;
export type CoachArea = (typeof COACH_AREAS)[number];
export const areasFor = (v: CoachSchemaVersion): readonly CoachArea[] => (v === 1 ? COACH_AREAS_V1 : COACH_AREAS);

export interface CoachImprovement {
  title: string;
  why: string;
  action: string;
  area: CoachArea;
}

export interface CoachReply {
  /** The same version as the payload it answers. The app shows both. */
  schemaVersion: CoachSchemaVersion;
  headline: string;
  summary: string;
  wins: string[];
  improvements: CoachImprovement[];
  watchOut: string | null;
  dataNote: string | null;
}

/** Hard caps on what is sent. The payload builder cuts to these; the validator refuses anything over them. */
export const PAYLOAD_CAPS = {
  sets: 60,
  lifts: 8,
  liftSessions: 4,
  pain: 14,
  ruleSuggestions: 10,
  bodyweight: 5,
  days: 14,
  regions: 23,
  name: 80,
  ruleText: 200,
  exercises: 30,
  marksPerExercise: 46,
  ladders: 8,
  ladderScores: 3,
  testAreas: 5,
} as const;

/** Reply limits (characters and list sizes), from the M11 brief. */
export const REPLY_LIMITS = {
  headline: 90,
  summary: 400,
  wins: 3,
  win: 120,
  improvementsMin: 1,
  improvementsMax: 4,
  title: 60,
  why: 200,
  action: 160,
  watchOut: 160,
  dataNote: 120,
} as const;

export type Check<T> = { ok: true; value: T } | { ok: false; reason: string };

// ---------- small checkers ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isNumOrNull = (v: unknown, min: number, max: number): v is number | null => v === null || isNum(v, min, max);
const isInt = (v: unknown, min: number, max: number): v is number => isNum(v, min, max) && Number.isInteger(v);
const isText = (v: unknown, max: number, min = 1): v is string => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const ID = /^[a-z_]{2,40}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

class Bad extends Error {}
function need(cond: boolean, reason: string): asserts cond {
  if (!cond) throw new Bad(reason);
}
/** Refuses any key that is not in `allowed`, and requires every key in `required`. */
function keys(o: Obj, required: readonly string[], optional: readonly string[] = [], where = 'payload'): void {
  for (const k of required) need(k in o, `${where}.${k} is missing`);
  const all = new Set([...required, ...optional]);
  for (const k of Object.keys(o)) need(all.has(k), `${where}.${k} is not allowed`);
}
function list(v: unknown, max: number, where: string, min = 0): unknown[] {
  need(Array.isArray(v), `${where} must be a list`);
  need(v.length >= min && v.length <= max, `${where} must have ${min} to ${max} items`);
  return v;
}

const WEEKDAYS: readonly CoachWeekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const GOALS: readonly CoachGoal[] = ['gain', 'lose', 'maintain', 'unspecified'];
const DAYS_V1: readonly CoachDay[] = ['push', 'pull', 'legs', 'other'];
const DAYS_V2: readonly CoachDay[] = [...DAYS_V1, 'cali'];
const CALI_AREAS: readonly CoachCaliArea[] = ['push', 'pull', 'legs', 'core', 'skills'];
const SET_TYPES: readonly CoachSetType[] = ['warmup', 'drop', 'failure'];
const PAIN_TYPES: readonly CoachPainType[] = ['strain', 'joint', 'tingling'];
const KG_MAX = 1000;

function checkSet(v: unknown, where: string): void {
  need(isObj(v), `${where} must be an object`);
  keys(v, ['kg', 'reps'], ['rir', 'type', 'side', 'seconds', 'metres'], where);
  need(isNumOrNull(v.kg, -KG_MAX, KG_MAX), `${where}.kg is not a weight`);
  need(v.reps === null || isInt(v.reps, 0, 1000), `${where}.reps is not a number of reps`);
  if ('rir' in v) need(isInt(v.rir, 0, 10), `${where}.rir is not valid`);
  if ('type' in v) need(oneOf(v.type, SET_TYPES), `${where}.type is not valid`);
  if ('side' in v) need(v.side === 'l' || v.side === 'r', `${where}.side is not valid`);
  if ('seconds' in v) need(isNum(v.seconds, 0, 36_000), `${where}.seconds is not valid`);
  if ('metres' in v) need(isNum(v.metres, 0, 100_000), `${where}.metres is not valid`);
}

function checkPainType(v: unknown): boolean {
  return v === null || oneOf(v, PAIN_TYPES);
}

function checkPayload(p: unknown): asserts p is CoachPayload {
  need(isObj(p), 'payload must be an object');
  need(p.schemaVersion === 1 || p.schemaVersion === 2, 'payload.schemaVersion must be 1 or 2');
  const v2 = p.schemaVersion === 2;
  keys(p, ['schemaVersion', 'today', 'weekday', 'goal', 'bodyweight', 'lastSession', 'last14Days', 'lifts', 'weeklySets', 'heatmap', 'pain', 'ruleSuggestions', 'limits'], v2 ? ['cali'] : []);
  const DAYS = v2 ? DAYS_V2 : DAYS_V1;
  need(isDate(p.today), 'payload.today must be a date');
  need(oneOf(p.weekday, WEEKDAYS), 'payload.weekday is not valid');
  need(oneOf(p.goal, GOALS), 'payload.goal is not valid');

  const bw = p.bodyweight;
  need(isObj(bw), 'payload.bodyweight must be an object');
  keys(bw, ['recent', 'avg7Kg'], [], 'payload.bodyweight');
  list(bw.recent, PAYLOAD_CAPS.bodyweight, 'payload.bodyweight.recent').forEach((r, i) => {
    const w = `payload.bodyweight.recent[${i}]`;
    need(isObj(r), `${w} must be an object`);
    keys(r, ['date', 'kg'], [], w);
    need(isDate(r.date), `${w}.date must be a date`);
    need(isNum(r.kg, 1, 500), `${w}.kg is not a body weight`);
  });
  need(isNumOrNull(bw.avg7Kg, 1, 500), 'payload.bodyweight.avg7Kg is not a body weight');

  let setCount = 0;
  if (p.lastSession !== null) {
    const s = p.lastSession;
    need(isObj(s), 'payload.lastSession must be an object or null');
    keys(s, ['date', 'day', 'exercises'], [], 'payload.lastSession');
    need(isDate(s.date), 'payload.lastSession.date must be a date');
    need(oneOf(s.day, DAYS), 'payload.lastSession.day is not valid');
    list(s.exercises, PAYLOAD_CAPS.exercises, 'payload.lastSession.exercises').forEach((e, i) => {
      const w = `payload.lastSession.exercises[${i}]`;
      need(isObj(e), `${w} must be an object`);
      keys(e, ['name', 'sets', 'felt', 'pain'], [], w);
      need(isText(e.name, PAYLOAD_CAPS.name), `${w}.name is not valid`);
      const sets = list(e.sets, PAYLOAD_CAPS.sets, `${w}.sets`);
      sets.forEach((x, j) => checkSet(x, `${w}.sets[${j}]`));
      setCount += sets.length;
      list(e.felt, PAYLOAD_CAPS.marksPerExercise, `${w}.felt`).forEach((f, j) => {
        need(isObj(f), `${w}.felt[${j}] must be an object`);
        keys(f, ['region', 'level'], [], `${w}.felt[${j}]`);
        need(isId(f.region) && (f.level === 1 || f.level === 2), `${w}.felt[${j}] is not valid`);
      });
      list(e.pain, PAYLOAD_CAPS.marksPerExercise, `${w}.pain`).forEach((f, j) => {
        need(isObj(f), `${w}.pain[${j}] must be an object`);
        keys(f, ['region', 'severity', 'type'], [], `${w}.pain[${j}]`);
        need(isId(f.region) && isInt(f.severity, 1, 3) && checkPainType(f.type), `${w}.pain[${j}] is not valid`);
      });
    });
  }
  need(setCount <= PAYLOAD_CAPS.sets, `payload.lastSession has more than ${PAYLOAD_CAPS.sets} sets`);

  list(p.last14Days, PAYLOAD_CAPS.days * 3, 'payload.last14Days').forEach((d, i) => {
    const w = `payload.last14Days[${i}]`;
    need(isObj(d), `${w} must be an object`);
    keys(d, ['date', 'day', 'exercises', 'sets', 'volumeKg'], [], w);
    need(isDate(d.date) && oneOf(d.day, DAYS), `${w} date or day is not valid`);
    need(isInt(d.exercises, 0, 100) && isInt(d.sets, 0, 1000) && isNum(d.volumeKg, 0, 1_000_000), `${w} has a number out of range`);
  });

  list(p.lifts, PAYLOAD_CAPS.lifts, 'payload.lifts').forEach((l, i) => {
    const w = `payload.lifts[${i}]`;
    need(isObj(l), `${w} must be an object`);
    keys(l, ['name', 'recent', 'trend', 'prInLast14Days'], [], w);
    need(isText(l.name, PAYLOAD_CAPS.name), `${w}.name is not valid`);
    need(oneOf(l.trend, ['up', 'flat', 'down', 'unknown'] as const), `${w}.trend is not valid`);
    need(typeof l.prInLast14Days === 'boolean', `${w}.prInLast14Days must be true or false`);
    list(l.recent, PAYLOAD_CAPS.liftSessions, `${w}.recent`).forEach((r, j) => {
      const ww = `${w}.recent[${j}]`;
      need(isObj(r), `${ww} must be an object`);
      keys(r, ['date', 'bestSet', 'e1rmKg'], [], ww);
      need(isDate(r.date), `${ww}.date must be a date`);
      need(isNumOrNull(r.e1rmKg, 0, KG_MAX), `${ww}.e1rmKg is not valid`);
      need(isObj(r.bestSet), `${ww}.bestSet must be an object`);
      keys(r.bestSet, ['kg', 'reps'], [], `${ww}.bestSet`);
      need(isNumOrNull(r.bestSet.kg, -KG_MAX, KG_MAX) && (r.bestSet.reps === null || isInt(r.bestSet.reps, 0, 10_000)), `${ww}.bestSet is not valid`);
    });
  });

  list(p.weeklySets, PAYLOAD_CAPS.regions, 'payload.weeklySets').forEach((r, i) => {
    const w = `payload.weeklySets[${i}]`;
    need(isObj(r), `${w} must be an object`);
    keys(r, ['region', 'sets', 'targetMin', 'targetMax'], [], w);
    need(isId(r.region) && isNum(r.sets, 0, 500) && isNum(r.targetMin, 0, 100) && isNum(r.targetMax, 0, 100), `${w} is not valid`);
  });

  const h = p.heatmap;
  need(isObj(h), 'payload.heatmap must be an object');
  keys(h, ['under', 'within', 'over'], [], 'payload.heatmap');
  for (const k of ['under', 'within', 'over'] as const) list(h[k], PAYLOAD_CAPS.regions, `payload.heatmap.${k}`).forEach((x) => need(isId(x), `payload.heatmap.${k} has an unknown region`));

  list(p.pain, PAYLOAD_CAPS.pain, 'payload.pain').forEach((m, i) => {
    const w = `payload.pain[${i}]`;
    need(isObj(m), `${w} must be an object`);
    keys(m, ['kind', 'location', 'side', 'severity', 'type', 'date'], [], w);
    need((m.kind === 'muscle' || m.kind === 'joint') && isId(m.location), `${w} location is not valid`);
    need(m.side === null || m.side === 'l' || m.side === 'r' || m.side === 'both', `${w}.side is not valid`);
    need(isInt(m.severity, 1, 3) && checkPainType(m.type) && isDate(m.date), `${w} is not valid`);
  });

  list(p.ruleSuggestions, PAYLOAD_CAPS.ruleSuggestions, 'payload.ruleSuggestions').forEach((r, i) => {
    const w = `payload.ruleSuggestions[${i}]`;
    need(isObj(r), `${w} must be an object`);
    keys(r, ['ruleId', 'title', 'reason'], [], w);
    need(typeof r.ruleId === 'string' && /^[A-Z]\d{1,2}$/.test(r.ruleId), `${w}.ruleId is not valid`);
    need(isText(r.title, PAYLOAD_CAPS.ruleText) && isText(r.reason, PAYLOAD_CAPS.ruleText, 0), `${w} text is not valid`);
  });

  const lim = p.limits;
  need(isObj(lim), 'payload.limits must be an object');
  keys(lim, ['sessionsInLast28Days', 'sessionsTotal', 'daysIntoWeek', 'setsTruncated', 'painTruncated'], [], 'payload.limits');
  need(isInt(lim.sessionsInLast28Days, 0, 200) && isInt(lim.sessionsTotal, 0, 100_000) && isInt(lim.daysIntoWeek, 1, 7), 'payload.limits has a number out of range');
  need(typeof lim.setsTruncated === 'boolean' && typeof lim.painTruncated === 'boolean', 'payload.limits flags must be true or false');

  if ('cali' in p) checkCali(p.cali);
}

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

function checkCali(c: unknown): void {
  const w = 'payload.cali';
  need(isObj(c), `${w} must be an object`);
  keys(c, ['trainingMode', 'plan', 'ladders', 'latestTest', 'gtgThisWeek', 'workingSetsThisWeek'], [], w);
  need(c.trainingMode === 'cali' || c.trainingMode === 'both', `${w}.trainingMode is not valid`);
  if (c.plan !== null) {
    const pl = c.plan;
    need(isObj(pl), `${w}.plan must be an object or null`);
    keys(pl, ['template', 'block', 'week', 'deload', 'workoutsThisWeek', 'plannedPerWeek'], [], `${w}.plan`);
    need(isText(pl.template, PAYLOAD_CAPS.name), `${w}.plan.template is not valid`);
    need(isInt(pl.block, 1, 1000) && isInt(pl.week, 1, 1000) && isBool(pl.deload), `${w}.plan block or week is not valid`);
    need(isInt(pl.workoutsThisWeek, 0, 50) && isInt(pl.plannedPerWeek, 1, 7), `${w}.plan has a number out of range`);
  }
  list(c.ladders, PAYLOAD_CAPS.ladders, `${w}.ladders`).forEach((l, i) => {
    const ww = `${w}.ladders[${i}]`;
    need(isObj(l), `${ww} must be an object`);
    keys(l, ['name', 'step', 'stepNumber', 'steps', 'standard', 'nextStep', 'progressPct', 'readyToMoveUp', 'stalled', 'lastScores', 'lastTrained'], [], ww);
    need(isText(l.name, PAYLOAD_CAPS.name) && isText(l.step, PAYLOAD_CAPS.name), `${ww} name or step is not valid`);
    need(l.nextStep === null || isText(l.nextStep, PAYLOAD_CAPS.name), `${ww}.nextStep is not valid`);
    need(isInt(l.steps, 1, 50) && isInt(l.stepNumber, 1, l.steps as number), `${ww} step number is not valid`);
    need(isInt(l.progressPct, 0, 100) && isBool(l.readyToMoveUp) && isBool(l.stalled) && isDate(l.lastTrained), `${ww} is not valid`);
    const st = l.standard;
    need(isObj(st), `${ww}.standard must be an object`);
    keys(st, ['sets', 'value', 'unit', 'sessions', 'perSide'], [], `${ww}.standard`);
    need(isInt(st.sets, 1, 20) && isNum(st.value, 1, 3600) && (st.unit === 'reps' || st.unit === 's') && isInt(st.sessions, 1, 10) && isBool(st.perSide), `${ww}.standard is not valid`);
    list(l.lastScores, PAYLOAD_CAPS.ladderScores, `${ww}.lastScores`).forEach((x) => need(isNum(x, 0, 3600), `${ww}.lastScores has a number out of range`));
  });
  if (c.latestTest !== null) {
    const t = c.latestTest;
    need(isObj(t), `${w}.latestTest must be an object or null`);
    keys(t, ['date', 'areas'], [], `${w}.latestTest`);
    need(isDate(t.date), `${w}.latestTest.date must be a date`);
    list(t.areas, PAYLOAD_CAPS.testAreas, `${w}.latestTest.areas`).forEach((a, i) => {
      const ww = `${w}.latestTest.areas[${i}]`;
      need(isObj(a), `${ww} must be an object`);
      keys(a, ['area', 'level', 'change'], [], ww);
      need(oneOf(a.area, CALI_AREAS) && isInt(a.level, 1, 5) && (a.change === null || isInt(a.change, -4, 4)), `${ww} is not valid`);
    });
  }
  const g = c.gtgThisWeek;
  need(isObj(g), `${w}.gtgThisWeek must be an object`);
  keys(g, ['sets', 'reps', 'seconds'], [], `${w}.gtgThisWeek`);
  need(isInt(g.sets, 0, 1000) && isInt(g.reps, 0, 100_000) && isInt(g.seconds, 0, 1_000_000), `${w}.gtgThisWeek has a number out of range`);
  need(isInt(c.workingSetsThisWeek, 0, 2000), `${w}.workingSetsThisWeek is out of range`);
}

/** Checks a payload. Used by the app before sending and by the function before anything reaches Gemini. */
export function validatePayload(raw: unknown): Check<CoachPayload> {
  try {
    checkPayload(raw);
    return { ok: true, value: raw };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, reason: e.message };
    throw e;
  }
}

function checkReply(r: unknown): asserts r is CoachReply {
  need(isObj(r), 'reply must be an object');
  keys(r, ['schemaVersion', 'headline', 'summary', 'wins', 'improvements', 'watchOut', 'dataNote'], [], 'reply');
  need(r.schemaVersion === 1 || r.schemaVersion === 2, 'reply.schemaVersion must be 1 or 2');
  const areas = areasFor(r.schemaVersion);
  need(isText(r.headline, REPLY_LIMITS.headline), `reply.headline must be 1 to ${REPLY_LIMITS.headline} characters`);
  need(isText(r.summary, REPLY_LIMITS.summary), `reply.summary must be 1 to ${REPLY_LIMITS.summary} characters`);
  list(r.wins, REPLY_LIMITS.wins, 'reply.wins').forEach((w, i) => need(isText(w, REPLY_LIMITS.win), `reply.wins[${i}] must be 1 to ${REPLY_LIMITS.win} characters`));
  list(r.improvements, REPLY_LIMITS.improvementsMax, 'reply.improvements', REPLY_LIMITS.improvementsMin).forEach((m, i) => {
    const w = `reply.improvements[${i}]`;
    need(isObj(m), `${w} must be an object`);
    keys(m, ['title', 'why', 'action', 'area'], [], w);
    need(isText(m.title, REPLY_LIMITS.title), `${w}.title must be 1 to ${REPLY_LIMITS.title} characters`);
    need(isText(m.why, REPLY_LIMITS.why), `${w}.why must be 1 to ${REPLY_LIMITS.why} characters`);
    need(isText(m.action, REPLY_LIMITS.action), `${w}.action must be 1 to ${REPLY_LIMITS.action} characters`);
    need(oneOf(m.area, areas), `${w}.area is not valid`);
  });
  need(r.watchOut === null || isText(r.watchOut, REPLY_LIMITS.watchOut), `reply.watchOut must be null or 1 to ${REPLY_LIMITS.watchOut} characters`);
  need(r.dataNote === null || isText(r.dataNote, REPLY_LIMITS.dataNote), `reply.dataNote must be null or 1 to ${REPLY_LIMITS.dataNote} characters`);
}

/**
 * Checks a reply. Used by the function on Gemini's output and again by the app on what the function returns. With `version`,
 * the reply must also be that version (the function asks for the payload's version).
 */
export function validateReply(raw: unknown, version?: CoachSchemaVersion): Check<CoachReply> {
  try {
    checkReply(raw);
    if (version != null && raw.schemaVersion !== version) return { ok: false, reason: `reply.schemaVersion must be ${version}` };
    return { ok: true, value: raw };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, reason: e.message };
    throw e;
  }
}

/** The JSON schema Gemini is asked to answer in, for a payload's version. Length limits are also checked by `validateReply`, because the model may ignore them. */
export const replyJsonSchema = (version: CoachSchemaVersion) => ({
  type: 'object',
  properties: {
    schemaVersion: { type: 'integer', enum: [version] },
    headline: { type: 'string', description: `Plain, specific, at most ${REPLY_LIMITS.headline} characters.` },
    summary: { type: 'string', description: `At most ${REPLY_LIMITS.summary} characters.` },
    wins: { type: 'array', maxItems: REPLY_LIMITS.wins, items: { type: 'string', description: `At most ${REPLY_LIMITS.win} characters.` } },
    improvements: {
      type: 'array',
      minItems: REPLY_LIMITS.improvementsMin,
      maxItems: REPLY_LIMITS.improvementsMax,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: `At most ${REPLY_LIMITS.title} characters.` },
          why: { type: 'string', description: `At most ${REPLY_LIMITS.why} characters. Cite a number or fact from the data.` },
          action: { type: 'string', description: `At most ${REPLY_LIMITS.action} characters. One thing to do next session.` },
          area: { type: 'string', enum: [...areasFor(version)] },
        },
        required: ['title', 'why', 'action', 'area'],
        additionalProperties: false,
      },
    },
    watchOut: { type: ['string', 'null'], description: `Pain or overload, at most ${REPLY_LIMITS.watchOut} characters; null if none.` },
    dataNote: { type: ['string', 'null'], description: `When the data is thin, at most ${REPLY_LIMITS.dataNote} characters; null otherwise.` },
  },
  required: ['schemaVersion', 'headline', 'summary', 'wins', 'improvements', 'watchOut', 'dataNote'],
  additionalProperties: false,
});
/** The schema for the version the app sends. */
export const REPLY_JSON_SCHEMA = replyJsonSchema(COACH_SCHEMA_VERSION);

/** The tiny request "Test connection" sends. The function checks its settings, the passcode and the counter store, and never calls Gemini. */
export const PING_BODY = { ping: true } as const;

/** Error codes the function answers with. */
export const COACH_ERRORS = ['not_configured', 'unauthorized', 'method_not_allowed', 'unsupported_media_type', 'too_large', 'invalid_payload', 'daily_limit', 'limit_unavailable', 'rate_limited', 'blocked', 'timeout', 'upstream', 'bad_reply', 'forbidden_origin'] as const;
export type CoachErrorCode = (typeof COACH_ERRORS)[number];

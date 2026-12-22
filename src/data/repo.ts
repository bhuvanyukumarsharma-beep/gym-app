import { db, type GymDB } from './db';
import { MUSCLES, ensureSeed, muscleLabel } from './seed';
import { ensureCaliSeed, LADDERS, TEST_BY_ID } from './caliSeed';
import { CALI_KV, normaliseKit } from './caliRepo';
import { createCaliRepo } from './caliRepo';
import { bodyweightOn } from '@/domain/body';
import { entryStat, topSet } from '@/domain/calc';
import { autoWarmups, usualExercises, type PickerStat } from '@/domain/session';
import { liftSummariesOf, type LiftSummary } from '@/domain/lifts';
import type { FeedHistory } from '@/domain/feed';
import { moveItem } from '@/domain/reorder';
import { isoDateLocal, isoDateTimeLocal, newId } from '@/domain/time';
import { MEASUREMENTS, MEASUREMENT_MAX_CM, MEASUREMENT_MIN_CM, PICKER_RECENT_DAYS, STATS_VERSION, USUAL_LOOKBACK_SESSIONS } from '@/domain/constants';
import { BACKUP_APP, BACKUP_TABLES, BACKUP_VERSION, OPTIONAL_BACKUP_TABLES, validateBackup, type BackupFile } from '@/domain/backup';
import { buildCustomExercise, customExerciseId, validateCustomExercise, type ExerciseForm, type FormErrors } from '@/domain/exercises';
import { DEFAULT_GYM, normaliseGym, type GymProfile } from '@/domain/loads';
import { cleanProfileInput, GOALS, type Goal, type Profile } from '@/domain/profile';
import type { CsvSet } from '@/domain/csv';
import { POSES, type Pose } from '@/domain/photos';
import { personalMuscleWeights } from '@/domain/felt';
import { setWeightForVolume } from '@/domain/cali/volume';
import { caliStat } from '@/domain/cali/records';
import { effectiveLadders, placeOf } from '@/domain/cali/ladderEdits';
import { graduated, stepIds } from '@/domain/cali/ladders';
import { indexHistory } from '@/domain/cali/history';
import { breakSince } from '@/domain/cali/plan';
import { cleanOverrides, effectiveRegions, validateTarget } from '@/domain/targets';
import { isCaliRule, mergeSuggestions, runRules, snoozeUntil, type HistoryIndex, type RuleContext } from '@/domain/rules/engine';
import { ALL_RULES, WHEN } from '@/domain/rules/registry';
import type { RuleId } from '@/domain/rules/types';
import { addDays, weekStartMonday } from '@/domain/chart';
import type { PastEntry } from '@/domain/rules/types';
import { feltMapFromMarks, toFeltMarks } from '@/domain/felt';
import { avoidJointsFrom, newPainMark, type AvoidJoint, type NewPainInput } from '@/domain/pain';
import type { MeasurementKey } from '@/domain/bodytrend';
import { nextLatest, pushHistory, type CoachHistoryItem, type CoachInput, type CoachLatest } from '@/domain/coach';
import { validateReply, type CoachReply } from '@/domain/coachSchema';
import type { KitState, LadderEdits, MuscleId, ProgressPhoto, StepOverrides } from '@/types';
import type { BodyLog, CaliFocus, CaliSettings, Entry, EntryStat, Exercise, FeltMap, FeltMark, PainMark, IsoDate, IsoDateTime, Session, SessionDay, SetRow, Settings } from '@/types';

/** The raw material for the Muscles, Balance and Body weight tabs. Sessions are finished workouts that have stats. */
export interface ProgressInputs {
  stats: EntryStat[];
  sessions: { id: string; date: IsoDate; day: SessionDay; isDeload: boolean; caliFocus?: CaliFocus }[];
  /** Entries of those workouts, so a workout's exercises can be listed. */
  entries: { id: string; sessionId: string }[];
  felt: FeltMark[];
  pain: PainMark[];
  logs: BodyLog[];
}

export type SaveResult = { ok: true; id: string } | { ok: false; errors: FormErrors };

/** One line of the Progress list, worked out from the stored stats. */
export interface PickerStatRow extends PickerStat {
  /** Your heaviest working set from the last time you did it. */
  lastTop: SetRow | null;
}

/** The set to show as "Last: ...": heaviest working set; for bodyweight sets (no weight) the one with most reps. */
function headlineSet(sets: SetRow[]): SetRow | null {
  const top = topSet(sets);
  if (top) return top;
  const working = sets.filter((s) => s.type !== 'warmup');
  const pool = working.length ? working : sets;
  return pool.reduce<SetRow | null>((best, s) => (!best || (s.reps ?? 0) > (best.reps ?? 0) ? s : best), null);
}

export interface EntryWithSets extends Entry {
  sets: SetRow[];
}

export interface PastPerformance {
  date: string;
  sessionId: string;
  sets: SetRow[];
}

export interface NewSet {
  type?: SetRow['type'];
  /** 'manual' when you chose the type with the chip. Defaults to 'auto', which the finish-time warm-up rule may change. */
  typeSource?: SetRow['typeSource'];
  weightKg: number | null;
  reps?: number | null;
  seconds?: number;
  metres?: number;
  rir?: number;
  side?: SetRow['side'];
  note?: string;
  /** Calisthenics only (C0): a grease-the-groove set, the band used, form broke down. */
  gtg?: boolean;
  band?: string;
  formBroke?: boolean;
}

/** Calisthenics settings before you change any (calisthenics spec 17.3). */
export const DEFAULT_CALI_SETTINGS: CaliSettings = { showAdvanced: false, holdCount: 'up', countInS: 3, sounds: true, vibration: true, pairRest: 'half', retest: 'block' };

/** `trainingMode` is left unset: a fresh install has none until the welcome flow (C1/C4). */
export const DEFAULT_SETTINGS: Settings = { theme: 'system', rirEnabled: false, keepAwake: true, homeMode: 'gym', cali: DEFAULT_CALI_SETTINGS };

/** Stored settings over the defaults. The calisthenics block is merged field by field, so a partly saved one keeps its defaults. */
export function mergeSettings(stored: Partial<Settings> | undefined): Settings {
  const s = stored ?? {};
  return { ...DEFAULT_SETTINGS, ...s, cali: { ...DEFAULT_CALI_SETTINGS, ...(s.cali ?? {}) } };
}

/** The calisthenics fields a new workout can start with. */
export type CaliSessionFields = Partial<Pick<Session, 'caliFocus' | 'format' | 'formatPlan' | 'planId' | 'planSessionKey' | 'blockNumber' | 'blockWeek'>> & { isDeload?: true };
/** The plan fields of one exercise in a new workout (repo.cali.startPlanSession). */
export type PlanEntryFields = Pick<Entry, 'slotKey' | 'group' | 'ladderId' | 'slot'>;

/** The Coach's rows in `kv`. */
const COACH_KEYS = ['coach.enabled', 'coach.passcode', 'coach.latest', 'coach.history'] as const;
/** Kept out of backups: the passcode never leaves this phone, and today's cached review is already in the history. */
const NOT_BACKED_UP: ReadonlySet<string> = new Set(['coach.passcode', 'coach.latest', 'cali.testRun', 'cali.onboarding', 'cali.timerRun']);
/** The library versions: they describe the app's seed on this phone, not your data. */
const SEED_KEYS: ReadonlySet<string> = new Set(['seedVersion', 'caliSeedVersion']);

export interface CoachState {
  enabled: boolean;
  passcode: string;
  latest: CoachLatest | null;
  history: CoachHistoryItem[];
}

/** A stored review, checked again on the way out: a damaged row reads as none. */
function readCoachLatest(raw: unknown): CoachLatest | null {
  const r = raw as Partial<CoachLatest> | undefined;
  if (!r || typeof r.date !== 'string' || typeof r.payloadHash !== 'string' || typeof r.createdAt !== 'string' || !validateReply(r.reply).ok) return null;
  return { date: r.date, payloadHash: r.payloadHash, reply: r.reply as CoachReply, createdAt: r.createdAt, refreshes: typeof r.refreshes === 'number' ? r.refreshes : 0 };
}
function readCoachHistory(raw: unknown): CoachHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((h): h is CoachHistoryItem => !!h && typeof h.date === 'string' && validateReply(h.reply).ok).map((h) => ({ date: h.date, reply: h.reply }));
}

/** How many past workouts of an exercise the target rules look at. */
const PAST_COUNT = 8;
/** From this many exercises on, reading every set at once is quicker than reading them per exercise. */
const BULK_SETS_FROM = 12;

/** All database reads and writes live here. Screens never touch Dexie tables directly. */
export function createRepo(d: GymDB) {
  const sortByOrder = <T extends { order: number }>(rows: T[]) => rows.sort((a, b) => a.order - b.order);

  /**
   * Leaves out greasing-the-groove days (calisthenics spec 15, decision C5): those easy sets are no "last time", target, trend or
   * workout. They only show in History and on the GTG card.
   */
  async function withoutGtg(entries: Entry[]): Promise<Entry[]> {
    const gtg = new Set((await d.sessions.where('day').equals('cali').toArray()).filter((s) => s.caliFocus === 'gtg').map((s) => s.id));
    return gtg.size === 0 ? entries : entries.filter((e) => !gtg.has(e.sessionId));
  }
  const entriesOfExercise = async (exerciseId: string): Promise<Entry[]> => withoutGtg(await d.entries.where('exerciseId').equals(exerciseId).toArray());

  /** Entries newest first: by date, then by when their workout started (two workouts on one day), then by order in the workout. */
  async function newestFirst(entries: Entry[]): Promise<Entry[]> {
    const sessions = await d.sessions.bulkGet([...new Set(entries.map((e) => e.sessionId))]);
    const started = new Map(sessions.filter((x): x is Session => !!x).map((x) => [x.id, x.startedAt]));
    const key = (e: Entry) => `${e.date}|${started.get(e.sessionId) ?? ''}|${String(e.order).padStart(4, '0')}`;
    return [...entries].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
  }

  /** Past workouts with sets of one exercise, newest first (see `pastEntries` on the repo). */
  async function pastFor(exerciseId: string, opts: { exceptSessionId?: string; upToDate?: IsoDate; count?: number } = {}): Promise<PastEntry[]> {
    const count = opts.count ?? PAST_COUNT;
    const entries = await newestFirst(
      (await entriesOfExercise(exerciseId)).filter((e) => e.sessionId !== opts.exceptSessionId && (opts.upToDate == null || e.date <= opts.upToDate)),
    );
    const out: PastEntry[] = [];
    for (const e of entries) {
      if (out.length >= count) break;
      const sets = sortByOrder(await d.sets.where('entryId').equals(e.id).toArray());
      if (sets.length > 0) out.push({ date: e.date, sets });
    }
    return out;
  }

  /** `pastFor` for many exercises, from rows already read: the history is walked once, not once per exercise. Same results. */
  async function pastOf(ids: readonly string[], sessions: readonly Session[], entries: readonly Entry[], sets: readonly SetRow[] | null): Promise<Map<string, PastEntry[]>> {
    const out = new Map<string, PastEntry[]>(ids.map((id) => [id, []]));
    const byId = new Map(sessions.map((s) => [s.id, s]));
    const key = (e: Entry) => `${e.date}|${byId.get(e.sessionId)?.startedAt ?? ''}|${String(e.order).padStart(4, '0')}`;
    const own = new Map<string, { e: Entry; k: string }[]>(ids.map((id) => [id, []]));
    for (const e of entries) if (own.has(e.exerciseId) && byId.get(e.sessionId)?.caliFocus !== 'gtg') own.get(e.exerciseId)!.push({ e, k: key(e) });
    let byEntry: Map<string, SetRow[]> | null = null;
    if (sets) {
      byEntry = new Map();
      for (const s of sets) {
        const list = byEntry.get(s.entryId);
        if (list) list.push(s);
        else byEntry.set(s.entryId, [s]);
      }
    }
    for (const [id, list] of own) {
      list.sort((a, b) => (a.k < b.k ? 1 : a.k > b.k ? -1 : 0));
      const past = out.get(id)!;
      for (const { e } of list) {
        if (past.length >= PAST_COUNT) break;
        const rows = byEntry ? byEntry.get(e.id) ?? [] : await d.sets.where('entryId').equals(e.id).toArray();
        if (rows.length > 0) past.push({ date: e.date, sets: sortByOrder([...rows]) });
      }
    }
    return out;
  }

  /** Everything the rules read, in one go. `focus` are the exercises whose sets are loaded for the target rules. */
  async function buildContext(focus: string[] | null, now: Date, withCali: boolean): Promise<RuleContext> {
    const today = isoDateLocal(now);
    const [stats, sessions, entries, felt, pain, logs, exercises, notes, gymRow, settingsRow, profileRow] = await Promise.all([
      d.entryStats.toArray(), d.sessions.toArray(), d.entries.toArray(), d.felt.toArray(), d.pain.toArray(), d.bodyLogs.toArray(),
      d.exercises.toArray(), d.exerciseNotes.toArray(), d.kv.get('gym'), d.kv.get('settings'), d.kv.get('profile'),
    ]);
    const finished = sessions.filter((s) => s.status === 'finished');
    const ids = focus ?? [];
    const hasCali = withCali && (sessions.some((s) => s.day === 'cali') || (await d.plans.count()) > 0);
    // Every set in one read when most of them are needed; otherwise only those of the exercises in focus (decision C7: a faster start).
    const sets = hasCali || ids.length > BULK_SETS_FROM ? await d.sets.toArray() : null;
    const withStats = new Set(stats.map((s) => s.entryId));
    // Entries of finished workouts, plus any entry (even in the open workout) that has a pain mark, so S1 and S3 can see it.
    const painEntries = new Set(pain.map((p) => p.entryId).filter((x): x is string => !!x));
    const okEntries = entries.filter((e) => withStats.has(e.id) || painEntries.has(e.id));
    const okSessions = new Set(entries.filter((e) => withStats.has(e.id)).map((e) => e.sessionId));
    const statsByExercise = new Map<string, EntryStat[]>();
    for (const st of [...stats].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) statsByExercise.set(st.exerciseId, [...(statsByExercise.get(st.exerciseId) ?? []), st]);
    const past = await pastOf(ids, sessions, entries, sets);
    const history: HistoryIndex = {
      stats,
      statsByExercise,
      sessions: finished.filter((x) => okSessions.has(x.id)).map((x) => ({ id: x.id, date: x.startedAt.slice(0, 10), day: x.day, isDeload: x.isDeload })),
      entries: okEntries.map((e) => ({ id: e.id, sessionId: e.sessionId, exerciseId: e.exerciseId, date: e.date })),
      felt,
      pain,
      logs,
      past,
      openCali: sessions.filter((s) => s.status === 'active' && s.day === 'cali').map((s) => s.id),
    };
    const settings = mergeSettings(settingsRow?.value as Partial<Settings> | undefined);
    return {
      today,
      exercises: new Map(exercises.map((e) => [e.id, e])),
      regions: effectiveRegions(MUSCLES, settings.targetOverrides),
      personal: settings.countVolumeByFelt ? personalMuscleWeights(felt, stats) : undefined,
      history,
      gym: normaliseGym(gymRow?.value as Partial<GymProfile> | undefined),
      stackSteps: new Map(notes.filter((n) => n.stackStepKg != null).map((n) => [n.exerciseId, n.stackStepKg as number])),
      settings: { deloadUntil: settings.deloadUntil, lastWeeklyRunAt: settings.lastWeeklyRunAt },
      profile: readProfile(profileRow?.value),
      labels: { muscle: muscleLabel },
      focus,
      cali: hasCali ? await cali.ruleData(now, { sessions, entries, sets: sets!, exercises }) : null,
    };
  }

  /** A stored profile, checked: anything missing or wrong means no profile. */
  function readProfile(raw: unknown): Profile | null {
    const p = raw as Partial<Profile> | undefined;
    if (!p || !GOALS.includes(p.goal as Goal) || typeof p.goalSetOn !== 'string') return null;
    return { ...cleanProfileInput(p, 3000), goal: p.goal as Goal, goalSetOn: p.goalSetOn };
  }

  let profileChain: Promise<unknown> = Promise.resolve();

  async function saveProfileNow(patch: Partial<Pick<Profile, 'heightCm' | 'birthYear' | 'sex' | 'goal'>>, now: Date): Promise<Profile> {
    const old = readProfile((await d.kv.get('profile'))?.value);
    const today = isoDateLocal(now);
    const goal = patch.goal && GOALS.includes(patch.goal) ? patch.goal : old?.goal ?? 'maintain';
    const next: Profile = {
      ...cleanProfileInput({ heightCm: 'heightCm' in patch ? patch.heightCm : old?.heightCm, birthYear: 'birthYear' in patch ? patch.birthYear : old?.birthYear, sex: 'sex' in patch ? patch.sex : old?.sex }, now.getFullYear()),
      goal,
      goalSetOn: !old || goal !== old.goal ? today : old.goalSetOn,
    };
    await d.kv.put({ key: 'profile', value: next });
    await refreshSuggestions(['B1'], { now });
    return next;
  }

  // One refresh at a time, so quick edits cannot overwrite each other's results.
  let refreshChain: Promise<unknown> = Promise.resolve();

  /**
   * Runs rules and brings the stored suggestions in line (spec 5.1). `exerciseIds` limits exercise rules to those exercises;
   * omit it to look at every exercise with history. A failure here never breaks what you were doing.
   */
  function refreshSuggestions(rules: readonly RuleId[], opts: { exerciseIds?: string[]; now?: Date } = {}): Promise<void> {
    const run = async () => {
      const now = opts.now ?? new Date();
      const focus = opts.exerciseIds ?? null;
      const needsPast = rules.some((r) => /^P\d$/.test(r));
      const exerciseFocus = focus ?? (needsPast ? [...new Set((await d.entryStats.toArray()).map((x) => x.exerciseId))] : null);
      const ctx = await buildContext(exerciseFocus, now, rules.some(isCaliRule));
      const findings = runRules(ALL_RULES, ctx, rules);
      const existing = await d.suggestions.toArray();
      const { put, remove } = mergeSuggestions(existing, findings, rules, { exerciseIds: focus }, isoDateTimeLocal(now));
      await d.transaction('rw', d.suggestions, async () => {
        await d.suggestions.bulkDelete(remove);
        await d.suggestions.bulkPut(put);
      });
    };
    const next = refreshChain.then(run, run).catch((e) => console.error('suggestions: could not refresh', e));
    refreshChain = next;
    return next as Promise<void>;
  }

  /** A pain mark was added, changed or removed: S1 and S2 look again, S3 for that mark's exercise, then C5 on the calisthenics side. */
  async function refreshAfterPain(entryId: string | null, now = new Date()): Promise<void> {
    const entry = entryId ? await d.entries.get(entryId) : undefined;
    const exerciseIds = entry ? [entry.exerciseId] : [];
    // "Stop this exercise today" first: it needs no history.
    await refreshSuggestions(WHEN.painSaved.filter((r) => !isCaliRule(r)), { exerciseIds, now });
    await refreshSuggestions(WHEN.painSaved.filter(isCaliRule), { now });
  }

  /** For each session: the exercises that have at least one logged set, in session order. */
  async function loggedExercises(sessionIds: string[]): Promise<Map<string, string[]>> {
    const entries = sortByOrder(await d.entries.where('sessionId').anyOf(sessionIds).toArray());
    const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
    const withSets = new Set(sets.map((s) => s.entryId));
    const out = new Map<string, string[]>();
    for (const e of entries) {
      if (!withSets.has(e.id)) continue;
      out.set(e.sessionId, [...(out.get(e.sessionId) ?? []), e.exerciseId]);
    }
    return out;
  }

  /** Applies the automatic warm-up rule to these exercises (see domain autoWarmups). */
  async function applyWarmups(entryIds: string[]): Promise<void> {
    for (const entryId of entryIds) {
      const rows = await d.sets.where('entryId').equals(entryId).toArray();
      for (const c of autoWarmups(rows)) await d.sets.update(c.id, { type: c.type });
    }
  }

  /**
   * Works out the stored statistics (EntryStat) for these exercises from `fromDate` on ('' = from the start).
   * Only finished workouts with sets have stats; a GTG day has none, so nothing counts it. Earlier stats are read from the table, so PR flags always compare
   * against everything strictly earlier (by date, then session start, then order). Stats for entries that no
   * longer count (deleted, no sets) are removed.
   */
  async function recomputeStats(exerciseIds: string[], fromDate: IsoDate): Promise<void> {
    const unique = [...new Set(exerciseIds)];
    if (unique.length === 0) return;
    const logs = await d.bodyLogs.toArray();
    for (const exerciseId of unique) {
      const stored = await d.entryStats.where('exerciseId').equals(exerciseId).toArray();
      const ex = await d.exercises.get(exerciseId);
      const entries = await d.entries.where('exerciseId').equals(exerciseId).toArray();
      const sessions = new Map(
        (await d.sessions.bulkGet([...new Set(entries.map((e) => e.sessionId))])).filter((s): s is Session => !!s).map((s) => [s.id, s]),
      );
      const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
      const byEntry = new Map<string, SetRow[]>();
      for (const s of sets) byEntry.set(s.entryId, [...(byEntry.get(s.entryId) ?? []), s]);

      const valid = entries
        .filter((e) => sessions.get(e.sessionId)?.status === 'finished' && sessions.get(e.sessionId)?.caliFocus !== 'gtg' && (byEntry.get(e.id)?.length ?? 0) > 0)
        .sort((a, b) => {
          if (a.date !== b.date) return a.date < b.date ? -1 : 1;
          const sa = sessions.get(a.sessionId)!.startedAt;
          const sb = sessions.get(b.sessionId)!.startedAt;
          return sa !== sb ? (Date.parse(sa) < Date.parse(sb) ? -1 : 1) : a.order - b.order;
        });
      const validIds = new Set(valid.map((e) => e.id));
      const gone = stored.filter((s) => !validIds.has(s.entryId)).map((s) => s.entryId);
      if (!ex) {
        await d.entryStats.bulkDelete(stored.map((s) => s.entryId));
        continue;
      }

      const storedById = new Map(stored.map((s) => [s.entryId, s]));
      const sofar: EntryStat[] = [];
      const writes: EntryStat[] = [];
      for (const e of valid) {
        const keep = e.date < fromDate ? storedById.get(e.id) : undefined;
        if (keep) {
          sofar.push(keep);
          continue;
        }
        const rows = (byEntry.get(e.id) ?? []).sort((a, b) => a.order - b.order);
        const session = sessions.get(e.sessionId);
        const stat = entryStat(e, rows, ex, bodyweightOn(e.date, logs), sofar, (s) => setWeightForVolume(s, session, ex));
        if (ex.cali) {
          const minReps = placeOf(ex.id, LADDERS)?.ladder.steps[placeOf(ex.id, LADDERS)!.index].range.min ?? ex.repMin;
          const kept = storedById.get(e.id)?.cali?.newStep;
          stat.cali = { ...caliStat(rows, ex, minReps, sofar.map((x) => x.cali)), ...(kept ? { newStep: kept } : {}) };
        }
        sofar.push(stat);
        writes.push(stat);
      }
      await d.entryStats.bulkDelete(gone);
      await d.entryStats.bulkPut(writes);
    }
    await refreshNewSteps(unique);
  }

  /**
   * The "new step" record (calisthenics logic 8): for every ladder step these exercises sit on (as the step or an alt), the
   * workout that first met its standard carries `cali.newStep` on its stat; any other stat of that step loses it. Rebuildable.
   */
  async function refreshNewSteps(exerciseIds: string[]): Promise<void> {
    const kv = async <T>(key: string) => (await d.kv.get(key))?.value as T | undefined;
    const ladders = effectiveLadders(LADDERS, await kv<LadderEdits>(CALI_KV.ladderEdits));
    const steps = ladders.flatMap((ladder) => ladder.steps.map((step, index) => ({ ladder, index, step }))).filter(({ step }) => stepIds(step).some((id) => exerciseIds.includes(id)));
    if (steps.length === 0) return;
    const ids = [...new Set(steps.flatMap(({ step }) => stepIds(step)))];
    const entries = await d.entries.where('exerciseId').anyOf(ids).toArray();
    const sessions = (await d.sessions.bulkGet([...new Set(entries.map((e) => e.sessionId))])).filter((x): x is Session => !!x);
    const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
    const exercises = new Map((await d.exercises.bulkGet(ids)).filter((x): x is Exercise => !!x).map((x) => [x.id, x]));
    const kit: KitState = normaliseKit(await kv<Partial<KitState>>(CALI_KV.kit));
    const history = indexHistory({ sessions, entries, sets, caliIds: new Set(ids), stepOverrides: (await kv<StepOverrides>(CALI_KV.stepOverrides)) ?? {}, today: '9999-12-31', testById: TEST_BY_ID });
    const stats = new Map((await d.entryStats.where('exerciseId').anyOf(ids).toArray()).map((s) => [s.entryId, s]));
    const changed = new Map<string, EntryStat>();
    for (const { ladder, index, step } of steps) {
      const g = graduated(ladder, index, { history, exercises, kit });
      const mine = new Set(stepIds(step));
      const winner = g.done
        ? entries.filter((e) => e.sessionId === g.sessionId && mine.has(e.exerciseId) && stats.has(e.id)).sort((a, b) => a.order - b.order)[0]?.id
        : undefined;
      for (const e of entries) {
        if (!mine.has(e.exerciseId)) continue;
        const st = changed.get(e.id) ?? stats.get(e.id);
        if (!st?.cali) continue;
        const has = st.cali.newStep?.ladderId === ladder.id && st.cali.newStep.stepExerciseId === step.exerciseId;
        if (e.id === winner && !has) changed.set(e.id, { ...st, cali: { ...st.cali, newStep: { ladderId: ladder.id, stepExerciseId: step.exerciseId } } });
        else if (e.id !== winner && has) {
          const { newStep: _n, ...rest } = st.cali;
          changed.set(e.id, { ...st, cali: rest });
        }
      }
    }
    if (changed.size > 0) await d.entryStats.bulkPut([...changed.values()]);
  }

  /** Clears and recomputes every stat from the raw log. Returns how many stats there are. */
  async function rebuildAllStats(): Promise<number> {
    await d.entryStats.clear();
    const ids = (await d.entries.toArray()).map((e) => e.exerciseId);
    await recomputeStats(ids, '');
    await d.kv.put({ key: 'statsVersion', value: STATS_VERSION });
    return d.entryStats.count();
  }

  /**
   * While a workout is open nothing is reclassified or counted; once it is finished, every edit re-checks that
   * exercise's warm-ups and recomputes its statistics from that date (later PR flags can change).
   */
  async function recheckIfFinished(entryId: string): Promise<void> {
    const entry = await d.entries.get(entryId);
    const session = entry && (await d.sessions.get(entry.sessionId));
    if (entry && session?.status === 'finished' && session.caliFocus !== 'gtg') {
      await applyWarmups([entryId]);
      await recomputeStats([entry.exerciseId], entry.date);
      await refreshSuggestions(WHEN.sessionDone, { exerciseIds: [entry.exerciseId] });
    }
  }

  async function renumber(sessionId: string) {
    const rows = sortByOrder(await d.entries.where('sessionId').equals(sessionId).toArray());
    await Promise.all(rows.map((e, i) => (e.order === i ? null : d.entries.update(e.id, { order: i }))));
  }

  /**
   * A new open workout with these exercises in order. `extra` carries the calisthenics fields of a 'cali' workout, and
   * `entryFields` the plan slot of each exercise (see repo.cali).
   */
  async function startSession(day: SessionDay, exerciseIds: string[], now = new Date(), extra: CaliSessionFields = {}, entryFields: readonly PlanEntryFields[] = []): Promise<string> {
    const id = newId();
    const date = isoDateLocal(now);
    const until = ((await d.kv.get('settings'))?.value as Partial<Settings> | undefined)?.deloadUntil;
    await d.transaction('rw', d.sessions, d.entries, async () => {
      await d.sessions.add({ id, day, startedAt: isoDateTimeLocal(now), endedAt: null, status: 'active', isDeload: until != null && date <= until, ...extra });
      await d.entries.bulkAdd(exerciseIds.map((exerciseId, order) => ({ id: newId(), sessionId: id, exerciseId, order, date, ...entryFields[order] })));
    });
    // C12, "Welcome back": only a first workout after a break has anything to say.
    if (day === 'cali' && breakSince({ sessions: (await d.sessions.where('day').equals('cali').toArray()).filter((s) => s.status === 'finished') }, date)) await refreshSuggestions(WHEN.sessionStarted, { now });
    return id;
  }

  async function logSet(entryId: string, s: NewSet, now = new Date()): Promise<string> {
    const id = newId();
    const order = await d.sets.where('entryId').equals(entryId).count();
    await d.sets.add({
      id, entryId, order, type: s.type ?? 'working', typeSource: s.typeSource ?? 'auto',
      weightKg: s.weightKg, reps: s.reps ?? null, seconds: s.seconds, metres: s.metres, rir: s.rir,
      side: s.side, note: s.note,
      ...(s.gtg ? { gtg: true } : {}), ...(s.band ? { band: s.band } : {}), ...(s.formBroke ? { formBroke: true } : {}),
      completedAt: isoDateTimeLocal(now),
    });
    await d.entries.update(entryId, { doneAt: undefined }); // another set means the exercise is not done any more
    await recheckIfFinished(entryId);
    return id;
  }

  /** One "set" of a one-side-at-a-time exercise with different left and right numbers: two rows, left then right. */
  async function logSides(entryId: string, base: NewSet, left: number, right: number, now = new Date(), field: 'reps' | 'seconds' | 'metres' = 'reps'): Promise<string[]> {
    const order = await d.sets.where('entryId').equals(entryId).count();
    const completedAt = isoDateTimeLocal(now);
    const rows: SetRow[] = (['l', 'r'] as const).map((side, i) => ({
      id: newId(), entryId, order: order + i, type: base.type ?? 'working', typeSource: base.typeSource ?? 'auto',
      weightKg: base.weightKg, reps: field === 'reps' ? (side === 'l' ? left : right) : null,
      seconds: field === 'seconds' ? (side === 'l' ? left : right) : undefined,
      metres: field === 'metres' ? (side === 'l' ? left : right) : undefined,
      side, completedAt,
      ...(base.note ? { note: base.note } : {}), ...(base.gtg ? { gtg: true } : {}), ...(base.band ? { band: base.band } : {}), ...(base.formBroke ? { formBroke: true } : {}),
    }));
    await d.sets.bulkAdd(rows);
    await d.entries.update(entryId, { doneAt: undefined });
    await recheckIfFinished(entryId);
    return rows.map((r) => r.id);
  }

  const cali = createCaliRepo(d, { startSession, logSet, logSides, refreshCali: (now) => refreshSuggestions(WHEN.planChanged, { now }) });

  return {
    // ---------- calisthenics ----------
    cali,

    // ---------- setup ----------
    /** Loads the exercise library, and rebuilds the statistics once when the way they are calculated has changed. */
    async init(): Promise<void> {
      await ensureSeed(d);
      await ensureCaliSeed(d);
      if ((await d.kv.get('statsVersion'))?.value !== STATS_VERSION) await rebuildAllStats();
    },

    recomputeStats,
    rebuildAllStats,
    refreshSuggestions,

    /** Every implemented rule over all history: after a restore or loading sample data. */
    async refreshAll(now = new Date()): Promise<void> {
      await refreshSuggestions([...WHEN.painSaved, ...WHEN.sessionDone, ...WHEN.weekly], { now });
    },

    /** The app was opened: date-based rules look again (pain windows, G2, P5) and, on a new Monday, the weekly rules run (M6). */
    async openedApp(now = new Date()): Promise<void> {
      const today = isoDateLocal(now);
      const since = addDays(today, -120);
      const recent = [...new Set((await d.entryStats.where('date').aboveOrEqual(since).toArray()).map((s) => s.exerciseId))];
      await refreshSuggestions(WHEN.appOpened, { exerciseIds: recent, now });
      const monday = weekStartMonday(today);
      const settings = await this.getSettings();
      if (settings.lastWeeklyRunAt !== monday) {
        await refreshSuggestions(WHEN.weekly, { now });
        await this.saveSettings({ lastWeeklyRunAt: monday });
      }
    },

    /** Hides a suggestion: 14 days (S1: until tomorrow), unless its numbers change, which shows it again. */
    async dismissSuggestion(id: string, now = new Date()): Promise<void> {
      const row = await d.suggestions.get(id);
      if (row) await d.suggestions.update(id, { dismissedUntil: snoozeUntil(row.ruleId, isoDateLocal(now)) });
    },

    /** Accepting G2: workouts started in the next 7 days are marked as deload weeks. */
    async acceptDeload(now = new Date()): Promise<void> {
      await this.saveSettings({ deloadUntil: addDays(isoDateLocal(now), 6) });
      await refreshSuggestions(['G2'], { now });
    },

    async setSessionDeload(sessionId: string, isDeload: boolean): Promise<void> {
      await d.sessions.update(sessionId, { isDeload });
    },

    // ---------- workouts ----------
    async getActiveSession(): Promise<Session | undefined> {
      return d.sessions.where('status').equals('active').first();
    },

    startSession,

    async addExercises(sessionId: string, exerciseIds: string[]): Promise<void> {
      const session = await d.sessions.get(sessionId);
      if (!session) return;
      const existing = await d.entries.where('sessionId').equals(sessionId).toArray();
      const have = new Set(existing.map((e) => e.exerciseId));
      let order = existing.reduce((m, e) => Math.max(m, e.order), -1) + 1;
      const date = session.startedAt.slice(0, 10);
      const rows = exerciseIds.filter((x) => !have.has(x)).map((exerciseId) => ({ id: newId(), sessionId, exerciseId, order: order++, date }));
      await d.entries.bulkAdd(rows);
    },

    async removeEntry(entryId: string): Promise<void> {
      const entry = await d.entries.get(entryId);
      await d.transaction('rw', d.entries, d.sets, d.felt, d.pain, d.entryStats, async () => {
        await d.sets.where('entryId').equals(entryId).delete();
        await d.felt.where('entryId').equals(entryId).delete();
        // Pain notes are health information: keep them with the workout, just detach them from the removed exercise.
        await d.pain.where('entryId').equals(entryId).modify({ entryId: null });
        await d.entryStats.delete(entryId);
        await d.entries.delete(entryId);
      });
      if (entry) {
        await recomputeStats([entry.exerciseId], entry.date); // later PR flags may change
        await refreshSuggestions(WHEN.sessionDone, { exerciseIds: [entry.exerciseId] });
      }
    },

    /**
     * "Machine taken? Swap" for today only.
     * No sets yet: the exercise is replaced in place. Sets already logged: they stay with the original
     * exercise, and the new one is added right after it. Returns the entry to continue with.
     */
    async swapEntry(entryId: string, newExerciseId: string): Promise<string> {
      return d.transaction('rw', d.entries, d.sets, async () => {
        const entry = await d.entries.get(entryId);
        if (!entry) throw new Error('Exercise not found in this workout');
        const setCount = await d.sets.where('entryId').equals(entryId).count();
        if (setCount === 0) {
          await d.entries.update(entryId, { exerciseId: newExerciseId, swappedFromId: entry.swappedFromId ?? entry.exerciseId });
          return entryId;
        }
        const id = newId();
        await d.entries.add({
          id, sessionId: entry.sessionId, exerciseId: newExerciseId, order: entry.order + 0.5, date: entry.date,
          swappedFromId: entry.swappedFromId ?? entry.exerciseId,
          // In a plan workout the new exercise takes over the slot: its sets, rest and place in the pair.
          ...(entry.slotKey ? { slotKey: entry.slotKey } : {}), ...(entry.group ? { group: entry.group } : {}), ...(entry.slot ? { slot: entry.slot } : {}),
        });
        if (entry.group) await d.entries.update(entryId, { group: undefined });
        await renumber(entry.sessionId);
        return id;
      });
    },

    /** Ends the workout. A workout with no sets is discarded (returns false). `endedAt` overrides the end time. */
    async finishSession(sessionId: string, now = new Date(), endedAt?: IsoDateTime): Promise<boolean> {
      const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
      const setCount = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).count();
      if (setCount === 0) {
        await this.deleteSession(sessionId);
        return false;
      }
      await applyWarmups(entries.map((e) => e.id));
      await d.sessions.update(sessionId, { status: 'finished', endedAt: endedAt ?? isoDateTimeLocal(now) });
      // Statistics come after the warm-up rule and after the workout counts as finished.
      await recomputeStats(entries.map((e) => e.exerciseId), entries.reduce((m, e) => (e.date < m ? e.date : m), entries[0].date));
      await refreshSuggestions(WHEN.sessionDone, { exerciseIds: [...new Set(entries.map((e) => e.exerciseId))], now });
      return true;
    },

    /** Move one exercise card up (-1) or down (+1) in the workout. Moves past either end do nothing. */
    async moveEntry(entryId: string, delta: -1 | 1): Promise<void> {
      const entry = await d.entries.get(entryId);
      if (!entry) return;
      const rows = sortByOrder(await d.entries.where('sessionId').equals(entry.sessionId).toArray());
      const from = rows.findIndex((r) => r.id === entryId);
      const next = moveItem(rows.map((r) => r.id), from, from + delta);
      await this.reorderEntries(entry.sessionId, next);
    },

    /** Saves a full new card order (a drag). Cards not listed keep their relative order at the end. */
    async reorderEntries(sessionId: string, orderedIds: string[]): Promise<void> {
      const rows = sortByOrder(await d.entries.where('sessionId').equals(sessionId).toArray());
      const listed = new Set(orderedIds);
      const all = [...orderedIds.filter((id) => rows.some((r) => r.id === id)), ...rows.filter((r) => !listed.has(r.id)).map((r) => r.id)];
      await d.transaction('rw', d.entries, async () => {
        await Promise.all(all.map((id, i) => d.entries.update(id, { order: i })));
      });
    },

    /** "Done · next exercise". Only an exercise with sets can be done. Returns whether it was marked. */
    async markEntryDone(entryId: string, now = new Date()): Promise<boolean> {
      if ((await d.sets.where('entryId').equals(entryId).count()) === 0) return false;
      await d.entries.update(entryId, { doneAt: isoDateTimeLocal(now) });
      return true;
    },

    /** "Finish yesterday's workout?" Yes: ends it at the time of its last set. No sets: it is discarded (returns false). */
    async finishStale(sessionId: string, now = new Date()): Promise<boolean> {
      const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
      const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
      const last = sets.reduce<string | undefined>((m, s) => (m === undefined || Date.parse(s.completedAt) > Date.parse(m) ? s.completedAt : m), undefined);
      return this.finishSession(sessionId, now, last);
    },

    /** Same as last time: a new workout with the exercises of your last finished one of this day, in order. Null if there is none. */
    async startSessionLike(day: SessionDay, now = new Date()): Promise<string | null> {
      if (await this.getActiveSession()) throw new Error('A workout is already open');
      const ids = await this.lastSessionExercises(day);
      return ids.length === 0 ? null : this.startSession(day, ids, now);
    },

    /** The exercises (with logged sets) of your last finished workout of this day, in session order. */
    async lastSessionExercises(day: SessionDay): Promise<string[]> {
      const sessions = (await d.sessions.where('day').equals(day).toArray())
        .filter((s) => s.status === 'finished')
        .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
      for (const s of sessions) {
        const ids = (await loggedExercises([s.id])).get(s.id) ?? [];
        if (ids.length > 0) return ids;
      }
      return [];
    },

    async deleteSession(sessionId: string): Promise<void> {
      const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
      await d.transaction('rw', [d.sessions, d.entries, d.sets, d.felt, d.pain, d.entryStats], async () => {
        const ids = entries.map((e) => e.id);
        await d.sets.where('entryId').anyOf(ids).delete();
        await d.felt.where('entryId').anyOf(ids).delete();
        await d.entryStats.where('entryId').anyOf(ids).delete();
        await d.pain.where('sessionId').equals(sessionId).delete();
        await d.entries.where('sessionId').equals(sessionId).delete();
        await d.sessions.delete(sessionId);
      });
      // Later workouts of those exercises may have had their records changed by this one.
      if (entries.length > 0) {
        await recomputeStats(entries.map((e) => e.exerciseId), entries.reduce((m, e) => (e.date < m ? e.date : m), entries[0].date));
        await refreshSuggestions([...WHEN.painSaved, ...WHEN.sessionDone], { exerciseIds: [...new Set(entries.map((e) => e.exerciseId))] });
      }
    },

    // ---------- body map: felt and pain ----------
    /** Replaces the felt marks of one exercise. An empty map removes them. */
    async saveFelt(entryId: string, map: FeltMap, source: FeltMark['source']): Promise<void> {
      await d.transaction('rw', d.felt, async () => {
        await d.felt.where('entryId').equals(entryId).delete();
        const rows = toFeltMarks(entryId, map, source);
        if (rows.length) await d.felt.bulkPut(rows);
      });
    },

    /** The saved felt map for an exercise, or null when it was skipped. */
    async feltForEntry(entryId: string): Promise<{ map: FeltMap; source: FeltMark['source'] } | null> {
      const rows = await d.felt.where('entryId').equals(entryId).toArray();
      if (rows.length === 0) return null;
      return { map: feltMapFromMarks(rows), source: rows.some((r) => r.source === 'edited') ? 'edited' : 'default' };
    },

    async addPain(input: NewPainInput, where: { sessionId: string; entryId: string | null }, now = new Date()): Promise<string> {
      const mark = newPainMark(input, { id: newId(), sessionId: where.sessionId, entryId: where.entryId, now: isoDateTimeLocal(now) });
      await d.pain.add(mark);
      await refreshAfterPain(mark.entryId, now);
      return mark.id;
    },

    async updatePain(id: string, patch: Partial<Pick<PainMark, 'severity' | 'side' | 'type' | 'note' | 'setOrder'>>): Promise<void> {
      const clean: Partial<PainMark> = { ...patch };
      if (typeof clean.note === 'string' && !clean.note.trim()) delete clean.note;
      await d.pain.update(id, clean);
      await refreshAfterPain((await d.pain.get(id))?.entryId ?? null);
    },

    async deletePain(id: string): Promise<void> {
      const entryId = (await d.pain.get(id))?.entryId ?? null;
      await d.pain.delete(id);
      await refreshAfterPain(entryId);
    },

    async painForSession(sessionId: string): Promise<PainMark[]> {
      return (await d.pain.where('sessionId').equals(sessionId).toArray()).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    },

    /** Joints to keep out of swaps: recent, at least moderate pain (domain/pain.ts has the rule). */
    async avoidJoints(now = new Date()): Promise<AvoidJoint[]> {
      const marks = (await d.pain.toArray()).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)); // oldest first, so the subtitle reads the same each time
      return avoidJointsFrom(marks, isoDateLocal(now));
    },

    // ---------- sets ----------
    logSet,
    logSides,

    /** Editing a set's type yourself makes it manual, so the automatic warm-up rule leaves it alone. */
    async updateSet(id: string, patch: Partial<Omit<SetRow, 'id' | 'entryId'>>): Promise<void> {
      const old = await d.sets.get(id);
      if (!old) return;
      const next = patch.type !== undefined && patch.type !== old.type ? { ...patch, typeSource: 'manual' as const } : patch;
      await d.sets.update(id, next);
      await recheckIfFinished(old.entryId);
    },
    async deleteSet(id: string): Promise<void> {
      const s = await d.sets.get(id);
      if (!s) return;
      await d.sets.delete(id);
      const rest = sortByOrder(await d.sets.where('entryId').equals(s.entryId).toArray());
      await Promise.all(rest.map((r, i) => (r.order === i ? null : d.sets.update(r.id, { order: i }))));
      await recheckIfFinished(s.entryId);
      if (s.gtg) await this.dropEmptyGtgDay(s.entryId);
    },

    /** A GTG day is finished from its first set, so one with no sets left goes away, as an empty workout does on Finish. */
    async dropEmptyGtgDay(entryId: string): Promise<void> {
      const sessionId = (await d.entries.get(entryId))?.sessionId;
      if (!sessionId || (await d.sessions.get(sessionId))?.caliFocus !== 'gtg') return;
      const ids = (await d.entries.where('sessionId').equals(sessionId).toArray()).map((e) => e.id);
      if ((await d.sets.where('entryId').anyOf(ids).count()) === 0) await this.deleteSession(sessionId);
    },

    // ---------- history lookups ----------
    /** The most recent earlier workout that included this exercise (with at least one set). */
    async previousPerformance(exerciseId: string, session: Pick<Session, 'id' | 'startedAt'>): Promise<PastPerformance | undefined> {
      const date = session.startedAt.slice(0, 10);
      const entries = await newestFirst((await entriesOfExercise(exerciseId)).filter((e) => e.sessionId !== session.id && e.date <= date));
      for (const e of entries) {
        const sets = sortByOrder(await d.sets.where('entryId').equals(e.id).toArray());
        if (sets.length > 0) return { date: e.date, sessionId: e.sessionId, sets };
      }
      return undefined;
    },

    /** "Your usual" for a day type: ids in your usual order. See domain usualExercises for the rule. */
    async usualFor(day: SessionDay): Promise<string[]> {
      const sessions = (await d.sessions.where('day').equals(day).toArray())
        .filter((s) => s.status === 'finished')
        .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
        .slice(0, USUAL_LOOKBACK_SESSIONS);
      const logged = await loggedExercises(sessions.map((s) => s.id));
      return usualExercises(sessions.filter((s) => (logged.get(s.id) ?? []).length > 0), logged, day);
    },

    /** Per exercise: sessions in the last 56 days, last date, and the top set from last time. One pass, for the picker. */
    async pickerStats(now = new Date()): Promise<Map<string, PickerStatRow>> {
      const cutoff = isoDateLocal(new Date(now.getTime() - PICKER_RECENT_DAYS * 86_400_000));
      const [all, sets] = await Promise.all([d.entries.toArray(), d.sets.toArray()]);
      const entries = await withoutGtg(all);
      const byEntry = new Map<string, SetRow[]>();
      for (const s of sets) byEntry.set(s.entryId, [...(byEntry.get(s.entryId) ?? []), s]);
      const recent = new Map<string, Set<string>>();
      const out = new Map<string, PickerStatRow>();
      for (const e of entries) {
        const mine = byEntry.get(e.id);
        if (!mine || mine.length === 0) continue;
        const cur = out.get(e.exerciseId) ?? { recentSessions: 0, lastDate: null, lastTop: null };
        if (e.date >= cutoff) {
          const seen = recent.get(e.exerciseId) ?? new Set<string>();
          seen.add(e.sessionId);
          recent.set(e.exerciseId, seen);
          cur.recentSessions = seen.size;
        }
        if (cur.lastDate == null || e.date > cur.lastDate) {
          cur.lastDate = e.date;
          cur.lastTop = headlineSet(mine.sort((a, b) => a.order - b.order));
        }
        out.set(e.exerciseId, cur);
      }
      return out;
    },

    /** Your last few workouts of one exercise (only ones with sets), newest first. */
    async recentPerformances(exerciseId: string, count = 3): Promise<PastPerformance[]> {
      const entries = await newestFirst(await entriesOfExercise(exerciseId));
      const out: PastPerformance[] = [];
      for (const e of entries) {
        if (out.length >= count) break;
        const sets = sortByOrder(await d.sets.where('entryId').equals(e.id).toArray());
        if (sets.length > 0) out.push({ date: e.date, sessionId: e.sessionId, sets });
      }
      return out;
    },

    // ---------- your own exercises ----------
    async createCustomExercise(form: ExerciseForm, now = new Date(), rand?: () => number): Promise<SaveResult> {
      const names = (await d.exercises.toArray()).map((e) => e.name);
      const errors = validateCustomExercise(form, names);
      if (Object.keys(errors).length > 0) return { ok: false, errors };
      let id = customExerciseId(form.name, rand);
      while (await d.exercises.get(id)) id = customExerciseId(form.name, rand);
      await d.exercises.add(buildCustomExercise(form, id, isoDateTimeLocal(now)));
      return { ok: true, id };
    },

    /** Edits one of your own exercises. The id never changes. Built-in exercises cannot be edited. */
    async updateCustomExercise(id: string, form: ExerciseForm, now = new Date()): Promise<SaveResult> {
      const old = await d.exercises.get(id);
      if (!old || old.source !== 'custom') return { ok: false, errors: { name: 'Only your own exercises can be edited.' } };
      const names = (await d.exercises.toArray()).filter((e) => e.id !== id).map((e) => e.name);
      const errors = validateCustomExercise(form, names);
      if (Object.keys(errors).length > 0) return { ok: false, errors };
      await d.exercises.put({ ...buildCustomExercise(form, id, isoDateTimeLocal(now), old), hidden: old.hidden });
      await recomputeStats([id], ''); // load type, muscles and the rest feed every stat of this exercise
      return { ok: true, id };
    },

    /** Deletes one of your own exercises. Refused for built-in ones and for anything with logged sets. */
    async deleteCustomExercise(id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
      const ex = await d.exercises.get(id);
      if (!ex || ex.source !== 'custom') return { ok: false, reason: 'Only your own exercises can be deleted.' };
      const entries = await d.entries.where('exerciseId').equals(id).toArray();
      const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).count();
      if (sets > 0) return { ok: false, reason: 'It has logged sets, so it cannot be deleted. Hide it instead.' };
      await d.transaction('rw', d.exercises, d.entries, d.exerciseNotes, async () => {
        await d.entries.bulkDelete(entries.map((e) => e.id));
        await d.exerciseNotes.delete(id);
        await d.exercises.delete(id);
      });
      return { ok: true };
    },

    /** Hide from the picker lists (search and Settings still show it). History is kept. */
    async setHidden(id: string, hidden: boolean): Promise<void> {
      await d.exercises.update(id, { hidden });
    },

    /** One row per exercise with stats, newest first: last date, workouts, best and latest e1RM, heaviest load, trend. */
    async liftSummaries(now = new Date()): Promise<LiftSummary[]> {
      return liftSummariesOf(await d.entryStats.toArray(), isoDateLocal(now));
    },

    /** Every stat for one exercise, oldest first. For the charts in M4. */
    async statsForExercise(exerciseId: string): Promise<EntryStat[]> {
      return (await d.entryStats.where('exerciseId').equals(exerciseId).toArray()).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    },

    /** Every stat from one date to another, inclusive. For the weekly views in M4 and M6. */
    async statsBetween(from: IsoDate, to: IsoDate): Promise<EntryStat[]> {
      return d.entryStats.where('date').between(from, to, true, true).toArray();
    },

    /** Dates of finished or open workouts marked as a deload week. */
    async deloadDates(): Promise<IsoDate[]> {
      return [...new Set((await d.sessions.toArray()).filter((s) => s.isDeload).map((s) => s.startedAt.slice(0, 10)))].sort();
    },

    async setsForEntry(entryId: string): Promise<SetRow[]> {
      return sortByOrder(await d.sets.where('entryId').equals(entryId).toArray());
    },

    /** Edited felt maps of your last  workouts of an exercise, newest first. Untouched defaults are skipped. */
    async recentFelt(exerciseId: string, count = 5): Promise<FeltMap[]> {
      const entries = (await d.entries.where('exerciseId').equals(exerciseId).toArray()).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      const out: FeltMap[] = [];
      for (const e of entries) {
        if (out.length >= count) break;
        const felt = await this.feltForEntry(e.id);
        if (felt && felt.source === 'edited') out.push(felt.map);
      }
      return out;
    },

    /** Pain marks made on an exercise (any workout), newest first. */
    async painForExercise(exerciseId: string): Promise<PainMark[]> {
      const ids = (await d.entries.where('exerciseId').equals(exerciseId).toArray()).map((e) => e.id);
      if (ids.length === 0) return [];
      return (await d.pain.where('entryId').anyOf(ids).toArray()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    /** Everything the changes feed is built from. */
    async feedHistory(): Promise<FeedHistory> {
      const [stats, sessions, pain, logs] = await Promise.all([d.entryStats.toArray(), d.sessions.toArray(), d.pain.toArray(), d.bodyLogs.toArray()]);
      return {
        stats,
        sessions: sessions.map((s) => ({ id: s.id, date: s.startedAt.slice(0, 10), isDeload: s.isDeload })),
        pain,
        weights: logs.filter((l) => l.weightKg != null).map((l) => ({ date: l.date, weightKg: l.weightKg })),
      };
    },

    /** Everything the Muscles, Balance and Body weight tabs are built from, read in one go. */
    async progressInputs(): Promise<ProgressInputs> {
      const [stats, sessions, entries, felt, pain, logs] = await Promise.all([
        d.entryStats.toArray(), d.sessions.where('status').equals('finished').toArray(), d.entries.toArray(), d.felt.toArray(), d.pain.toArray(), d.bodyLogs.toArray(),
      ]);
      const withStats = new Set(stats.map((s) => s.entryId));
      const sessionsWithStats = new Set(entries.filter((e) => withStats.has(e.id)).map((e) => e.sessionId));
      return {
        stats,
        sessions: sessions.filter((s) => sessionsWithStats.has(s.id)).map((s) => ({ id: s.id, date: s.startedAt.slice(0, 10), day: s.day, isDeload: s.isDeload, ...(s.caliFocus ? { caliFocus: s.caliFocus } : {}) })),
        entries: entries.filter((e) => withStats.has(e.id)).map((e) => ({ id: e.id, sessionId: e.sessionId })),
        felt,
        pain,
        logs,
      };
    },

    /**
     * Saves measurements (cm) for today, keeping the weight and anything else already logged today. A missing field is left alone.
     * Returns false when nothing valid was given.
     */
    async saveMeasurements(values: Partial<Record<MeasurementKey, number>>, now = new Date()): Promise<boolean> {
      const patch: Partial<Record<MeasurementKey, number>> = {};
      for (const { key } of MEASUREMENTS) {
        const v = values[key];
        if (v != null && Number.isFinite(v) && v >= MEASUREMENT_MIN_CM && v <= MEASUREMENT_MAX_CM) patch[key] = Math.round(v * 10) / 10;
      }
      if (Object.keys(patch).length === 0) return false;
      const date = isoDateLocal(now);
      const today = await d.bodyLogs.where('date').equals(date).first();
      if (today) await d.bodyLogs.update(today.id, patch);
      else await d.bodyLogs.add({ id: newId(), date, ...patch });
      return true;
    },

    // ---------- progress photos (M8) ----------
    /** Every photo, newest date first. The blobs come with them; they are small (about 150 to 300 KB). */
    async listPhotos(): Promise<ProgressPhoto[]> {
      return (await d.progressPhotos.toArray()).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.pose < b.pose ? -1 : 1));
    },

    /** The date of the newest photo set, or null before the first. */
    async lastPhotoDate(): Promise<IsoDate | null> {
      const last = await d.progressPhotos.orderBy('date').last();
      return last?.date ?? null;
    },

    /**
     * Saves a set of photos for one date. A photo of the same pose on the same date is replaced (one per pose per day).
     * The date must be a real day that is not in the future.
     */
    async addPhotos(
      input: { date: IsoDate; bodyweightKg?: number; note?: string; photos: { pose: Pose; blob: Blob }[] },
      now = new Date(),
    ): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(`${input.date}T12:00:00Z`))) return { ok: false, error: 'Pick a real date.' };
      if (input.date > isoDateLocal(now)) return { ok: false, error: 'That date is in the future.' };
      const photos = input.photos.filter((p) => POSES.includes(p.pose) && p.blob.size > 0);
      if (photos.length === 0) return { ok: false, error: 'Add at least one photo.' };
      const bw = input.bodyweightKg != null && Number.isFinite(input.bodyweightKg) && input.bodyweightKg > 0 && input.bodyweightKg < 500 ? Math.round(input.bodyweightKg * 10) / 10 : undefined;
      const note = input.note?.trim() || undefined;
      const ids: string[] = [];
      await d.transaction('rw', d.progressPhotos, async () => {
        for (const p of photos) {
          const old = await d.progressPhotos.where('date').equals(input.date).filter((x) => x.pose === p.pose).toArray();
          if (old.length > 0) await d.progressPhotos.bulkDelete(old.map((x) => x.id));
          const id = newId();
          ids.push(id);
          await d.progressPhotos.add({ id, date: input.date, pose: p.pose, blob: p.blob, bodyweightKg: bw, note });
        }
      });
      return { ok: true, ids };
    },

    async deletePhoto(id: string): Promise<void> {
      await d.progressPhotos.delete(id);
    },
    /** All photos of one date. */
    async deletePhotoSet(date: IsoDate): Promise<number> {
      const ids = (await d.progressPhotos.where('date').equals(date).toArray()).map((p) => p.id);
      await d.progressPhotos.bulkDelete(ids);
      return ids.length;
    },
    /** Puts photos back from a photo zip: kept as they are, same ids replaced. Never touches workouts. */
    async restorePhotos(photos: ProgressPhoto[]): Promise<number> {
      await d.progressPhotos.bulkPut(photos);
      return photos.length;
    },

    // ---------- notes ----------
    getNote: (exerciseId: string) => d.exerciseNotes.get(exerciseId),
    async setFormNote(exerciseId: string, text: string, now = new Date()): Promise<void> {
      const old = await d.exerciseNotes.get(exerciseId);
      const formNote = text.trim() === '' ? undefined : text;
      await d.exerciseNotes.put({ ...(old ?? {}), exerciseId, formNote, updatedAt: isoDateTimeLocal(now) });
    },

    /** The seat height, pin position... for this exercise at your gym. Empty text clears it. */
    async setMachineNote(exerciseId: string, text: string, now = new Date()): Promise<void> {
      const old = await d.exerciseNotes.get(exerciseId);
      const machineNote = text.trim() === '' ? undefined : text.trim();
      await d.exerciseNotes.put({ ...(old ?? {}), exerciseId, machineNote, updatedAt: isoDateTimeLocal(now) });
    },

    // ---------- body weight ----------
    /** One weight per day: saving again the same day replaces it and keeps any other measurements from that day. */
    async saveBodyWeight(weightKg: number, now = new Date()): Promise<void> {
      const date = isoDateLocal(now);
      const today = await d.bodyLogs.where('date').equals(date).first();
      if (today) await d.bodyLogs.update(today.id, { weightKg });
      else await d.bodyLogs.add({ id: newId(), date, weightKg });
      // Bodyweight and assisted lifts are worth more or less when your weight changes, so their stats are redone from that date.
      const later = await d.entries.where('date').aboveOrEqual(date).toArray();
      const ids = [...new Set(later.map((e) => e.exerciseId))];
      const exercises = await d.exercises.bulkGet(ids);
      const affected = exercises.filter((e): e is Exercise => !!e && (e.loadType === 'bodyweight' || e.loadType === 'assisted')).map((e) => e.id);
      await recomputeStats(affected, date);
      await refreshSuggestions(['B1'], { now });
    },

    // ---------- gym profile and targets ----------
    /** Your gym: bar, plates, dumbbell rack, stack step. Defaults fill anything missing. */
    async getGym(): Promise<GymProfile> {
      const row = await d.kv.get('gym');
      return normaliseGym(row?.value as Partial<GymProfile> | undefined);
    },
    async saveGym(gym: Partial<GymProfile>): Promise<GymProfile> {
      const next = normaliseGym({ ...(await this.getGym()), ...gym });
      await d.kv.put({ key: 'gym', value: next });
      return next;
    },
    /** One row per logged set, oldest first, for the sets.csv export. */
    async setsCsvRows(): Promise<CsvSet[]> {
      const [sessions, entries, sets, exercises, kitRow] = await Promise.all([d.sessions.toArray(), d.entries.toArray(), d.sets.toArray(), d.exercises.toArray(), d.kv.get('cali.kit')]);
      const session = new Map(sessions.map((s) => [s.id, s]));
      const entry = new Map(entries.map((e) => [e.id, e]));
      const name = new Map(exercises.map((e) => [e.id, e.name]));
      const loadType = new Map(exercises.map((e) => [e.id, e.loadType]));
      const bandName = new Map(((kitRow?.value as { bands?: { id: string; label: string }[] } | undefined)?.bands ?? []).map((b) => [b.id, b.label]));
      const rows: (CsvSet & { at: string })[] = [];
      for (const s of sets) {
        const e = entry.get(s.entryId);
        const ses = e && session.get(e.sessionId);
        if (!e || !ses) continue;
        rows.push({
          at: `${e.date}|${ses.startedAt}|${String(e.order).padStart(4, '0')}|${String(s.order).padStart(4, '0')}`,
          date: e.date,
          day: ses.day,
          exercise: name.get(e.exerciseId) ?? e.exerciseId,
          set: s.order + 1,
          type: s.type,
          side: s.side,
          weightKg: s.weightKg,
          reps: s.reps,
          seconds: s.seconds,
          metres: s.metres,
          rir: s.rir,
          note: s.note,
          mode: ses.day === 'cali' ? 'cali' : 'gym',
          focus: ses.caliFocus,
          ladder: e.ladderId,
          addedKg: ses.day === 'cali' && loadType.get(e.exerciseId) === 'bodyweight' ? s.weightKg : null,
          band: s.band ? bandName.get(s.band) ?? s.band : undefined,
          formBroke: s.formBroke,
          gtg: s.gtg,
          format: ses.day === 'cali' ? ses.format ?? 'straight' : undefined,
        });
      }
      return rows.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map(({ at: _at, ...r }) => r);
    },

    /** Your own rep range for an exercise, or null to go back to the library's. Targets for it are worked out again. */
    async setRepRange(exerciseId: string, range: { min: number; max: number } | null): Promise<{ ok: true } | { ok: false; error: string }> {
      if (range) {
        if (!Number.isInteger(range.min) || !Number.isInteger(range.max) || range.min < 1) return { ok: false, error: 'The lowest number must be at least 1.' };
        if (range.max < range.min) return { ok: false, error: 'The highest number cannot be below the lowest.' };
        if (range.max > 200) return { ok: false, error: 'The highest number cannot be above 200.' };
      }
      await d.exercises.update(exerciseId, { repRangeOverride: range ?? undefined });
      await refreshSuggestions(WHEN.sessionDone, { exerciseIds: [exerciseId] });
      return { ok: true };
    },

    /** Your own weekly set target for one muscle, or null for the default. Weekly findings are worked out again. */
    async setTarget(muscleId: MuscleId, target: { min: number; max: number } | null): Promise<{ ok: true } | { ok: false; error: string }> {
      if (target) {
        const err = validateTarget(target.min, target.max);
        if (err) return { ok: false, error: err };
      }
      const settings = await this.getSettings();
      const next = { ...(settings.targetOverrides ?? {}) };
      if (target) next[muscleId] = target;
      else delete next[muscleId];
      await this.saveSettings({ targetOverrides: cleanOverrides(next, MUSCLES) });
      await refreshSuggestions(WHEN.weekly);
      return { ok: true };
    },
    async resetTargets(): Promise<void> {
      await this.saveSettings({ targetOverrides: {} });
      await refreshSuggestions(WHEN.weekly);
    },

    /** Your goal and body details, or null until you set them. */
    async getProfile(): Promise<Profile | null> {
      return readProfile((await d.kv.get('profile'))?.value);
    },
    /**
     * Saves part of your profile. Choosing a different goal (or the first goal) starts it today, so the goal band on the
     * body weight chart begins on that day. Details out of range are dropped.
     */
    saveProfile(patch: Partial<Pick<Profile, 'heightCm' | 'birthYear' | 'sex' | 'goal'>>, now = new Date()): Promise<Profile> {
      // One save at a time: two quick saves (leaving one field, then the next) must each start from the other's result.
      const run = () => saveProfileNow(patch, now);
      const next = profileChain.then(run, run);
      profileChain = next.catch(() => undefined);
      return next;
    },

    async resetGym(): Promise<GymProfile> {
      await d.kv.delete('gym');
      return DEFAULT_GYM;
    },
    /** The stack step saved on an exercise's note (kg), or undefined. Empty or zero clears it. */
    async setStackStep(exerciseId: string, kg: number | null, now = new Date()): Promise<void> {
      const old = await d.exerciseNotes.get(exerciseId);
      const stackStepKg = kg != null && Number.isFinite(kg) && kg > 0 && kg <= 100 ? Math.round(kg * 100) / 100 : undefined;
      await d.exerciseNotes.put({ ...(old ?? {}), exerciseId, stackStepKg, updatedAt: isoDateTimeLocal(now) });
    },
    /**
     * Your past workouts of one exercise, newest first, with their sets. `exceptSessionId` leaves out the workout being planned,
     * `upToDate` ignores anything after that day. Only workouts with at least one set.
     */
    async pastEntries(exerciseId: string, opts: { exceptSessionId?: string; upToDate?: IsoDate; count?: number } = {}): Promise<PastEntry[]> {
      return pastFor(exerciseId, opts);
    },

    // ---------- settings ----------
    async getSettings(): Promise<Settings> {
      const row = await d.kv.get('settings');
      return mergeSettings(row?.value as Partial<Settings> | undefined);
    },
    async saveSettings(patch: Partial<Settings>): Promise<Settings> {
      const before = await this.getSettings();
      const next = { ...before, ...patch };
      await d.kv.put({ key: 'settings', value: next });
      if (next.cali?.retest !== before.cali?.retest || next.cali?.showAdvanced !== before.cali?.showAdvanced) await refreshSuggestions(WHEN.planChanged);
      return next;
    },

    // ---------- AI coach (M11) ----------
    /** Whether the Coach is on, the passcode saved on this phone, today's cached review and earlier ones. */
    async getCoachState(): Promise<CoachState> {
      const rows = await d.kv.bulkGet([...COACH_KEYS]);
      const [enabled, passcode, latest, history] = rows.map((r) => r?.value);
      return {
        enabled: enabled === true,
        passcode: typeof passcode === 'string' ? passcode : '',
        latest: readCoachLatest(latest),
        history: readCoachHistory(history),
      };
    },
    /** Turning the Coach off stops every request at once (the app checks this before each one). */
    async setCoachEnabled(on: boolean): Promise<void> {
      await d.kv.put({ key: 'coach.enabled', value: on });
    },
    /** Saved on this phone only: never in a backup. Empty text removes it. */
    async setCoachPasscode(text: string): Promise<void> {
      const clean = text.trim();
      if (clean) await d.kv.put({ key: 'coach.passcode', value: clean });
      else await d.kv.delete('coach.passcode');
    },
    /** Keeps a new review as today's (a second one the same day counts as the refresh) and adds it to the 14-day history. */
    async saveCoachResult(input: { today: IsoDate; payloadHash: string; reply: CoachReply }, now = new Date()): Promise<CoachLatest> {
      return d.transaction('rw', d.kv, async () => {
        const prev = readCoachLatest((await d.kv.get('coach.latest'))?.value);
        const latest = nextLatest(prev, input.today, input.payloadHash, input.reply, isoDateTimeLocal(now));
        const history = pushHistory(readCoachHistory((await d.kv.get('coach.history'))?.value), { date: input.today, reply: input.reply });
        await d.kv.bulkPut([{ key: 'coach.latest', value: latest }, { key: 'coach.history', value: history }]);
        return latest;
      });
    },
    async getCoachHistory(): Promise<CoachHistoryItem[]> {
      return readCoachHistory((await d.kv.get('coach.history'))?.value);
    },
    /** Deletes every review (today's and the history). The on/off switch and the passcode stay. */
    async clearCoachData(): Promise<void> {
      await d.kv.bulkDelete(['coach.latest', 'coach.history']);
    },
    /** What the Coach summary is built from (see domain/coach.ts). Only the newest workout's sets and felt marks are read. */
    async coachPayloadInputs(now = new Date()): Promise<CoachInput> {
      const [stats, finished, entries, pain, logs, exercises, suggestions, settings, profile] = await Promise.all([
        d.entryStats.toArray(), d.sessions.where('status').equals('finished').toArray(), d.entries.toArray(), d.pain.toArray(), d.bodyLogs.toArray(),
        d.exercises.toArray(), d.suggestions.toArray(), this.getSettings(), this.getProfile(),
      ]);
      const mode = settings.trainingMode ?? 'gym';
      const withStats = new Set(stats.map((s) => s.entryId));
      const okEntries = entries.filter((e) => withStats.has(e.id));
      const okSessions = new Set(okEntries.map((e) => e.sessionId));
      const sessions = finished.filter((s) => okSessions.has(s.id)).map((s) => ({ id: s.id, date: s.startedAt.slice(0, 10), startedAt: s.startedAt, day: s.day }));
      const newest = sessions.reduce<(typeof sessions)[number] | null>((m, s) => (!m || s.date > m.date || (s.date === m.date && s.startedAt > m.startedAt) ? s : m), null);
      const newestIds = newest ? okEntries.filter((e) => e.sessionId === newest.id).map((e) => e.id) : [];
      const [sets, felt] = await Promise.all([d.sets.where('entryId').anyOf(newestIds).toArray(), d.felt.where('entryId').anyOf(newestIds).toArray()]);
      return {
        sessions,
        entries: okEntries.map((e) => ({ id: e.id, sessionId: e.sessionId, exerciseId: e.exerciseId, order: e.order })),
        stats,
        // Only the numbers: a set's note is never read for the Coach.
        sets: sets.map((s) => ({ entryId: s.entryId, order: s.order, type: s.type, weightKg: s.weightKg, reps: s.reps, rir: s.rir, side: s.side, seconds: s.seconds, metres: s.metres })),
        felt,
        pain,
        logs: logs.map((l) => ({ date: l.date, weightKg: l.weightKg })),
        exercises: new Map(exercises.map((e) => [e.id, { name: e.name, primary: e.primary, secondary: e.secondary, category: e.category, source: e.source, discipline: e.discipline }])),
        regions: effectiveRegions(MUSCLES, settings.targetOverrides),
        goal: profile?.goal ?? null,
        suggestions,
        personal: settings.countVolumeByFelt ? personalMuscleWeights(await d.felt.toArray(), stats) : undefined,
        // C9: in Calisthenics or Both mode the payload gains the calisthenics block. Gym mode reads nothing more.
        mode,
        cali: mode === 'gym' ? null : await cali.coachInput(now),
      };
    },

    // ---------- backup ----------
    async exportBackup(now = new Date()): Promise<BackupFile> {
      const tables = {} as BackupFile['tables'];
      for (const name of [...BACKUP_TABLES, ...OPTIONAL_BACKUP_TABLES]) tables[name] = (await d[name].toArray()) as unknown as Record<string, unknown>[];
      // Seed versions and the exercise library belong to the app, not to you. The Coach passcode stays on this phone, and
      // today's cached review is already in the Coach history.
      tables.kv = tables.kv.filter((r) => !SEED_KEYS.has(r.key as string) && !NOT_BACKED_UP.has(r.key as string));
      const all = await d.exercises.toArray();
      return {
        app: BACKUP_APP,
        backupVersion: BACKUP_VERSION,
        exportedAt: isoDateTimeLocal(now),
        customExercises: all.filter((e) => e.source === 'custom') as unknown as Record<string, unknown>[],
        seedOverrides: all
          .filter((e) => e.source === 'seed' && (e.hidden || e.repRangeOverride))
          .map((e) => ({ id: e.id, hidden: e.hidden || undefined, repRangeOverride: e.repRangeOverride })),
        tables,
      };
    },

    /** Replaces everything on this phone with the backup. Caller must have asked for confirmation. */
    async importBackup(raw: unknown): Promise<{ ok: true; sessions: number } | { ok: false; error: string }> {
      const check = validateBackup(raw);
      if (!check.ok) return check;
      const b = check.data;
      // The Coach passcode belongs to this phone: it is kept through a restore, and a passcode inside a file is never taken.
      const passcode = await d.kv.get('coach.passcode');
      const tables = { ...b.tables, kv: b.tables.kv.filter((r) => !NOT_BACKED_UP.has(r.key as string)) };
      // Photos are not in this backup, so a restore must not throw them away: only the photo zip and Delete everything touch them.
      await this.wipe({ keepPhotos: true });
      await d.transaction('rw', d.tables, async () => {
        for (const name of BACKUP_TABLES) await (d[name] as unknown as { bulkPut: (r: unknown[]) => Promise<unknown> }).bulkPut(tables[name]);
        // Files made before calisthenics have no plans: that reads as no plans.
        for (const name of OPTIONAL_BACKUP_TABLES) await (d[name] as unknown as { bulkPut: (r: unknown[]) => Promise<unknown> }).bulkPut(tables[name] ?? []);
        if (passcode) await d.kv.put(passcode);
        if (b.customExercises.length) await d.exercises.bulkPut(b.customExercises as unknown as Exercise[]);
      });
      await ensureSeed(d);
      await ensureCaliSeed(d);
      for (const o of b.seedOverrides) {
        await d.exercises.update(o.id, { hidden: o.hidden ?? false, repRangeOverride: o.repRangeOverride });
      }
      await rebuildAllStats(); // stats are never exported, so they are worked out again from the log
      await this.refreshAll();
      return { ok: true, sessions: b.tables.sessions.length };
    },

    /** Deletes all workouts, notes, settings and progress photos, and loads the exercise library again. */
    async wipe(opts: { keepPhotos?: boolean } = {}): Promise<void> {
      await d.transaction('rw', d.tables, async () => {
        for (const t of d.tables) if (!(opts.keepPhotos && t.name === 'progressPhotos')) await t.clear();
      });
      await ensureSeed(d);
      await ensureCaliSeed(d);
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
export const repo: Repo = createRepo(db);

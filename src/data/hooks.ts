import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { DEFAULT_SETTINGS, repo, type EntryWithSets, type PastPerformance, type PickerStatRow } from './repo';
import { bodyweightOn } from '@/domain/body';
import { gtgHistoryText } from '@/domain/cali/gtg';
import { rowStats, sessionStats, type SessionStats } from '@/domain/session';
import { applyPainCut, computeTarget } from '@/domain/rules/target';
import type { TargetResult } from '@/domain/rules/types';
import { DEFAULT_GYM, type GymProfile } from '@/domain/loads';
import type { Profile } from '@/domain/profile';
import { personalMuscleWeights } from '@/domain/felt';
import type { PersonalWeights } from '@/domain/heat';
import { effectiveRegions } from '@/domain/targets';
import { isGymExercise } from '@/domain/exercises';
import { MUSCLES } from './seed';
import { buildCoachPayload } from '@/domain/coach';
import type { CoachPayload } from '@/domain/coachSchema';
import { createWakeLock } from '@/state/wakeLock';
import type { EntryStat, Exercise, FeltMark, MuscleRegion, ProgressPhoto, Session, SessionDay, Settings, Suggestion } from '@/types';

/**
 * The exercise library plus a lookup by id. `visible` leaves out hidden exercises. `gymAll` and `gymVisible` also leave out
 * calisthenics-only exercises: the gym picker and gym lists use those (calisthenics spec 2.2).
 */
export function useExercises() {
  const rows = useLiveQuery(() => db.exercises.toArray(), []);
  return useMemo(() => {
    const all = rows ?? [];
    const byId = new Map<string, Exercise>(all.map((e) => [e.id, e]));
    const visible = all.filter((e) => !e.hidden);
    const gymAll = all.filter(isGymExercise);
    const gymVisible = visible.filter(isGymExercise);
    return { ready: rows !== undefined, all, visible, gymAll, gymVisible, byId };
  }, [rows]);
}

export function useActiveSession(): { session: Session | undefined; ready: boolean } {
  const rows = useLiveQuery(() => db.sessions.where('status').equals('active').toArray(), []);
  return { session: rows?.[0], ready: rows !== undefined };
}

export function useSession(id: string | undefined) {
  const row = useLiveQuery(async () => (id ? (await db.sessions.get(id)) ?? null : null), [id]);
  return { session: row ?? undefined, ready: row !== undefined };
}

/** A workout's exercises in order, each with its logged sets. Updates live as you tick sets. */
export function useSessionEntries(sessionId: string | undefined) {
  const rows = useLiveQuery(async (): Promise<EntryWithSets[]> => {
    if (!sessionId) return [];
    const entries = await db.entries.where('sessionId').equals(sessionId).sortBy('order');
    const sets = await db.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
    return entries.map((e) => ({ ...e, sets: sets.filter((s) => s.entryId === e.id).sort((a, b) => a.order - b.order) }));
  }, [sessionId]);
  return { entries: rows ?? [], ready: rows !== undefined };
}

export interface SessionRow {
  session: Session;
  stats: SessionStats;
  exerciseNames: string[];
  /** Some exercise in it set a record (any of its stored prFlags). */
  hasNewBest: boolean;
  /** A greasing the groove day: "GTG: 6 sets of pull-ups" (calisthenics spec 11). It has no statistics. */
  gtg?: string;
}

/**
 * All workouts, newest first, with totals. Used by Home and History. Finished workouts are totalled from their stored statistics
 * (no need to read every set); only an open workout is worked out from its own sets.
 */
export function useSessionRows() {
  const rows = useLiveQuery(async (): Promise<SessionRow[]> => {
    const [sessions, entries, exercises, entryStats] = await Promise.all([db.sessions.toArray(), db.entries.toArray(), db.exercises.toArray(), db.entryStats.toArray()]);
    const exById = new Map(exercises.map((e) => [e.id, e]));
    const statByEntry = new Map(entryStats.map((s) => [s.entryId, s]));
    const entriesBySession = new Map<string, typeof entries>();
    for (const e of entries) entriesBySession.set(e.sessionId, [...(entriesBySession.get(e.sessionId) ?? []), e]);
    const out: SessionRow[] = [];
    for (const session of sessions.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))) {
      const mine = (entriesBySession.get(session.id) ?? []).sort((a, b) => a.order - b.order);
      const gtg = session.caliFocus === 'gtg';
      if (session.status === 'active' || gtg) {
        // The open workout has no stored statistics yet, and a GTG day never has any: total them from their own sets.
        const sets = await db.sets.where('entryId').anyOf(mine.map((e) => e.id)).toArray();
        const withSets = mine.map((e) => ({ exerciseId: e.exerciseId, sets: sets.filter((x) => x.entryId === e.id) }));
        const bodyLogs = await db.bodyLogs.toArray();
        out.push({
          session,
          stats: sessionStats(withSets, exById, bodyweightOn(session.startedAt.slice(0, 10), bodyLogs)),
          exerciseNames: withSets.filter((e) => e.sets.length > 0).map((e) => exById.get(e.exerciseId)?.name ?? e.exerciseId),
          hasNewBest: false,
          ...(gtg ? { gtg: gtgHistoryText(mine.flatMap((e) => {
            const exercise = exById.get(e.exerciseId);
            const n = sets.filter((x) => x.entryId === e.id && x.side !== 'r').length;
            return exercise && n > 0 ? [{ exercise, sets: n }] : [];
          })) } : {}),
        });
        continue;
      }
      const counted = mine.map((e) => ({ e, stat: statByEntry.get(e.id) })).filter((x): x is { e: (typeof mine)[number]; stat: EntryStat } => !!x.stat);
      out.push({
        session,
        stats: rowStats(counted.map((x) => x.stat)),
        exerciseNames: counted.map((x) => exById.get(x.e.exerciseId)?.name ?? x.e.exerciseId),
        hasNewBest: counted.some((x) => x.stat.prFlags.length > 0),
      });
    }
    return out;
  }, []);
  return { rows: rows ?? [], ready: rows !== undefined };
}

/** What you did the last time you trained this exercise (before this workout). */
export function usePreviousPerformance(exerciseId: string | undefined, session: Session | undefined) {
  const [state, setState] = useState<{ key: string; value: PastPerformance | undefined } | null>(null);
  const key = exerciseId && session ? `${exerciseId}:${session.id}` : '';
  useEffect(() => {
    if (!exerciseId || !session) return;
    let cancelled = false;
    repo.previousPerformance(exerciseId, session).then((value) => {
      if (!cancelled) setState({ key, value });
    });
    return () => {
      cancelled = true;
    };
  }, [exerciseId, session, key]);
  return { ready: state?.key === key, value: state?.key === key ? state.value : undefined };
}

/** Per exercise: sessions in the last 56 days, last date and last top set. Empty until loaded. */
export function usePickerStats(): ReadonlyMap<string, PickerStatRow> {
  const rows = useLiveQuery(() => repo.pickerStats(new Date()), []);
  return useMemo(() => rows ?? new Map<string, PickerStatRow>(), [rows]);
}

/** Ids of exercises that have a machine note (seat height, pin position...). */
export function useMachineNoteIds(): ReadonlySet<string> {
  const rows = useLiveQuery(() => db.exerciseNotes.toArray(), []);
  return useMemo(() => new Set((rows ?? []).filter((n) => n.machineNote?.trim()).map((n) => n.exerciseId)), [rows]);
}

/** Your last few workouts of one exercise, for the info sheet. */
export function useRecentPerformances(exerciseId: string | undefined, count = 3): PastPerformance[] {
  return useLiveQuery(async () => (exerciseId ? repo.recentPerformances(exerciseId, count) : []), [exerciseId, count]) ?? [];
}

/** Your "Your usual" exercise ids for a day type (empty until you have two sessions of it). */
export function useUsual(day: SessionDay | undefined): string[] {
  return useLiveQuery(async () => (day ? repo.usualFor(day) : []), [day]) ?? [];
}

export function useFormNote(exerciseId: string | undefined) {
  const note = useLiveQuery(async () => (exerciseId ? (await db.exerciseNotes.get(exerciseId)) ?? null : null), [exerciseId]);
  return note?.formNote ?? '';
}

/** The stored stats (with PR flags) for these entries, by entry id. Empty until loaded, and for workouts still open. */
export function useEntryStats(entryIds: readonly string[]): ReadonlyMap<string, EntryStat> {
  const key = entryIds.join(',');
  const rows = useLiveQuery(() => db.entryStats.where('entryId').anyOf(entryIds as string[]).toArray(), [key]);
  return useMemo(() => new Map((rows ?? []).map((s) => [s.entryId, s])), [rows]);
}

/** Your settings (theme, RIR, keep awake...), live. Defaults until loaded. */
export function useSettings(): Settings {
  return useLiveQuery(() => repo.getSettings(), []) ?? DEFAULT_SETTINGS;
}

/** The machine note for an exercise ("Leg press 2 · seat 4"), or ''. */
export function useMachineNote(exerciseId: string | undefined): string {
  const note = useLiveQuery(async () => (exerciseId ? (await db.exerciseNotes.get(exerciseId)) ?? null : null), [exerciseId]);
  return note?.machineNote ?? '';
}

/** Every body log, newest data last. `ready` is false until the first read finishes. */
export function useBodyLogs() {
  const rows = useLiveQuery(() => db.bodyLogs.toArray(), []);
  return { logs: rows ?? [], ready: rows !== undefined };
}

/** Keeps the screen on while `enabled` (an open workout with Keep screen awake on). Asks again when the tab comes back. */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const lock = createWakeLock(() => (typeof navigator === 'undefined' ? undefined : (navigator as never)), () => document.visibilityState === 'visible');
    void lock.acquire();
    const onVisible = () => void lock.acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock.release();
    };
  }, [enabled]);
}

/** Re-renders every second. Used for the elapsed timer and the rest timer. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Pain marks of one workout, oldest first. Updates live. */
export function usePainMarks(sessionId: string | undefined) {
  const rows = useLiveQuery(async () => (sessionId ? repo.painForSession(sessionId) : []), [sessionId]);
  return rows ?? [];
}

/** Pain marks for one muscle or joint, newest first (the muscle page). */
export function usePainAt(locationId: string | undefined) {
  const rows = useLiveQuery(async () => (locationId ? (await db.pain.where('locationId').equals(locationId).toArray()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) : []), [locationId]);
  return rows ?? [];
}

/** The saved felt map of one exercise today (null = skipped). `ready` is false until the first read. */
export function useFelt(entryId: string | undefined) {
  const row = useLiveQuery(async () => (entryId ? (await repo.feltForEntry(entryId)) ?? null : null), [entryId]);
  return { felt: row ?? null, ready: row !== undefined };
}

/** Joints to keep out of swaps right now. */
export function useAvoidJoints(enabled = true) {
  const rows = useLiveQuery(async () => (enabled ? repo.avoidJoints() : []), [enabled]);
  return rows ?? [];
}

/** Everything the changes feed is built from, live. Undefined until the first read. */
/** Stats, finished workouts, felt and pain marks and body logs for the Muscles, Balance and Body weight tabs. Undefined until loaded. */
type Inputs = Awaited<ReturnType<typeof repo.progressInputs>>;
let sharedInputs: Inputs | undefined;
const inputListeners = new Set<() => void>();
let inputSub: { unsubscribe(): void } | null = null;
function subscribeInputs(cb: () => void) {
  inputListeners.add(cb);
  if (!inputSub) {
    inputSub = liveQuery(() => repo.progressInputs()).subscribe({ next: (v) => { sharedInputs = v; inputListeners.forEach((l) => l()); }, error: () => {} });
  }
  return () => {
    inputListeners.delete(cb);
    if (inputListeners.size === 0) setTimeout(() => { if (inputListeners.size === 0) { inputSub?.unsubscribe(); inputSub = null; sharedInputs = undefined; } }, 0);
  };
}
/** One shared live read for every card on a screen, so Home reads the history once rather than once per card. */
export function useProgressInputs(): Inputs | undefined {
  return useSyncExternalStore(subscribeInputs, () => sharedInputs);
}

export function useFeedHistory() {
  return useLiveQuery(() => repo.feedHistory(), []);
}

/** Per-exercise numbers for the detail page: every stat, the deload dates, your last edited felt maps and pain marks. */
export function useExerciseProgress(exerciseId: string | undefined) {
  const data = useLiveQuery(async () => {
    if (!exerciseId) return null;
    const [stats, deloads, recent, felt, pain] = await Promise.all([
      repo.statsForExercise(exerciseId), repo.deloadDates(), repo.recentPerformances(exerciseId, 10), repo.recentFelt(exerciseId, 5), repo.painForExercise(exerciseId),
    ]);
    return { stats, deloads, recent, felt, pain };
  }, [exerciseId]);
  return data;
}

/** The sets of one workout's exercise, for "tap a point to see the sets". */
export function useEntrySets(entryId: string | null) {
  return useLiveQuery(async () => (entryId ? repo.setsForEntry(entryId) : []), [entryId]) ?? [];
}

/** Your gym profile (bar, plates, rack, stack step), live. Defaults until loaded. */
export function useGym(): GymProfile {
  return useLiveQuery(() => repo.getGym(), []) ?? DEFAULT_GYM;
}

/** The stack step saved on an exercise's note, or null. */
export function useStackStep(exerciseId: string | undefined): number | null {
  const note = useLiveQuery(async () => (exerciseId ? (await db.exerciseNotes.get(exerciseId)) ?? null : null), [exerciseId]);
  return note?.stackStepKg ?? null;
}

/**
 * The target for an exercise. In a workout (`session` given) it plans that workout from earlier ones, on the workout's date;
 * without one it plans the next workout from everything logged, as of `today`. `ready` is false until history has loaded.
 */
export function useTarget(exercise: Exercise | undefined, opts: { session?: Pick<Session, 'id' | 'startedAt'>; today: string }): { ready: boolean; result: TargetResult | null } {
  const gym = useGym();
  const stackStepKg = useStackStep(exercise?.id);
  const sessionId = opts.session?.id;
  const date = opts.session?.startedAt.slice(0, 10);
  const entries = useLiveQuery(async () => (exercise ? repo.pastEntries(exercise.id, { exceptSessionId: sessionId, upToDate: date }) : []), [exercise?.id, sessionId, date]);
  // S3 (pain on this exercise twice in a row) holds a lower weight for the next target.
  const painCut = useLiveQuery(async () => (exercise ? (await db.suggestions.get(`S3:${exercise.id}`))?.target?.weightKg ?? null : null), [exercise?.id]);
  return useMemo(() => {
    if (!exercise || entries === undefined || painCut === undefined) return { ready: false, result: null };
    const base = computeTarget({ exercise: { ...exercise, stackStepKg }, entries, gym, today: date ?? opts.today });
    return { ready: true, result: applyPainCut(base, painCut != null ? { weightKg: painCut } : null) };
  }, [exercise, entries, gym, stackStepKg, date, opts.today, painCut]);
}

/** Every stored suggestion (all rules), live. Filter with the selectors in domain/rules/engine.ts. */
export function useSuggestions(): Suggestion[] {
  return useLiveQuery(() => db.suggestions.toArray(), []) ?? [];
}

/** Your goal and body details, or null until you set them. `ready` is false until the first read finishes. */
export function useProfile(): { profile: Profile | null; ready: boolean } {
  const row = useLiveQuery(async () => ({ profile: await repo.getProfile() }), []);
  return { profile: row?.profile ?? null, ready: row !== undefined };
}

/** The 23 muscle regions with your own weekly set targets laid over the defaults (Settings → Muscle targets). */
export function useRegions(): MuscleRegion[] {
  const { targetOverrides } = useSettings();
  return useMemo(() => effectiveRegions(MUSCLES, targetOverrides), [targetOverrides]);
}

/** "Count volume by what I feel": your own muscle split per exercise, or undefined while the setting is off. */
export function usePersonalWeights(inputs: { felt: FeltMark[]; stats: EntryStat[] } | undefined): PersonalWeights | undefined {
  const { countVolumeByFelt } = useSettings();
  return useMemo(() => (countVolumeByFelt && inputs ? personalMuscleWeights(inputs.felt, inputs.stats) : undefined), [countVolumeByFelt, inputs]);
}

/** Every progress photo, newest first, live. Undefined until loaded. */
/** The date of your newest photo set (null when none) without loading any picture. */
export function useLastPhotoDate(): string | null | undefined {
  return useLiveQuery(async () => (await db.progressPhotos.orderBy('date').last())?.date ?? null, []);
}

export function usePhotos(): ProgressPhoto[] | undefined {
  return useLiveQuery(() => repo.listPhotos(), []);
}

/**
 * Object URLs for photo blobs (an <img> can show one), created when the list changes and revoked when it changes again or the
 * screen goes away, so photos never pile up in memory.
 */
export function useObjectUrls(photos: readonly ProgressPhoto[] | undefined): ReadonlyMap<string, string> {
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    const made = new Map((photos ?? []).map((p) => [p.id, URL.createObjectURL(p.blob)] as const));
    setUrls(made);
    return () => {
      for (const u of made.values()) URL.revokeObjectURL(u);
    };
  }, [photos]);
  return urls;
}

/** The Coach's state (on or off, passcode, today's review, history), live. Undefined until the first read. */
export function useCoachState() {
  return useLiveQuery(() => repo.getCoachState(), []);
}

/**
 * Exactly what the Coach would send today, built from your data, live. Only read while `enabled` (the "What gets sent" sheet,
 * the Coach screen), so nothing is worked out for a Coach you never turned on. Undefined until loaded.
 */
export function useCoachPayload(enabled: boolean, today: string): CoachPayload | null | undefined {
  const inputs = useLiveQuery(async () => (enabled ? repo.coachPayloadInputs() : null), [enabled]);
  return useMemo(() => (inputs === undefined ? undefined : inputs === null ? null : buildCoachPayload(inputs, today)), [inputs, today]);
}

/** Earlier Coach reviews, newest first (14 days). */
export function useCoachHistory() {
  return useLiveQuery(() => repo.getCoachHistory(), []) ?? [];
}

/** Settings plus whether they have loaded: for screens that must not draw from the defaults first (the Home mode, C1). */
export function useSettingsState(): { settings: Settings; ready: boolean } {
  const s = useLiveQuery(() => repo.getSettings(), []);
  return { settings: s ?? DEFAULT_SETTINGS, ready: s !== undefined };
}

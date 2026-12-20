// Hooks for the calisthenics screens (C1). Like hooks.ts, they read through the repo and update live.
import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_KIT, LADDERS } from './caliSeed';
import { repo } from './repo';
import { sharedLive } from './sharedLive';
import type { PlanInput } from './caliRepo';
import { skillVisibility } from '@/domain/cali/safety';
import { showTestsTab, type WhatsNewState } from '@/domain/cali/mode';
import type { CaliFocus, KitState } from '@/types';

/** Your equipment (spec 17.2). The default kit (floor, wall) until it has loaded or been saved. */
export function useKit(): { kit: KitState; ready: boolean } {
  const kit = useLiveQuery(() => repo.cali.getKit(), []);
  return { kit: kit ?? DEFAULT_KIT, ready: kit !== undefined };
}

/** The What's new card and the Try calisthenics link on the gym Home. Undefined until loaded. */
export function useCaliHomeFlags(): { whatsNew: WhatsNewState | undefined; tryDismissed: boolean; welcome: boolean } | undefined {
  return useLiveQuery(() => repo.cali.getHomeFlags(), []);
}

export function useCaliUsual(focus: CaliFocus | undefined): string[] {
  return useLiveQuery(async () => (focus ? repo.cali.usualFor(focus) : []), [focus]) ?? [];
}

const NONE_OPEN: ReadonlySet<string> = new Set();
/**
 * What the lists do with advanced skills while "Show advanced skills" is off (logic 12.6): `hidden` steps of ladders that aren't
 * open to you, `shown` steps of those that are. `open` comes from useLadderStatuses.
 */
export function useSkillVisibility(open: ReadonlySet<string> = NONE_OPEN): { hidden: ReadonlySet<string>; shown: ReadonlySet<string> } {
  return useMemo(() => skillVisibility(LADDERS, open), [open]);
}

/** Per exercise, the sets of the last workout it was in (picker rows). */
export function useCaliLastSets() {
  const rows = useLiveQuery(() => repo.cali.lastSets(), []);
  return useMemo(() => rows ?? new Map(), [rows]);
}

/** Every ladder's status today, with the effective ladders (spec 12). Undefined until loaded. Updates when you log. */
export function useLadderStatuses() {
  return useLiveQuery(() => repo.cali.ladderStatuses(new Date()), []);
}

/** The live prescription of one entry, with its ladder and status (spec 8.1, 18.3). Undefined until loaded. */
export function useEntryRx(entryId: string | undefined) {
  return useLiveQuery(async () => (entryId ? repo.cali.prescriptionFor(entryId, new Date()) : null), [entryId]);
}

/**
 * Brings an open calisthenics workout's snapshots and "finish with" entries up to date when the screen opens and when its
 * exercises change (spec 18.3). Does nothing for a finished workout.
 */
export function useRefreshSessionRx(sessionId: string | undefined, active: boolean, entryKey: string) {
  useEffect(() => {
    if (!sessionId || !active) return;
    void repo.cali.refreshSessionRx(sessionId).catch((e) => console.error('prescriptions: could not refresh', e));
  }, [sessionId, active, entryKey]);
}

/** The summary's ladder progress, next prescriptions and first-time steps (spec 10). Undefined until loaded. */
export function useCaliSummary(sessionId: string | undefined, enabled: boolean) {
  return useLiveQuery(async () => (sessionId && enabled ? repo.cali.sessionSummary(sessionId, new Date()) : null), [sessionId, enabled]);
}

/** Your ladder edits (kv `cali.ladderEdits`): your own steps on ladders. Empty until loaded. */
export function useLadderEdits() {
  return useLiveQuery(() => repo.cali.getLadderEdits(), []) ?? {};
}

// ---------- level tests (C3) ----------
/** The level test in progress, or null. Undefined until loaded. */
export function useTestRun() {
  return useLiveQuery(() => repo.cali.getTestRun(), []);
}
/** An open test workout's results so far, by test id. Undefined until loaded. */
export function useOpenTestResults(sessionId: string | undefined) {
  return useLiveQuery(async () => (sessionId ? repo.cali.openTestResults(sessionId) : new Map()), [sessionId]);
}
/** Your latest finished result of each test. Undefined until loaded. */
export function useLatestTestResults() {
  return useLiveQuery(() => repo.cali.latestTestResults(new Date()), []);
}
/** The results screen's report for one test workout (SPEC 13.4); null when it has no results. Undefined until loaded. */
export function useTestReport(sessionId: string | undefined) {
  return useLiveQuery(async () => (sessionId ? repo.cali.testReport(sessionId, new Date()) : null), [sessionId]);
}
/** Progress → Tests (SPEC 13.5). Undefined until loaded. */
export function useTestProgress() {
  return useLiveQuery(() => repo.cali.testProgress(new Date()), []);
}
/** The level test card on calisthenics Home, or null. Undefined until loaded. */
export function useTestCard() {
  return useLiveQuery(() => repo.cali.testCard(new Date()), []);
}

// ---------- plans (C4) ----------
/** The active plan worked out for today, or null without one. Undefined until loaded. */
export function usePlanView() {
  return useLiveQuery(() => repo.cali.planView(new Date()), []);
}
/** The active plan itself, or null. Undefined until loaded. */
export function useActivePlan() {
  return useLiveQuery(() => repo.cali.getActivePlan(), []);
}
/** The plan these answers give, before it is saved. Undefined until worked out. */
export function usePlanPreview(input: PlanInput) {
  const key = JSON.stringify(input);
  return useLiveQuery(() => repo.cali.previewPlan(JSON.parse(key) as PlanInput, new Date()), [key]);
}
/** Every plan, the active one first (SPEC 14.5). Undefined until loaded. */
export function usePlanRows() {
  return useLiveQuery(() => repo.cali.planRows(), []);
}
/** The plan editor's plan and sessions; null when the plan is gone. Undefined until loaded. */
export function usePlanEditor(id: string | undefined) {
  return useLiveQuery(async () => (id ? repo.cali.planEditor(id, new Date()) : null), [id]);
}
/** The goal you chose last, or null. Undefined until loaded. */
export function useCaliGoal() {
  return useLiveQuery(() => repo.cali.getGoal(), []);
}
/** When you read the safety note, or null. Undefined until loaded. */
export function useSafetyAcknowledged() {
  return useLiveQuery(() => repo.cali.getSafetyAcknowledged(), []);
}
/** Where a level test leads back to when it was started while making a plan; null otherwise. Undefined until loaded. */
export function useTestReturn(sessionId: string | undefined) {
  return useLiveQuery(async () => (sessionId ? repo.cali.getTestReturn(sessionId) : null), [sessionId]);
}
// ---------- timed workouts and greasing the groove (C5) ----------
// These are `async` on purpose: Dexie only follows reads that come after an await when the query function itself is async.
/** Your place in this workout's interval timer, or null. Undefined until loaded. */
export function useTimerRun(sessionId: string | undefined) {
  return useLiveQuery(async () => (sessionId ? repo.cali.getTimerRun(sessionId) : null), [sessionId]);
}
/** The GTG setup, on or off; null before the first one. Undefined until loaded. */
export function useGtg() {
  return useLiveQuery(async () => repo.cali.getGtg(), []);
}
/** The GTG card on calisthenics Home for this day, or null while GTG is off. Undefined until loaded. */
export function useGtgState(today: string) {
  return useLiveQuery(async () => repo.cali.gtgState(new Date()), [today]);
}
/** Exercises you can do GTG with, your goal's first, each with a suggested set size. Undefined until loaded. */
export function useGtgChoices() {
  return useLiveQuery(async () => repo.cali.gtgChoices(new Date()), []);
}

const NO_GOALS: ReadonlySet<string> = new Set();
/** Goals marked "Needs a base first". Empty until loaded. */
export function useLockedGoals(): ReadonlySet<string> {
  return useLiveQuery(() => repo.cali.lockedGoals(new Date()), []) ?? NO_GOALS;
}
/** A plan workout's name, week and the session after it; null outside a plan. Undefined until loaded. */
export function usePlanSessionInfo(sessionId: string | undefined, enabled: boolean) {
  return useLiveQuery(async () => (sessionId && enabled ? repo.cali.planSessionInfo(sessionId) : null), [sessionId, enabled]);
}

// ---------- calisthenics on Progress, the report and the recap (C6) ----------
/** Is calisthenics part of Progress: Calisthenics or Both, once you have trained it. Never in Gym mode. Undefined until loaded. */
export function useCaliInProgress(): boolean | undefined {
  return useLiveQuery(async () => {
    const [settings, trained] = await Promise.all([repo.getSettings(), repo.cali.hasTrained()]);
    return showTestsTab(settings, trained);
  }, []);
}
const useSharedProgress = sharedLive(async () => repo.cali.progressData(new Date()));
/**
 * Ladders with their lines, tests and plans: one read of every set, shared by the screens that need it and kept while Progress is open.
 * Null while not `enabled`, undefined until loaded.
 */
export function useCaliProgress(enabled: boolean | undefined) {
  const data = useSharedProgress(enabled === true);
  return enabled === false ? null : data;
}
/** Your ladders and test results, without reading the history: the records wall and the recap. Null while not `enabled`, undefined until loaded. */
export function useLaddersAndTests(enabled: boolean | undefined) {
  return useLiveQuery(async () => (enabled ? repo.cali.laddersAndTests() : enabled === undefined ? undefined : null), [enabled]);
}

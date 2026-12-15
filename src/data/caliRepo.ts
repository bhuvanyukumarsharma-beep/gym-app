// Calisthenics storage (calisthenics brief 4.2). Reached through `repo.cali`; like repo.ts, the only code here that
// touches Dexie is through the database handle it is given. C0 builds the data side only: no screen uses it yet.
import type { GymDB } from './db';
import { DEFAULT_KIT, KIT_BY_ID, TEST_BY_ID } from './caliSeed';
import { compareEntries, testResultOf, type CaliEntry, type CaliHistory } from '@/domain/cali/history';
import { isoDateTimeLocal } from '@/domain/time';
import { startupMode, type WhatsNewState } from '@/domain/cali/mode';
import { usualExercises } from '@/domain/session';
import { USUAL_LOOKBACK_SESSIONS } from '@/domain/constants';
import type {
  CaliFocus,
  IsoDate,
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
  TestResult,
} from '@/types';

/** The calisthenics fields a 'cali' workout may carry (a subset of Session). */
type StartExtra = Partial<{ format: import('@/types').SessionFormat; planId: string; planSessionKey: string; blockNumber: number; blockWeek: number }>;
type StartSession = (day: SessionDay, exerciseIds: string[], now?: Date, extra?: { caliFocus?: CaliFocus } & StartExtra) => Promise<string>;

export const CALI_KV = {
  kit: 'cali.kit',
  stepOverrides: 'cali.stepOverrides',
  prereqOverrides: 'cali.prereqOverrides',
  ladderEdits: 'cali.ladderEdits',
  whatsNew: 'cali.whatsNew',
  tryDismissed: 'cali.tryDismissed',
  freshInstall: 'cali.freshInstall',
} as const;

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

export function createCaliRepo(d: GymDB, startSession: StartSession) {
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

  return {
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
    async getHomeFlags(): Promise<{ whatsNew: WhatsNewState | undefined; tryDismissed: boolean }> {
      return { whatsNew: await kvGet<WhatsNewState>(CALI_KV.whatsNew), tryDismissed: (await kvGet<boolean>(CALI_KV.tryDismissed)) === true };
    },
    async dismissWhatsNew(): Promise<void> {
      await kvPut(CALI_KV.whatsNew, 'dismissed' satisfies WhatsNewState);
    },
    async dismissTryLink(): Promise<void> {
      await kvPut(CALI_KV.tryDismissed, true);
    },

    /** Per exercise: the sets of the last finished workout it had sets in, and that date. One pass, for the picker rows (spec 6.2). */
    async lastSets(): Promise<Map<string, { date: IsoDate; sets: SetRow[] }>> {
      const [sessions, entries, sets] = await Promise.all([d.sessions.where('status').equals('finished').toArray(), d.entries.toArray(), d.sets.toArray()]);
      const startedAt = new Map(sessions.map((s) => [s.id, s.startedAt]));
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
      if ((await d.sessions.where('status').equals('active').count()) > 0) throw new Error('A workout is already open');
      const ids = await lastSessionExercises(focus);
      return ids.length === 0 ? null : startSession('cali', ids, now, { caliFocus: focus });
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
    async getActivePlan(): Promise<Plan | null> {
      const active = await d.plans.where('status').equals('active').toArray();
      active.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      return active[0] ?? null;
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
    },
    async archivePlan(id: string, now = new Date()): Promise<void> {
      const at = isoDateTimeLocal(now);
      await d.plans.update(id, { status: 'archived', archivedAt: at, updatedAt: at });
    },
    /** Deletes the plan only; workouts logged under it keep their planId. The screen must confirm first. */
    async deletePlan(id: string): Promise<void> {
      await d.plans.delete(id);
    },

    // ---------- "Set my step" and prerequisite overrides ----------
    async getStepOverrides(): Promise<StepOverrides> {
      return (await kvGet<StepOverrides>(CALI_KV.stepOverrides)) ?? {};
    },
    async setStepOverride(ladderId: string, exerciseId: string, now = new Date()): Promise<void> {
      const all = (await kvGet<StepOverrides>(CALI_KV.stepOverrides)) ?? {};
      await kvPut(CALI_KV.stepOverrides, { ...all, [ladderId]: { exerciseId, setAt: isoDateTimeLocal(now) } });
    },
    async clearStepOverride(ladderId: string): Promise<void> {
      const { [ladderId]: _gone, ...rest } = (await kvGet<StepOverrides>(CALI_KV.stepOverrides)) ?? {};
      await kvPut(CALI_KV.stepOverrides, rest);
    },
    async getPrereqOverrides(): Promise<PrereqOverrides> {
      return (await kvGet<PrereqOverrides>(CALI_KV.prereqOverrides)) ?? {};
    },
    async setPrereqOverride(ladderId: string, now = new Date()): Promise<void> {
      const all = (await kvGet<PrereqOverrides>(CALI_KV.prereqOverrides)) ?? {};
      await kvPut(CALI_KV.prereqOverrides, { ...all, [ladderId]: isoDateTimeLocal(now) });
    },
    async getLadderEdits(): Promise<LadderEdits> {
      return (await kvGet<LadderEdits>(CALI_KV.ladderEdits)) ?? {};
    },
    async saveLadderEdits(edits: LadderEdits): Promise<void> {
      await kvPut(CALI_KV.ladderEdits, edits);
    },

    // ---------- workouts ----------
    /** A new open 'cali' workout. */
    startCaliSession(focus: CaliFocus, exerciseIds: string[], now = new Date(), extra: StartExtra = {}): Promise<string> {
      return startSession('cali', exerciseIds, now, { ...extra, caliFocus: focus });
    },

    /**
     * The history index the calisthenics domain reads (CaliHistory): finished workouts up to `today`, entries of
     * exercises with calisthenics metadata (shared ones too, from any workout), oldest first, and test results, latest first.
     */
    async buildCaliHistory(today: IsoDate): Promise<CaliHistory> {
      const [sessions, entries, sets, exercises, stepOverrides] = await Promise.all([
        d.sessions.where('status').equals('finished').toArray(),
        d.entries.toArray(),
        d.sets.toArray(),
        d.exercises.toArray(),
        kvGet<StepOverrides>(CALI_KV.stepOverrides),
      ]);
      const caliIds = new Set(exercises.filter((e) => e.cali).map((e) => e.id));
      const sessionById = new Map(sessions.map((s) => [s.id, s]));
      const setsByEntry = new Map<string, typeof sets>();
      for (const s of sets) {
        const list = setsByEntry.get(s.entryId);
        if (list) list.push(s);
        else setsByEntry.set(s.entryId, [s]);
      }

      const rows: (CaliEntry & { startedAt: string })[] = [];
      for (const e of entries) {
        const session = sessionById.get(e.sessionId);
        if (!session || e.date > today || !caliIds.has(e.exerciseId)) continue;
        const own = setsByEntry.get(e.id);
        if (!own || own.length === 0) continue;
        rows.push({ ...e, sets: [...own].sort((a, b) => a.order - b.order), startedAt: session.startedAt });
      }
      rows.sort(compareEntries);

      const entriesByExercise = new Map<string, CaliEntry[]>();
      const usedSessions = new Set<string>();
      const tests: TestResult[] = [];
      for (const { startedAt: _s, ...row } of rows) {
        usedSessions.add(row.sessionId);
        const list = entriesByExercise.get(row.exerciseId);
        if (list) list.push(row);
        else entriesByExercise.set(row.exerciseId, [row]);
        const test = row.testId ? TEST_BY_ID.get(row.testId) : undefined;
        if (test) {
          const result = testResultOf(row, row.sets, test.kind);
          if (result) tests.push(result);
        }
      }
      tests.reverse(); // rows were oldest first

      const used = sessions
        .filter((s) => usedSessions.has(s.id))
        .sort((a, b) => (Date.parse(a.startedAt) < Date.parse(b.startedAt) ? -1 : 1));
      return { sessions: used, entriesByExercise, tests, stepOverrides: stepOverrides ?? {} };
    },
  };
}

export type CaliRepo = ReturnType<typeof createCaliRepo>;

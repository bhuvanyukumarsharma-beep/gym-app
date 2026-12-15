// Calisthenics storage (calisthenics brief 4.2). Reached through `repo.cali`; like repo.ts, the only code here that
// touches Dexie is through the database handle it is given. C0 builds the data side only: no screen uses it yet.
import type { GymDB } from './db';
import { DEFAULT_KIT, KIT_BY_ID, TEST_BY_ID } from './caliSeed';
import { compareEntries, testResultOf, type CaliEntry, type CaliHistory } from '@/domain/cali/history';
import { isoDateTimeLocal } from '@/domain/time';
import type {
  CaliFocus,
  IsoDate,
  KitItemId,
  KitState,
  LadderEdits,
  Plan,
  PrereqOverrides,
  SessionDay,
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

  return {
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

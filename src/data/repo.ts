import { db, type GymDB } from './db';
import { ensureSeed } from './seed';
import { bestE1rm, topSet } from '@/domain/e1rm';
import { usualExercises, type PickerStat } from '@/domain/session';
import { isoDateLocal, isoDateTimeLocal, newId } from '@/domain/time';
import { PICKER_RECENT_DAYS, USUAL_LOOKBACK_SESSIONS } from '@/domain/constants';
import { BACKUP_APP, BACKUP_TABLES, BACKUP_VERSION, validateBackup, type BackupFile } from '@/domain/backup';
import { buildCustomExercise, customExerciseId, validateCustomExercise, type ExerciseForm, type FormErrors } from '@/domain/exercises';
import type { Entry, Exercise, IsoDateTime, Session, SessionDay, SetRow, Settings } from '@/types';

export type SaveResult = { ok: true; id: string } | { ok: false; errors: FormErrors };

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
  weightKg: number | null;
  reps?: number | null;
  seconds?: number;
  metres?: number;
  rir?: number;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'system', rirEnabled: false, keepAwake: true };

/** All database reads and writes live here. Screens never touch Dexie tables directly. */
export function createRepo(d: GymDB) {
  const sortByOrder = <T extends { order: number }>(rows: T[]) => rows.sort((a, b) => a.order - b.order);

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

  async function renumber(sessionId: string) {
    const rows = sortByOrder(await d.entries.where('sessionId').equals(sessionId).toArray());
    await Promise.all(rows.map((e, i) => (e.order === i ? null : d.entries.update(e.id, { order: i }))));
  }

  return {
    // ---------- setup ----------
    init: () => ensureSeed(d),

    // ---------- workouts ----------
    async getActiveSession(): Promise<Session | undefined> {
      return d.sessions.where('status').equals('active').first();
    },

    async startSession(day: SessionDay, exerciseIds: string[], now = new Date()): Promise<string> {
      const id = newId();
      const date = isoDateLocal(now);
      await d.transaction('rw', d.sessions, d.entries, async () => {
        await d.sessions.add({ id, day, startedAt: isoDateTimeLocal(now), endedAt: null, status: 'active', isDeload: false });
        await d.entries.bulkAdd(exerciseIds.map((exerciseId, order) => ({ id: newId(), sessionId: id, exerciseId, order, date })));
      });
      return id;
    },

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
      await d.transaction('rw', d.entries, d.sets, d.felt, async () => {
        await d.sets.where('entryId').equals(entryId).delete();
        await d.felt.where('entryId').equals(entryId).delete();
        await d.entries.delete(entryId);
      });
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
        });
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
      await d.sessions.update(sessionId, { status: 'finished', endedAt: endedAt ?? isoDateTimeLocal(now) });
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
      await d.transaction('rw', [d.sessions, d.entries, d.sets, d.felt, d.pain], async () => {
        const entries = await d.entries.where('sessionId').equals(sessionId).toArray();
        const ids = entries.map((e) => e.id);
        await d.sets.where('entryId').anyOf(ids).delete();
        await d.felt.where('entryId').anyOf(ids).delete();
        await d.pain.where('sessionId').equals(sessionId).delete();
        await d.entries.where('sessionId').equals(sessionId).delete();
        await d.sessions.delete(sessionId);
      });
    },

    // ---------- sets ----------
    async logSet(entryId: string, s: NewSet, now = new Date()): Promise<string> {
      const id = newId();
      const order = await d.sets.where('entryId').equals(entryId).count();
      await d.sets.add({
        id, entryId, order, type: s.type ?? 'working', typeSource: 'manual',
        weightKg: s.weightKg, reps: s.reps ?? null, seconds: s.seconds, metres: s.metres, rir: s.rir,
        completedAt: isoDateTimeLocal(now),
      });
      return id;
    },
    updateSet: (id: string, patch: Partial<Omit<SetRow, 'id' | 'entryId'>>) => d.sets.update(id, patch),
    async deleteSet(id: string): Promise<void> {
      const s = await d.sets.get(id);
      if (!s) return;
      await d.sets.delete(id);
      const rest = sortByOrder(await d.sets.where('entryId').equals(s.entryId).toArray());
      await Promise.all(rest.map((r, i) => (r.order === i ? null : d.sets.update(r.id, { order: i }))));
    },

    // ---------- history lookups ----------
    /** The most recent earlier workout that included this exercise (with at least one set). */
    async previousPerformance(exerciseId: string, session: Pick<Session, 'id' | 'startedAt'>): Promise<PastPerformance | undefined> {
      const date = session.startedAt.slice(0, 10);
      const entries = (await d.entries.where('exerciseId').equals(exerciseId).toArray())
        .filter((e) => e.sessionId !== session.id && e.date <= date)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      for (const e of entries) {
        const sets = sortByOrder(await d.sets.where('entryId').equals(e.id).toArray());
        if (sets.length > 0) return { date: e.date, sessionId: e.sessionId, sets };
      }
      return undefined;
    },

    /** Best e1RM per exercise from workouts that started before this one. */
    async priorBestE1rm(session: Pick<Session, 'id' | 'startedAt'>): Promise<Map<string, number>> {
      const all = await d.sessions.where('startedAt').below(session.startedAt).toArray();
      const earlier = new Set(all.filter((s) => s.id !== session.id).map((s) => s.id));
      const entries = (await d.entries.toArray()).filter((e) => earlier.has(e.sessionId));
      const sets = await d.sets.where('entryId').anyOf(entries.map((e) => e.id)).toArray();
      const byEntry = new Map<string, SetRow[]>();
      for (const s of sets) byEntry.set(s.entryId, [...(byEntry.get(s.entryId) ?? []), s]);
      const best = new Map<string, number>();
      for (const e of entries) {
        const v = bestE1rm(byEntry.get(e.id) ?? []);
        if (v != null && v > (best.get(e.exerciseId) ?? 0)) best.set(e.exerciseId, v);
      }
      return best;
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
      const [entries, sets] = await Promise.all([d.entries.toArray(), d.sets.toArray()]);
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
      const entries = (await d.entries.where('exerciseId').equals(exerciseId).toArray()).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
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
      await d.exercises.put({ ...buildCustomExercise(form, id, isoDateTimeLocal(now)), hidden: old.hidden });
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

    /** One row per exercise you have logged: last done, sessions, best estimated 1RM, top set. */
    async liftSummaries() {
      const entries = await d.entries.toArray();
      const sets = await d.sets.toArray();
      const byEntry = new Map<string, SetRow[]>();
      for (const s of sets) byEntry.set(s.entryId, [...(byEntry.get(s.entryId) ?? []), s]);
      const map = new Map<string, { exerciseId: string; lastDate: string; sessions: number; bestE1rm: number | null; top: SetRow | null }>();
      for (const e of entries) {
        const s = byEntry.get(e.id) ?? [];
        if (s.length === 0) continue;
        const cur = map.get(e.exerciseId) ?? { exerciseId: e.exerciseId, lastDate: e.date, sessions: 0, bestE1rm: null, top: null };
        cur.sessions += 1;
        if (e.date > cur.lastDate) cur.lastDate = e.date;
        const b = bestE1rm(s);
        if (b != null && (cur.bestE1rm == null || b > cur.bestE1rm)) cur.bestE1rm = b;
        const t = topSet(s);
        if (t && (!cur.top || (t.weightKg ?? 0) > (cur.top.weightKg ?? 0))) cur.top = t;
        map.set(e.exerciseId, cur);
      }
      return [...map.values()].sort((a, b) => (a.lastDate < b.lastDate ? 1 : -1));
    },

    // ---------- notes ----------
    getNote: (exerciseId: string) => d.exerciseNotes.get(exerciseId),
    async setFormNote(exerciseId: string, text: string, now = new Date()): Promise<void> {
      const old = await d.exerciseNotes.get(exerciseId);
      const formNote = text.trim() === '' ? undefined : text;
      await d.exerciseNotes.put({ ...(old ?? {}), exerciseId, formNote, updatedAt: isoDateTimeLocal(now) });
    },

    // ---------- settings ----------
    async getSettings(): Promise<Settings> {
      const row = await d.kv.get('settings');
      return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
    },
    async saveSettings(patch: Partial<Settings>): Promise<Settings> {
      const next = { ...(await this.getSettings()), ...patch };
      await d.kv.put({ key: 'settings', value: next });
      return next;
    },

    // ---------- backup ----------
    async exportBackup(now = new Date()): Promise<BackupFile> {
      const tables = {} as BackupFile['tables'];
      for (const name of BACKUP_TABLES) tables[name] = (await d[name].toArray()) as Record<string, unknown>[];
      // Seed version and the exercise library belong to the app, not to you.
      tables.kv = tables.kv.filter((r) => r.key !== 'seedVersion');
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
      await this.wipe();
      await d.transaction('rw', d.tables, async () => {
        for (const name of BACKUP_TABLES) await (d[name] as unknown as { bulkPut: (r: unknown[]) => Promise<unknown> }).bulkPut(b.tables[name]);
        if (b.customExercises.length) await d.exercises.bulkPut(b.customExercises as unknown as Exercise[]);
      });
      await ensureSeed(d);
      for (const o of b.seedOverrides) {
        await d.exercises.update(o.id, { hidden: o.hidden ?? false, repRangeOverride: o.repRangeOverride });
      }
      return { ok: true, sessions: b.tables.sessions.length };
    },

    /** Deletes all workouts, notes and settings, and loads the exercise library again. */
    async wipe(): Promise<void> {
      await d.transaction('rw', d.tables, async () => {
        for (const t of d.tables) await t.clear();
      });
      await ensureSeed(d);
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
export const repo: Repo = createRepo(db);

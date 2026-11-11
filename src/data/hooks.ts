import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { repo, type EntryWithSets, type PastPerformance, type PickerStatRow } from './repo';
import { sessionStats, type SessionStats } from '@/domain/session';
import type { Exercise, Session, SessionDay } from '@/types';

/** The exercise library (visible exercises only) plus a lookup by id. */
export function useExercises() {
  const rows = useLiveQuery(() => db.exercises.toArray(), []);
  return useMemo(() => {
    const all = rows ?? [];
    const byId = new Map<string, Exercise>(all.map((e) => [e.id, e]));
    const visible = all.filter((e) => !e.hidden);
    return { ready: rows !== undefined, all, visible, byId };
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
}

/** All workouts, newest first, with totals. Used by History. */
export function useSessionRows() {
  const rows = useLiveQuery(async (): Promise<SessionRow[]> => {
    const [sessions, entries, sets, exercises] = await Promise.all([
      db.sessions.toArray(), db.entries.toArray(), db.sets.toArray(), db.exercises.toArray(),
    ]);
    const exById = new Map(exercises.map((e) => [e.id, e]));
    const setsByEntry = new Map<string, typeof sets>();
    for (const s of sets) setsByEntry.set(s.entryId, [...(setsByEntry.get(s.entryId) ?? []), s]);
    return sessions
      .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
      .map((session) => {
        const mine = entries.filter((e) => e.sessionId === session.id).sort((a, b) => a.order - b.order);
        const withSets = mine.map((e) => ({ exerciseId: e.exerciseId, sets: setsByEntry.get(e.id) ?? [] }));
        return {
          session,
          stats: sessionStats(withSets, exById),
          exerciseNames: withSets.filter((e) => e.sets.length > 0).map((e) => exById.get(e.exerciseId)?.name ?? e.exerciseId),
        };
      });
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

/** Re-renders every second. Used for the elapsed timer and the rest timer. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

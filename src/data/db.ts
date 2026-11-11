import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Entry, Exercise, ExerciseNote, KV, Session, SetRow } from '@/types';

type Loose = Record<string, unknown>;

/**
 * Local database (IndexedDB). Schema = docs/build-spec.md Part 6.
 * Every schema change after version 1 must add `this.version(n)` with an upgrade function. Never drop old data.
 * Tables marked "later" exist now so those milestones do not need a migration.
 */
export class GymDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  exerciseNotes!: EntityTable<ExerciseNote, 'exerciseId'>;
  sessions!: EntityTable<Session, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  sets!: EntityTable<SetRow, 'id'>;
  felt!: Table<Loose>; // later: body map "what I felt"
  pain!: Table<Loose>; // later: body map pain marks
  bodyLogs!: Table<Loose>; // later: body weight and measurements
  entryStats!: Table<Loose>; // later: derived stats, rebuilt from sets
  suggestions!: Table<Loose>; // later: rule engine output
  kv!: EntityTable<KV, 'key'>; // 'settings', 'seedVersion', 'profile', 'gym'

  constructor(name = 'gym-app') {
    super(name);
    this.version(1).stores({
      exercises: 'id, day, equipment, hidden',
      exerciseNotes: 'exerciseId',
      sessions: 'id, startedAt, status, day',
      entries: 'id, sessionId, exerciseId, date, [exerciseId+date]',
      sets: 'id, entryId',
      felt: '[entryId+muscleId], entryId',
      pain: 'id, sessionId, entryId, locationId, createdAt',
      bodyLogs: 'id, date',
      entryStats: 'entryId, exerciseId, date, [exerciseId+date]',
      suggestions: 'id, ruleId, targetId, priority, fingerprint',
      kv: 'key',
    });
  }
}

export const db = new GymDB();

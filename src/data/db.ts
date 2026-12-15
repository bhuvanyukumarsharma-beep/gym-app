import Dexie, { type EntityTable, type Table } from 'dexie';
import type { BodyLog, ProgressPhoto, Suggestion, Entry, EntryStat, FeltMark, PainMark, Exercise, ExerciseNote, KV, Plan, Session, SetRow } from '@/types';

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
  felt!: Table<FeltMark>; // body map: what you felt, per exercise
  pain!: EntityTable<PainMark, 'id'>; // body map: pain marks
  bodyLogs!: EntityTable<BodyLog, 'id'>; // body weight (M1.5b); measurements come in M4
  entryStats!: EntityTable<EntryStat, 'entryId'>; // derived per-entry stats, rebuilt from sets (never exported)
  suggestions!: EntityTable<Suggestion, 'id'>; // rule engine output (derived, never exported)
  progressPhotos!: EntityTable<ProgressPhoto, 'id'>; // photos (M8, schema version 2); never exported in the JSON backup
  plans!: EntityTable<Plan, 'id'>; // calisthenics plans (C0, schema version 3); in the backup
  kv!: EntityTable<KV, 'key'>; // 'settings', 'seedVersion', 'profile', 'gym', 'caliSeedVersion', 'cali.*'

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
    // Version 2 (M8) adds one table. Every existing table and row is left exactly as it was.
    this.version(2).stores({ progressPhotos: 'id, date, pose' });
    // Version 3 (calisthenics C0) adds the plans table. A new table only: every existing table and row is left exactly as it was.
    this.version(3).stores({ plans: 'id, status, createdAt' });
  }
}

export const db = new GymDB();

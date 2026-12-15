// Backup file format. Derived tables (entryStats, suggestions) are never exported: they are rebuilt from the sets.

export const BACKUP_APP = 'gym-app';
export const BACKUP_VERSION = 1;

/** Tables that hold your own data. Seed exercises are not exported; only your changes to them (see seedOverrides). */
export const BACKUP_TABLES = ['exerciseNotes', 'sessions', 'entries', 'sets', 'felt', 'pain', 'bodyLogs', 'kv'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

/**
 * Tables added after backupVersion 1 was fixed. Always exported; a file without one (made before it existed) imports as if the
 * table were empty, so older backups keep working (calisthenics spec 18.6).
 */
export const OPTIONAL_BACKUP_TABLES = ['plans'] as const;
export type OptionalBackupTable = (typeof OPTIONAL_BACKUP_TABLES)[number];

export interface BackupFile {
  app: typeof BACKUP_APP;
  backupVersion: number;
  exportedAt: string;
  customExercises: Record<string, unknown>[];
  seedOverrides: { id: string; hidden?: boolean; repRangeOverride?: { min: number; max: number } }[];
  tables: Record<BackupTable, Record<string, unknown>[]> & Partial<Record<OptionalBackupTable, Record<string, unknown>[]>>;
}

export type BackupCheck = { ok: true; data: BackupFile } | { ok: false; error: string };

export function validateBackup(raw: unknown): BackupCheck {
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'This file is not a backup.' };
  const r = raw as Partial<BackupFile>;
  if (r.app !== BACKUP_APP) return { ok: false, error: 'This file was not made by this app.' };
  if (typeof r.backupVersion !== 'number' || r.backupVersion > BACKUP_VERSION) {
    return { ok: false, error: 'This backup is from a newer version of the app. Update the app first.' };
  }
  if (!r.tables || typeof r.tables !== 'object') return { ok: false, error: 'The backup has no data tables.' };
  for (const t of BACKUP_TABLES) {
    const rows = (r.tables as Record<string, unknown>)[t];
    if (!Array.isArray(rows)) return { ok: false, error: `The backup is missing the "${t}" table.` };
  }
  for (const t of OPTIONAL_BACKUP_TABLES) {
    const rows = (r.tables as Record<string, unknown>)[t];
    if (rows !== undefined && !Array.isArray(rows)) return { ok: false, error: `The "${t}" table in the backup is damaged.` };
  }
  const sessions = r.tables.sessions as { id?: unknown }[];
  if (sessions.some((s) => typeof s.id !== 'string')) return { ok: false, error: 'A workout in the backup has no id.' };
  return {
    ok: true,
    data: {
      app: BACKUP_APP,
      backupVersion: r.backupVersion,
      exportedAt: typeof r.exportedAt === 'string' ? r.exportedAt : '',
      customExercises: Array.isArray(r.customExercises) ? r.customExercises : [],
      seedOverrides: Array.isArray(r.seedOverrides) ? r.seedOverrides : [],
      tables: r.tables as BackupFile['tables'],
    },
  };
}

/** The Home reminder appears after this many days without a backup. */
export const BACKUP_REMINDER_DAYS = 7;

/** What a backup holds, in words: "412 workouts, 9,870 sets, 35 weigh-ins". Shown before a restore asks you to confirm. */
export function backupCounts(file: Pick<BackupFile, 'tables'>): { workouts: number; sets: number; weighIns: number; text: string } {
  const workouts = file.tables.sessions.length;
  const sets = file.tables.sets.length;
  const weighIns = file.tables.bodyLogs.filter((l) => typeof (l as { weightKg?: unknown }).weightKg === 'number').length;
  const n = (c: number, one: string, many: string) => `${c.toLocaleString('en-US')} ${c === 1 ? one : many}`;
  return { workouts, sets, weighIns, text: `${n(workouts, 'workout', 'workouts')}, ${n(sets, 'set', 'sets')}, ${n(weighIns, 'weigh-in', 'weigh-ins')}` };
}

/**
 * Is a backup overdue? Never with no workouts (nothing to lose). With no backup ever, always. Otherwise after
 * BACKUP_REMINDER_DAYS whole days. `days` is null when there has never been one.
 */
export function backupDue(lastBackupAt: string | undefined, nowMs: number, hasWorkouts: boolean): { due: boolean; days: number | null } {
  if (!hasWorkouts) return { due: false, days: null };
  if (!lastBackupAt || Number.isNaN(Date.parse(lastBackupAt))) return { due: true, days: null };
  const days = Math.max(0, Math.floor((nowMs - Date.parse(lastBackupAt)) / 86_400_000));
  return { due: days >= BACKUP_REMINDER_DAYS, days };
}

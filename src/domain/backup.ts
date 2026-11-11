// Backup file format. Derived tables (entryStats, suggestions) are never exported: they are rebuilt from the sets.

export const BACKUP_APP = 'gym-app';
export const BACKUP_VERSION = 1;

/** Tables that hold your own data. Seed exercises are not exported; only your changes to them (see seedOverrides). */
export const BACKUP_TABLES = ['exerciseNotes', 'sessions', 'entries', 'sets', 'felt', 'pain', 'bodyLogs', 'kv'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

export interface BackupFile {
  app: typeof BACKUP_APP;
  backupVersion: number;
  exportedAt: string;
  customExercises: Record<string, unknown>[];
  seedOverrides: { id: string; hidden?: boolean; repRangeOverride?: { min: number; max: number } }[];
  tables: Record<BackupTable, Record<string, unknown>[]>;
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

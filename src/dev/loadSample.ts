// SAMPLE_DATA_DEV_ONLY — see sampleHistory.ts.
import type { GymDB } from '@/data/db';
import type { Repo } from '@/data/repo';
import { isoDateLocal } from '@/domain/time';
import { generateSample } from './sampleHistory';

/**
 * Replaces your workouts, felt and pain marks, body logs and statistics with `weeks` weeks of made-up training (12 by default; 214 weeks is about 750 workouts, five years).
 * Your exercises, notes and settings are kept. Returns how many workouts were added.
 */
export async function loadSampleData(db: GymDB, repo: Repo, now = new Date(), weeks = 12): Promise<number> {
  const exercises = await db.exercises.toArray();
  const data = generateSample(exercises, isoDateLocal(now), weeks);
  await db.transaction('rw', [db.sessions, db.entries, db.sets, db.felt, db.pain, db.bodyLogs, db.entryStats], async () => {
    await Promise.all([db.sessions.clear(), db.entries.clear(), db.sets.clear(), db.felt.clear(), db.pain.clear(), db.bodyLogs.clear(), db.entryStats.clear()]);
    await db.sessions.bulkAdd(data.sessions);
    await db.entries.bulkAdd(data.entries);
    await db.sets.bulkAdd(data.sets);
    await db.felt.bulkAdd(data.felt);
    await db.pain.bulkAdd(data.pain);
    await db.bodyLogs.bulkAdd(data.bodyLogs);
  });
  await repo.rebuildAllStats();
  await repo.refreshAll();
  return data.sessions.length;
}

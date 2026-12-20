// Writes the backups the C7 stories restore (scripts/walkthrough-c7.mjs): small made-up calisthenics histories, dated back from
// today, each one leading to certain cards. Run: npx tsx scripts/c7-backups.ts <folder>
import 'fake-indexeddb/auto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { weekStartMonday } from '@/domain/chart';
import { isoDateLocal } from '@/domain/time';
import type { TrainingMode } from '@/types';
import { caliSession, reps, saveFixture } from '../tests/fixtures/cali/builders';

const folder = process.argv[2];
if (!folder) throw new Error('Give the folder to write to');
const now = new Date();
const ago = (days: number, h = 9) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, h);
const day = (days: number) => isoDateLocal(ago(days));
/** Days since the Monday of this week. */
const monday = Math.round((ago(0, 0).getTime() - new Date(`${weekStartMonday(day(0))}T00:00`).getTime()) / 86_400_000);
const plan = { minutes: 45, preferredDays: [1, 3, 5], mode: 'cali' as const };

async function write(name: string, mode: TrainingMode, fill: (db: GymDB, repo: Repo) => Promise<unknown>) {
  const db = new GymDB(`c7-${name}`);
  const repo = createRepo(db);
  await repo.init();
  await repo.cali.saveKit({ items: ['floor', 'wall', 'pullup_bar', 'dip_bars', 'raised_surface', 'low_bar'], bands: [], addedWeightsKg: [] });
  await repo.saveSettings({ trainingMode: mode, homeMode: 'cali' });
  await db.kv.put({ key: 'cali.safetyAcknowledgedAt', value: '2026-01-01' });
  await fill(db, repo);
  writeFileSync(join(folder, `c7-${name}.json`), JSON.stringify(await repo.exportBackup(now)));
}

// Ready to move up on push-ups, and a Planche plan without its base.
await write('ready', 'both', async (db, repo) => {
  await repo.cali.createPlan({ ...plan, goalId: 'planche', days: 3 }, ago(5, 8));
  await saveFixture(db, repo, ...[4, 1].map((d) => caliSession(day(d), 'push', [reps('push_up', [15, 15, 15])])));
});
// A block that is over, and one workout in each of the last two weeks.
await write('block', 'cali', async (db, repo) => {
  const p = await repo.cali.createPlan({ ...plan, goalId: 'general_strength', days: 4 }, ago(monday + 28, 8));
  const done = { plan: { planId: p.id, planSessionKey: (await repo.cali.planView(ago(0)))!.sessions[0].key } };
  await saveFixture(db, repo, ...[monday + 12, monday + 5].map((d) => caliSession(day(d), 'push', [reps('push_up', [8, 8, 8])], done)));
});
// Twelve days without a workout.
await write('back', 'cali', async (db, repo) => {
  await saveFixture(db, repo, ...[15, 12].map((d) => caliSession(day(d), 'push', [reps('push_up', [8, 8, 8])])));
});
console.log('C7 backups written');
process.exit(0);

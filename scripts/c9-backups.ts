// Writes the backup the C9 owner story restores (scripts/walkthrough-c9.mjs): Both mode, a plan, four calisthenics workouts and
// a GTG set, dated back from today, with the Coach turned on (the passcode is never in a backup). Run: npx tsx scripts/c9-backups.ts <folder>
import 'fake-indexeddb/auto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GymDB } from '@/data/db';
import { createRepo } from '@/data/repo';
import { isoDateLocal } from '@/domain/time';
import { caliSession, gtg, hold, reps, saveFixture } from '../tests/fixtures/cali/builders';

const folder = process.argv[2];
if (!folder) throw new Error('Give the folder to write to');
const now = new Date();
const ago = (days: number, h = 9) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, h);
const day = (days: number) => isoDateLocal(ago(days));

const db = new GymDB('c9-owner');
const repo = createRepo(db);
await repo.init();
await repo.cali.saveKit({ items: ['floor', 'wall', 'pullup_bar', 'dip_bars', 'raised_surface', 'low_bar'], bands: [], addedWeightsKg: [] });
await repo.saveSettings({ trainingMode: 'both', homeMode: 'cali' });
await db.kv.put({ key: 'cali.safetyAcknowledgedAt', value: '2026-01-01' });
await repo.cali.createPlan({ goalId: 'general_strength', days: 3, minutes: 45, preferredDays: [1, 3, 5], mode: 'cali' }, ago(12, 8));
await saveFixture(
  db, repo,
  caliSession(day(10), 'push', [reps('push_up', [10, 10, 9]), hold('plank', [40, 35, 35])]),
  caliSession(day(7), 'pull', [reps('negative_pull_up', [5, 4, 4])]),
  caliSession(day(4), 'push', [reps('push_up', [12, 11, 11]), hold('plank', [45, 40, 40])]),
  caliSession(day(2), 'pull', [reps('negative_pull_up', [5, 5, 4])]),
  gtg('pull_up', `${day(1)}T09:00`, 2),
);
await repo.setCoachEnabled(true);
writeFileSync(join(folder, 'c9-owner.json'), JSON.stringify(await repo.exportBackup(now)));
console.log('C9 backup written');
process.exit(0);

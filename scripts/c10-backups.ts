// Writes the backup the C10 screen pass restores (scripts/cali-shots.mjs): Both mode, a plan, and calisthenics workouts with the
// longest exercise names in the seed, so a truncated name or target shows up. Dated back from today.
// Run: npx tsx scripts/c10-backups.ts <folder>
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

const db = new GymDB('c10-owner');
const repo = createRepo(db);
await repo.init();
await repo.cali.saveKit({ items: ['floor', 'wall', 'pullup_bar', 'dip_bars', 'raised_surface', 'low_bar', 'rings', 'slider'], bands: [], addedWeightsKg: [] });
await repo.saveSettings({ trainingMode: 'both', homeMode: 'cali' });
await db.kv.put({ key: 'cali.safetyAcknowledgedAt', value: '2026-01-01' });
await repo.cali.createPlan({ goalId: 'general_strength', days: 3, minutes: 45, preferredDays: [1, 3, 5], mode: 'cali' }, ago(20, 8));
await saveFixture(
  db, repo,
  caliSession(day(16), 'legs', [reps('bw_bulgarian_split_squat', [10, 10, 9]), reps('bw_single_leg_rdl', [12, 12, 11]), reps('single_leg_slider_curl', [6, 6, 5])]),
  caliSession(day(13), 'pull', [reps('one_arm_pull_up_negative', [3, 3, 2]), reps('feet_elevated_row', [10, 9, 9]), hold('adv_tuck_front_lever', [12, 10, 10])]),
  caliSession(day(10), 'push', [reps('wall_hspu_negative', [5, 4, 4]), reps('push_up', [15, 14, 13]), hold('plank', [50, 45, 45])]),
  caliSession(day(7), 'legs', [reps('bw_bulgarian_split_squat', [12, 11, 11]), reps('bw_single_leg_rdl', [14, 13, 13])]),
  caliSession(day(4), 'pull', [reps('one_arm_pull_up_negative', [3, 3, 3]), reps('feet_elevated_row', [11, 10, 10]), hold('adv_tuck_front_lever', [14, 12, 12])]),
  caliSession(day(2), 'push', [reps('wall_hspu_negative', [5, 5, 4]), reps('push_up', [16, 15, 14])]),
  gtg('pull_up', `${day(1)}T09:00`, 3),
);
writeFileSync(join(folder, 'c10-owner.json'), JSON.stringify(await repo.exportBackup(now)));
console.log('C10 backup written');
process.exit(0);

// Writes a backup file with the made-up gym and calisthenics history (src/dev), for the browser scripts: they restore it into the
// production build, which has no sample data of its own. Run: npx tsx scripts/sample-backup.ts <file> [gymWeeks=12] [caliWeeks=14]
import 'fake-indexeddb/auto';
import { writeFileSync } from 'node:fs';
import { GymDB } from '@/data/db';
import { createRepo } from '@/data/repo';
import { loadSampleData } from '@/dev/loadSample';

const [file, weeks = '12', caliWeeks = '14'] = process.argv.slice(2);
if (!file) throw new Error('Give the file to write');
const db = new GymDB('sample-backup');
const repo = createRepo(db);
await repo.init();
const n = await loadSampleData(db, repo, new Date(), Number(weeks), Number(caliWeeks));
writeFileSync(file, JSON.stringify(await repo.exportBackup(new Date())));
console.log(`${n} workouts written to ${file}`);
process.exit(0);

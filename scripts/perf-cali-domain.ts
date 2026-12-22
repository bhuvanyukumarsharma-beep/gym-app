// Speed of the calisthenics domain code with about 750 gym and 250 calisthenics workouts (C10, SPEC 21): one prescription, all ladder
// statuses and a whole plan's slot filling, each under 50 ms. It runs in Node on the sample history (src/dev), not in the app.
// Run: npx tsx scripts/perf-cali-domain.ts           Exit code 2 when something is over its target.
import 'fake-indexeddb/auto';
import { GymDB } from '@/data/db';
import { createRepo } from '@/data/repo';
import { rxFor, type LadderEnv } from '@/data/caliRepo';
import { loadSampleData } from '@/dev/loadSample';
import { ladderStatuses } from '@/domain/cali/ladders';
import { resolvePlan } from '@/domain/cali/planSession';
import type { Plan } from '@/types';

const TARGET_MS = 50;
const RUNS = 20;
const db = new GymDB('perf-cali-domain');
const repo = createRepo(db);
await repo.init();
const n = await loadSampleData(db, repo, new Date(), 214, 82);
const plans = await db.plans.toArray();
const plan = plans.find((p) => !p.archivedAt) ?? plans[0];
let env: LadderEnv | null = null;
await repo.cali.editPlan(plan.id, (p: Plan, e) => { env = e as LadderEnv; return p; });
if (!env) throw new Error('No plan environment');
const e: LadderEnv = env;
const exercises = [...e.ctx.exercises.values()].filter((x) => x.discipline === 'cali');

// The median of RUNS runs, after one warm-up run, so one slow garbage collection does not decide the result.
function time(name: string, fn: () => unknown): boolean {
  fn();
  const ms: number[] = [];
  for (let i = 0; i < RUNS; i++) { const t = performance.now(); fn(); ms.push(performance.now() - t); }
  ms.sort((a, b) => a - b);
  const median = ms[Math.floor(RUNS / 2)];
  const ok = median <= TARGET_MS;
  console.log(`${ok ? 'ok  ' : 'SLOW'} ${name}: ${median.toFixed(1)} ms median, ${ms[RUNS - 1].toFixed(1)} ms worst (target ${TARGET_MS})`);
  return ok;
}

console.log(`${n} workouts, ${e.ladders.length} ladders, ${exercises.length} calisthenics exercises`);
const pullUp = exercises.find((x) => x.id === 'pull_up') ?? exercises[0];
const rx = rxFor(e, pullUp, false);
if (!rx) throw new Error('No prescription for ' + pullUp.id);
console.log(`Pull-up today: ${rx.sets} sets`);
const results = [
  time('Prescription for one exercise (pull-up)', () => rxFor(e, pullUp, false)),
  time(`Statuses of all ${e.ladders.length} ladders`, () => ladderStatuses(e.ladders, e.ctx)),
  time('Slots of the whole plan', () => resolvePlan(plan, e)),
];
const slow = results.includes(false);
console.log(slow ? 'SOME ARE OVER THEIR TARGET' : 'all are within their targets');
process.exit(slow ? 2 : 0);

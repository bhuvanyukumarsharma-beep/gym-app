// npm run check:cali-seed: runs the calisthenics seed check (src/data/caliSeedCheck.ts) on the real seed and fails on
// any problem. Run it after every change to src/data/seed/calisthenics.json, apparatus.ts or the movement pictograms.
import { CALI_SEED } from '../src/data/caliSeed';
import { checkCaliSeed } from '../src/data/caliSeedCheck';
import { SEED } from '../src/data/seed';
import { APPARATUS_DRAWING_FALLBACK, APPARATUS_IDS } from '../src/data/apparatus';
import { PATTERN_IDS } from '../src/components/movement/patterns';
import { CALI_POSES } from '../src/components/movement/caliPoses';

const problems = checkCaliSeed({
  cali: CALI_SEED,
  gym: SEED,
  apparatusIds: APPARATUS_IDS,
  drawingFallback: APPARATUS_DRAWING_FALLBACK,
  patternIds: PATTERN_IDS,
  poses: CALI_POSES,
});

const c = CALI_SEED;
if (problems.length > 0) {
  console.error(`check:cali-seed: ${problems.length} problem${problems.length === 1 ? '' : 's'} in the calisthenics seed:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `check:cali-seed: OK (seed ${c.caliSeedVersion}: ${c.exercises.length} exercises, ${c.overlays.length} overlays, ${c.ladders.length} ladders, ` +
    `${c.tests.length} tests, ${c.goals.length} goals, ${c.templates.length} templates)`,
);

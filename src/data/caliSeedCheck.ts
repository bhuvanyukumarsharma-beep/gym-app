// The calisthenics seed check (calisthenics brief C0 item 5). Pure: every input is passed in, so a test can feed it a
// broken copy. `npm run check:cali-seed` (scripts/check-cali-seed.ts) runs it on the real seed and fails on any problem.
import type { CaliSeed, Exercise, KitItemId } from '@/types';

export interface CaliSeedCheckInput {
  cali: CaliSeed;
  gym: { exercises: readonly Exercise[]; muscleRegions: readonly { id: string }[]; joints: readonly { id: string }[] };
  /** Ids in src/data/apparatus.ts. */
  apparatusIds: readonly string[];
  /** Apparatus ids with an equipment drawing (keys of DRAWINGS). */
  apparatusDrawings: readonly string[];
  /** Movement pattern ids with a pictogram (gym PATTERN_IDS and the calisthenics CALI_PATTERN_IDS). */
  patternIds: readonly string[];
  /** Pose ids for `cali.<pose>` icon keys (CALI_POSES). */
  poses: readonly string[];
  /** Pose ids with a pictogram (keys of POSE_DRAWINGS, C8). */
  poseDrawings: readonly string[];
}

const DISCIPLINES = new Set(['gym', 'cali', 'both']);
const DAYS = new Set(['push', 'pull', 'legs', 'core']);

/** Every problem found, one line each, naming where it is ("ladder push_up_ladder step 3: …"). Empty = the seed is sound. */
export function checkCaliSeed(input: CaliSeedCheckInput): string[] {
  const { cali, gym } = input;
  const out: string[] = [];
  const fail = (where: string, what: string) => out.push(`${where}: ${what}`);

  const muscles = new Set(gym.muscleRegions.map((m) => m.id));
  const joints = new Set(gym.joints.map((j) => j.id));
  const kitIds = new Set<string>(cali.kit.map((k) => k.id));
  const apparatus = new Set(input.apparatusIds);
  const drawn = new Set(input.apparatusDrawings);
  const patterns = new Set(input.patternIds);
  const poses = new Set(input.poses);
  const posesDrawn = new Set(input.poseDrawings);
  const checkApparatus = (where: string, a: string) => {
    if (!apparatus.has(a)) fail(where, `apparatus "${a}" is not in apparatus.ts`);
    else if (!drawn.has(a)) fail(where, `apparatus "${a}" has no drawing`);
  };
  const gymById = new Map(gym.exercises.map((e) => [e.id, e]));
  const caliById = new Map<string, Exercise>();
  const overlayIds = new Set<string>();
  const exists = (id: string) => caliById.has(id) || gymById.has(id);
  /** Calisthenics metadata: a calisthenics exercise, or a gym exercise with an overlay. */
  const hasCali = (id: string) => caliById.has(id) || overlayIds.has(id);
  const checkNeeds = (where: string, needs: readonly (readonly string[])[] | undefined) => {
    for (const group of needs ?? []) {
      if (group.length === 0) fail(where, 'an empty needs group');
      for (const k of group) if (!kitIds.has(k)) fail(where, `unknown kit item "${k}"`);
    }
  };

  // ---------- kit ----------
  const seenKit = new Set<string>();
  for (const k of cali.kit) {
    if (seenKit.has(k.id)) fail(`kit ${k.id}`, 'duplicate id');
    seenKit.add(k.id);
    checkApparatus(`kit ${k.id}`, k.apparatus);
  }
  const floor = cali.kit.find((k) => k.id === ('floor' as KitItemId));
  if (!floor?.always) fail('kit', '"floor" must exist and be always on');

  // ---------- exercises ----------
  const names = new Map<string, string>();
  for (const e of gym.exercises) names.set(e.name.trim().toLowerCase(), e.id);
  for (const e of cali.exercises) {
    const where = `exercise ${e.id}`;
    if (caliById.has(e.id)) fail(where, 'duplicate id');
    if (gymById.has(e.id)) fail(where, 'id already used by a gym exercise (use an overlay instead)');
    caliById.set(e.id, e);
    const key = e.name.trim().toLowerCase();
    const other = names.get(key);
    if (other && other !== e.id) fail(where, `name "${e.name}" is also used by ${other}`);
    names.set(key, e.id);
    if (e.discipline !== 'cali') fail(where, `discipline must be "cali", got "${e.discipline}"`);
    if (!DAYS.has(e.day)) fail(where, `unknown day "${e.day}"`);
    if (e.primary.length === 0) fail(where, 'no primary muscles');
    for (const m of [...e.primary, ...e.secondary]) if (!muscles.has(m)) fail(where, `unknown muscle "${m}"`);
    for (const j of e.jointStress ?? []) if (!joints.has(j)) fail(where, `unknown joint "${j}"`);
    if (e.apparatus.length === 0) fail(where, 'no apparatus');
    for (const a of e.apparatus) checkApparatus(where, a);
    if (!patterns.has(e.pattern)) fail(where, `pattern "${e.pattern}" has no pictogram`);
    const [kind, rest] = e.iconKey.split('.');
    if (kind === 'cali') {
      if (!poses.has(rest)) fail(where, `icon pose "${rest}" is not in CALI_POSES`);
      else if (!posesDrawn.has(rest)) fail(where, `icon pose "${rest}" has no pictogram`);
    } else if (!rest || !patterns.has(rest)) fail(where, `icon key "${e.iconKey}" has an unknown pattern`);
    if (e.repMin > e.repMax) fail(where, `repMin ${e.repMin} is above repMax ${e.repMax}`);
    if (!e.cali) fail(where, 'no cali metadata');
    else checkNeeds(where, e.cali.needs);
  }

  // ---------- overlays ----------
  for (const o of cali.overlays) {
    const where = `overlay ${o.id}`;
    if (overlayIds.has(o.id)) fail(where, 'duplicate id');
    overlayIds.add(o.id);
    if (!gymById.has(o.id)) fail(where, 'no gym exercise with this id');
    if (!DISCIPLINES.has(o.discipline)) fail(where, `unknown discipline "${o.discipline}"`);
    if (!o.cali) fail(where, 'no cali metadata');
    else checkNeeds(where, o.cali.needs);
  }

  // ---------- tests (ids first; ladders and tests refer to each other) ----------
  const testIds = new Set(cali.tests.map((t) => t.id));
  const ladderById = new Map(cali.ladders.map((l) => [l.id, l]));
  const stepIdsOf = (ladderId: string) => new Set(ladderById.get(ladderId)?.steps.map((s) => s.exerciseId) ?? []);
  const allStepIds = new Set(cali.ladders.flatMap((l) => l.steps.map((s) => s.exerciseId)));

  // ---------- ladders ----------
  const seenLadders = new Set<string>();
  for (const l of cali.ladders) {
    const where = `ladder ${l.id}`;
    if (seenLadders.has(l.id)) fail(where, 'duplicate id');
    seenLadders.add(l.id);
    if (l.steps.length === 0) fail(where, 'no steps');
    const steps = stepIdsOf(l.id);
    const seenSteps = new Set<string>();
    l.steps.forEach((s, i) => {
      const at = `${where} step ${i + 1} (${s.exerciseId})`;
      if (seenSteps.has(s.exerciseId)) fail(at, 'step appears twice');
      seenSteps.add(s.exerciseId);
      if (!exists(s.exerciseId)) fail(at, 'unknown exercise');
      else if (!hasCali(s.exerciseId)) fail(at, 'exercise has no cali metadata (add an overlay)');
      if (s.range.min > s.range.max) fail(at, `range ${s.range.min}–${s.range.max} is upside down`);
      if (s.standard.value < s.range.min || s.standard.value > s.range.max) fail(at, `standard ${s.standard.value} is outside the range ${s.range.min}–${s.range.max}`);
      if (s.standard.sets < 1 || s.standard.sessions < 1) fail(at, 'standard needs at least 1 set and 1 session');
      for (const a of s.alts ?? []) {
        if (!exists(a)) fail(at, `unknown alternative "${a}"`);
        else if (!hasCali(a)) fail(at, `alternative "${a}" has no cali metadata`);
      }
    });
    for (const [i, p] of l.placement.entries()) {
      const at = `${where} placement ${i + 1}`;
      if (!testIds.has(p.test)) fail(at, `unknown test "${p.test}"`);
      if (p.step !== '@result' && !steps.has(p.step)) fail(at, `step "${p.step}" is not on this ladder`);
      if ('stepAtLeast' in p) {
        // LOGIC 10.1: "the highest_step test reached at least that step", so the step is on the test's ladder.
        const test = cali.tests.find((t) => t.id === p.test);
        if (test && test.kind !== 'highest_step') fail(at, `stepAtLeast needs a highest-step test, "${p.test}" is ${test.kind}`);
        else if (test?.ladderId && !stepIdsOf(test.ladderId).has(p.stepAtLeast)) fail(at, `stepAtLeast "${p.stepAtLeast}" is not on ${test.ladderId}`);
      }
    }
    for (const [i, p] of l.prerequisites.entries()) {
      const at = `${where} prerequisite ${i + 1}`;
      if (p.fromStep && !steps.has(p.fromStep)) fail(at, `fromStep "${p.fromStep}" is not on this ladder`);
      if (p.anyOf.length === 0) fail(at, 'empty anyOf');
      for (const c of p.anyOf) {
        if ('test' in c && !testIds.has(c.test)) fail(at, `unknown test "${c.test}"`);
        if ('step' in c && !allStepIds.has(c.step)) fail(at, `step "${c.step}" is not on any ladder`);
      }
    }
  }

  // ---------- tests ----------
  const seenTests = new Set<string>();
  for (const t of cali.tests) {
    const where = `test ${t.id}`;
    if (seenTests.has(t.id)) fail(where, 'duplicate id');
    seenTests.add(t.id);
    checkNeeds(where, t.needs);
    if (t.exerciseId != null && !exists(t.exerciseId)) fail(where, `unknown exercise "${t.exerciseId}"`);
    if (t.ladderId && !ladderById.has(t.ladderId)) fail(where, `unknown ladder "${t.ladderId}"`);
    if (t.levels) for (let i = 1; i < t.levels.length; i++) if (t.levels[i] < t.levels[i - 1]) fail(where, 'levels must go up');
    if (t.kind === 'highest_step') {
      if (!t.ladderId) fail(where, 'a highest-step test needs a ladderId');
      if (!t.stepLevels) fail(where, 'a highest-step test needs stepLevels');
      else if (t.ladderId) {
        const steps = stepIdsOf(t.ladderId);
        for (const s of steps) if (!(s in t.stepLevels)) fail(where, `stepLevels misses step "${s}" of ${t.ladderId}`);
        for (const s of Object.keys(t.stepLevels)) if (!steps.has(s)) fail(where, `stepLevels has "${s}", which is not on ${t.ladderId}`);
      }
    } else if (t.exerciseId == null) fail(where, `a ${t.kind} test needs an exerciseId`);
  }

  // ---------- templates ----------
  const templateIds = new Set(cali.templates.map((t) => t.id));
  const seenTemplates = new Set<string>();
  for (const t of cali.templates) {
    const where = `template ${t.id}`;
    if (seenTemplates.has(t.id)) fail(where, 'duplicate id');
    seenTemplates.add(t.id);
    if (t.extends && !templateIds.has(t.extends)) fail(where, `extends unknown template "${t.extends}"`);
    for (const k of t.requiresNo ?? []) if (!kitIds.has(k)) fail(where, `requiresNo has unknown kit item "${k}"`);
    const keys = new Set(t.sessions.map((s) => s.key));
    if (!t.extends) for (const r of t.rotation) if (!keys.has(r)) fail(where, `rotation names session "${r}", which it does not have`);
    for (const s of t.sessions) {
      for (const slot of s.slots) {
        const at = `${where} session ${s.key} slot ${slot.key}`;
        for (const c of slot.choose ?? []) if (!ladderById.has(c)) fail(at, `unknown ladder "${c}"`);
        if (slot.exercise && !exists(slot.exercise)) fail(at, `unknown exercise "${slot.exercise}"`);
        if (slot.support && slot.support.ladder !== '@goalSkill' && !ladderById.has(slot.support.ladder)) fail(at, `unknown support ladder "${slot.support.ladder}"`);
        for (const f of slot.fallback ?? []) if (!exists(f)) fail(at, `unknown fallback exercise "${f}"`);
        if (!slot.choose?.length && !slot.exercise && !slot.support && !slot.goalSkill) fail(at, 'the slot names no ladder, exercise or support');
      }
    }
  }

  // ---------- goals ----------
  const seenGoals = new Set<string>();
  for (const g of cali.goals) {
    const where = `goal ${g.id}`;
    if (seenGoals.has(g.id)) fail(where, 'duplicate id');
    seenGoals.add(g.id);
    if (g.skillLadder && !ladderById.has(g.skillLadder)) fail(where, `unknown skill ladder "${g.skillLadder}"`);
    if (g.gtgExercise && !exists(g.gtgExercise)) fail(where, `unknown GTG exercise "${g.gtgExercise}"`);
    for (const [days, id] of Object.entries(g.templates)) if (!templateIds.has(id)) fail(where, `${days} days: unknown template "${id}"`);
  }

  // ---------- warm-ups and cool-down ----------
  for (const b of cali.warmups) {
    for (const [i, item] of b.items.entries()) {
      const at = `warm-up ${b.id} item ${i + 1}`;
      if (!exists(item.exerciseId)) fail(at, `unknown exercise "${item.exerciseId}"`);
      if (item.ifKit && !kitIds.has(item.ifKit)) fail(at, `unknown kit item "${item.ifKit}"`);
      if (!(item.amount > 0)) fail(at, 'amount must be above 0');
    }
  }
  for (const [i, item] of cali.cooldown.entries()) {
    if (!exists(item.exerciseId)) fail(`cool-down item ${i + 1}`, `unknown exercise "${item.exerciseId}"`);
  }

  // ---------- glossary ----------
  const terms = new Set<string>();
  for (const g of cali.glossary) {
    const t = g.term.trim().toLowerCase();
    if (terms.has(t)) fail(`glossary "${g.term}"`, 'duplicate term');
    terms.add(t);
  }
  if (cali.levelNames.length === 0) fail('levelNames', 'empty');

  return out;
}

// C1 and C3–C12: the calisthenics rules (docs/calisthenics/LOGIC.md 11; C2 is the target card). They run beside the gym rules
// with the same engine. Each one looks at everything at once, whatever exercises were just trained, so a card that no longer
// holds always clears. Without calisthenics data (`ctx.cali` null) they say nothing.
import { addDays, daysBetween, weekStartMonday } from '../chart';
import { volumeSetsOf } from '../calc';
import {
  CALI_BELOW_RANGE_SESSIONS, CALI_CURRENT_STEP_WINDOW_DAYS, CALI_MISSED_PLAN_SESSIONS, CALI_SKILL_MIN_PER_WEEK, CALI_SKILL_WEEKS, CALI_STALL_SESSIONS,
  CALI_VOLUME_HISTORY_WEEKS, CALI_VOLUME_JUMP_MIN_SETS, CALI_VOLUME_JUMP_PCT,
} from '../cali/constants';
import { exercisePhrase } from '../cali/format';
import { lastLadderSession, scoreOf, sessionScore, stepSessions, trainedSessions, type LadderCtx, type LadderStatus } from '../cali/ladders';
import { blockOver, blockWeek, breakSince, planDone } from '../cali/plan';
import { painWhere, windowText, type Prescription } from '../cali/prescribe';
import { friendlierExercise, ladderGate, lowerFirst, markTouches, painOn, recentMark, redFlag, trainedIdx } from '../cali/safety';
import { isTimed } from '../cali/schedule';
import { ladderStepOf } from '../cali/stepSwitch';
import { suggestCaliSwaps } from '../cali/swap';
import { retestDue } from '../cali/tests';
import { CALI_TEMPLATES as T, CALI_TIPS } from './caliMessages';
import type { Finding, Rule, RuleContext } from './engine';
import type { CaliRuleId } from './types';
import type { CaliSettings, Exercise, Goal, IsoDate, JointId, Ladder, PainMark, Plan, PrereqOverrides, Session } from '@/types';

/** What the calisthenics rules read on top of the shared history, gathered by the repo. */
export interface CaliRuleData {
  ctx: LadderCtx;
  /** The effective ladders (with your edits). */
  ladders: readonly Ladder[];
  statuses: ReadonlyMap<string, LadderStatus>;
  /** The ordinary next prescription of an exercise: no deload, no welcome back. */
  rx: (exercise: Exercise, ladder: Ladder) => Prescription | null;
  overrides: PrereqOverrides;
  plan: Plan | null;
  goal: Goal | null;
  /** The ladders the plan trains now. */
  planLadders: ReadonlySet<string>;
  retest: CaliSettings['retest'];
  /** A level test is open. */
  testing: boolean;
  /** The calisthenics workout that is open now, if any. */
  open: Session | null;
}
/** The rules read `ctx.cali`, so a data object is always there inside `withCali`. */
type Ctx = RuleContext & { cali: CaliRuleData };

function caliRule(id: CaliRuleId, priority: Rule['priority'], evaluate: (ctx: Ctx) => Omit<Finding, 'ruleId' | 'priority'>[]): Rule {
  return {
    id, priority, scope: 'global', implemented: true,
    evaluate: (ctx) => (ctx.cali ? evaluate(ctx as Ctx).map((f) => ({ ...f, ruleId: id, priority })) : []),
  };
}

const dateOf = (s: Pick<Session, 'startedAt'>): IsoDate => s.startedAt.slice(0, 10);
const isCaliWorkout = (s: Pick<Session, 'day' | 'caliFocus'> | undefined): boolean => s?.day === 'cali' && s.caliFocus !== 'test' && s.caliFocus !== 'gtg';
/** The Monday-to-Sunday week `back` weeks ago (1 = last week). */
function weekOf(today: IsoDate, back: number): { from: IsoDate; to: IsoDate } {
  const from = addDays(weekStartMonday(today), -7 * back);
  return { from, to: addDays(from, 6) };
}
const within = (d: IsoDate, w: { from: IsoDate; to: IsoDate }) => d >= w.from && d <= w.to;

interface Working {
  ladder: Ladder;
  status: LadderStatus;
  exercise: Exercise;
}
/** The ladders you are on now: a step trained in the last 28 days, the ladder in a calisthenics workout. Gym-only pull-ups stay quiet. */
function workingLadders(ctx: Ctx): Working[] {
  const { ctx: c, ladders, statuses } = ctx.cali;
  const sessions = new Map(c.history.sessions.map((s) => [s.id, s]));
  const since = addDays(ctx.today, -CALI_CURRENT_STEP_WINDOW_DAYS);
  const out: Working[] = [];
  for (const ladder of ladders) {
    const status = statuses.get(ladder.id);
    const exercise = status && ctx.exercises.get(status.workingExerciseId);
    if (!status || !exercise || status.source !== 'recent') continue;
    // Chest-to-bar pull-ups move you along the pull-up ladder; the muscle-up ladder starts with its own steps.
    if (trainedIdx(ladder, ladders, c) < 0) continue;
    const inCali = ladder.steps.some((step) => trainedSessions(step, c.history).some((x) => x.date >= since && x.date <= ctx.today && isCaliWorkout(sessions.get(x.sessionId))));
    if (inCali) out.push({ ladder, status, exercise });
  }
  return out;
}

// ---------- C1, C4: move up, step down ----------

export const C1 = caliRule('C1', 2, (ctx) =>
  workingLadders(ctx).flatMap(({ ladder, status, exercise }) => {
    if (!status.readyToMoveUp) return [];
    // The target card decides (pain, the weight you add, a band): the card only ever says what your next target says.
    const rx = ctx.cali.rx(exercise, ladder);
    const next = rx?.ruleId === 'C1' ? ctx.exercises.get(rx.exerciseId) : undefined;
    if (!next) return [];
    const step = ladder.steps[status.workingIdx];
    const seconds = step.range.unit === 's';
    const { sets, value } = step.standard;
    return [{
      targetId: ladder.id,
      exerciseId: exercise.id,
      message: T.C1({ exercise: exercise.name, sets, value, seconds, window: windowText(step, stepSessions(step, ctx.cali.ctx.history), ctx.cali.ctx), next: exercisePhrase(next) }),
      why: [
        { label: 'Standard', value: `${sets} × ${value}${seconds ? ' s' : ''} clean, in ${step.standard.sessions} sessions`, ...(status.graduated[status.workingIdx] ? { date: status.graduated[status.workingIdx]! } : {}) },
        { label: 'Next step', value: next.name },
      ],
      explain: 'You finish a step once you meet its standard in enough sessions. The first targets on the next step start at the bottom of its range.',
      fingerprint: `C1:${ladder.id}:${exercise.id}:${next.id}`,
      link: { type: 'ladder', id: ladder.id },
    }];
  }),
);

export const C4 = caliRule('C4', 2, (ctx) =>
  workingLadders(ctx).flatMap(({ ladder, status, exercise }) => {
    const rx = ctx.cali.rx(exercise, ladder);
    const previous = rx?.ruleId === 'C4' ? ctx.exercises.get(rx.exerciseId) : undefined;
    if (!previous) return [];
    const step = ladder.steps[status.workingIdx];
    const list = stepSessions(step, ctx.cali.ctx.history);
    // Already stepped down: an easier step of this ladder was your last one.
    const last = lastLadderSession(ladder, ctx.cali.ctx.history);
    if (last && last.startedAt > list[list.length - 1].startedAt) return [];
    const scores = list.slice(-CALI_BELOW_RANGE_SESSIONS).map((s) => sessionScore(step, s.sets.map((x) => x.set)));
    const seconds = step.range.unit === 's';
    return [{
      targetId: ladder.id,
      exerciseId: exercise.id,
      message: T.C4({ exercise: exercise.name, min: step.range.min, seconds, scores, previous: exercisePhrase(previous) }),
      why: [
        { label: 'Last two sessions', value: scores.map((s) => `${s}${seconds ? ' s' : ''}`).join(', '), date: list[list.length - 1].date },
        { label: 'Range of this step', value: `${step.range.min}–${step.range.max}${seconds ? ' s' : ' reps'}` },
      ],
      explain: 'Two sessions under the bottom of the range mean the step is too hard for now. A few sessions on the step before bring it back.',
      fingerprint: `C4:${ladder.id}:${exercise.id}:${scores.join(',')}`,
      link: { type: 'ladder', id: ladder.id },
    }];
  }),
);

// ---------- C3: stalled ----------

export const C3 = caliRule('C3', 3, (ctx) => {
  const c = ctx.cali.ctx;
  const recent = ctx.history.pain.filter((m) => recentMark(m, ctx.today));
  return workingLadders(ctx).flatMap(({ ladder, status, exercise }) => {
    if (!status.stalled || status.belowRange || status.graduated[status.workingIdx] || painOn(exercise, recent, ctx.today)) return [];
    const step = ladder.steps[status.workingIdx];
    const list = stepSessions(step, c.history);
    const scores = list.map((s) => scoreOf(step, s, c));
    // How long the best of the last sessions has stood: back to the first session of that run.
    const best = Math.max(...scores.slice(-CALI_STALL_SESSIONS));
    let from = list.length - CALI_STALL_SESSIONS;
    while (from > 0 && scores[from - 1] <= best) from--;
    while (from < list.length - CALI_STALL_SESSIONS && scores[from] < best) from++;
    const weeks = Math.max(2, Math.floor(daysBetween(list[from].date, list[list.length - 1].date) / 7));
    const seconds = step.range.unit === 's';
    const swap = suggestCaliSwaps(exercise, [...ctx.exercises.values()], {
      kit: c.kit, ladders: ctx.cali.ladders, inSessionIds: new Set(), avoidJoints: recent.filter((m) => m.kind === 'joint').map((m) => m.locationId as JointId), limit: 10,
    }).find((o) => o.exercise.cali!.difficulty <= exercise.cali!.difficulty && !lockedOn(ctx, o.exercise))?.exercise;
    const tips = [
      ...(seconds ? [] : [CALI_TIPS.negative]),
      ...(exercise.cali?.gtgOk ? [CALI_TIPS.gtg] : []),
      ...(swap ? [CALI_TIPS.swap(exercisePhrase(swap))] : []),
    ];
    if (tips.length < 2) tips.unshift(CALI_TIPS.rest);
    return [{
      targetId: ladder.id,
      exerciseId: exercise.id,
      message: T.C3({ exercise: exercise.name, score: best, seconds, weeks, tips }),
      why: [
        { label: 'Last sessions', value: scores.slice(-CALI_STALL_SESSIONS).map((s) => `${s}${seconds ? ' s' : ''}`).join(', '), date: list[list.length - 1].date },
        { label: 'What counts', value: step.standard.sets === 1 ? 'your best clean set' : `your set number ${step.standard.sets}, best to worst, clean` },
      ],
      explain: `A step is stalled when its score has not gone up in ${CALI_STALL_SESSIONS} sessions over two weeks or more. Deload weeks don't count.`,
      fingerprint: `C3:${ladder.id}:${exercise.id}:${best}:${Math.floor(weeks / 2)}`,
      link: { type: 'ladder', id: ladder.id },
    }];
  });
});

/** Is this exercise a step you can't train yet (its foundations)? */
function lockedOn(ctx: Ctx, ex: Exercise): boolean {
  const place = ladderStepOf(ex.id, ctx.cali.ladders);
  return !!place && ctx.cali.ctx.lock?.(place.ladder, place.index) != null;
}

// ---------- C5: pain on this movement ----------

export const C5 = caliRule('C5', 1, (ctx) => {
  const { ladders, ctx: c, open } = ctx.cali;
  const sessions = new Map(c.history.sessions.map((s) => [s.id, s]));
  const marks = ctx.history.pain.filter((m) => recentMark(m, ctx.today)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const entryById = new Map(ctx.history.entries.map((e) => [e.id, e]));
  /** The calisthenics exercise a mark was made on. */
  const markedOn = (m: PainMark): string | null => {
    const entry = m.entryId ? entryById.get(m.entryId) : undefined;
    return entry && (entry.sessionId === open?.id || sessions.get(entry.sessionId)?.day === 'cali') ? entry.exerciseId : null;
  };
  /** Did you do this exercise in a calisthenics workout that started after the mark? */
  const doneSince = (id: string, m: PainMark) => (c.history.entriesByExercise.get(id) ?? []).some((e) => {
    const s = sessions.get(e.sessionId);
    return s?.day === 'cali' && Date.parse(s.startedAt) > Date.parse(m.createdAt);
  });
  const out: Omit<Finding, 'ruleId' | 'priority'>[] = [];
  const done = new Set<string>();
  for (const after of [true, false]) {
    for (const m of marks) {
      const own = markedOn(m);
      const ids = after ? (own ? [own] : []) : [...c.history.entriesByExercise.keys()].filter((id) => id !== own && doneSince(id, m));
      for (const id of ids) {
        const ex = ctx.exercises.get(id);
        if (!ex?.cali || done.has(id) || !markTouches(ex, m)) continue;
        // A version that barely loads the wrist is what the card suggests, so it only speaks up when it hurt itself.
        if (!after && m.kind === 'joint' && m.locationId === 'wrist' && ex.cali.wristLoad === 'low') continue;
        done.add(id);
        const kinder = friendlierExercise(ex, m, { exercises: ctx.exercises, ladders, kit: c.kit, locked: (e) => lockedOn(ctx, e) });
        const where = painWhere(m, ctx.labels.muscle);
        const wrist = m.kind === 'joint' && m.locationId === 'wrist';
        out.push({
          targetId: id,
          exerciseId: id,
          message: T.C5({ where, exercise: exercisePhrase(ex), after, instead: kinder ? exercisePhrase(kinder.exercise) : null, lessWrist: wrist && kinder?.kind === 'less' }),
          why: [
            { label: 'Marked', value: `${['Mild', 'Moderate', 'Sharp'][m.severity - 1]}, ${where}`, date: dateOf({ startedAt: m.createdAt }) },
            ...(wrist && ex.cali.wristLoad === 'high' && !redFlag(m) ? [{ label: 'Tip', value: 'Parallettes keep the wrist straighter' }] : []),
          ],
          explain: 'A moderate or sharp pain mark counts for 14 days. Until then targets stay where they are, and the swap list leaves out exercises that load the same joint.',
          fingerprint: `C5:${id}:${m.id}:${m.severity}`,
          group: `pain:${m.kind}:${m.locationId}`,
          ...(after ? { lead: true } : {}),
          ...(kinder ? { swapTo: kinder.exercise.id } : {}),
          link: { type: 'exercise', id },
        });
      }
    }
  }
  return out;
});

// ---------- C6, C9: your goal skill ----------

/** "Planche", "Muscle-up". */
const skillName = (l: Ladder) => l.name.replace(/ ladder$/, '');

/** The goal's skill ladder, if the plan has one. */
const goalLadder = (ctx: Ctx): Ladder | undefined => {
  const id = ctx.cali.plan ? ctx.cali.goal?.skillLadder : null;
  return id ? ctx.cali.ladders.find((l) => l.id === id) : undefined;
};
/** What your plan still waits for before it trains the ladder. "Show advanced skills" doesn't change it: plans build the base first. */
const waitingFor = (ctx: Ctx, ladder: Ladder) => {
  const gate = ladderGate(ladder, ctx.cali.ladders, ctx.cali.ctx, { overrides: ctx.cali.overrides, showAdvanced: false });
  return gate.open ? [] : gate.unmet;
};

export const C6 = caliRule('C6', 3, (ctx) => {
  const ladder = goalLadder(ctx);
  const unmet = ladder ? waitingFor(ctx, ladder) : [];
  if (!ladder || unmet.length === 0) return [];
  const steps = new Set(unmet.flatMap((p) => p.prerequisite.anyOf.flatMap((a) => ('step' in a ? [a.step] : []))));
  // Only what your plan really trains: the ladders these foundations are on.
  const support = ctx.cali.ladders.filter((l) => !l.advanced && ctx.cali.planLadders.has(l.id) && l.steps.some((s) => steps.has(s.exerciseId)));
  return [{
    targetId: ladder.id,
    message: T.C6({ skill: skillName(ladder), missing: unmet.map((p) => lowerFirst(p.prerequisite.label)), support: support.map((l) => `the ${l.name.toLowerCase()}`) }),
    why: unmet.map((p) => ({ label: 'Not yet', value: p.prerequisite.label })),
    explain: 'Straight-arm skills load the elbows and shoulders hard, and tendons adapt slower than muscles. Meeting these first makes the skill safer. The ladder page shows how to meet each one.',
    fingerprint: `C6:${ladder.id}:${unmet.map((p) => p.prerequisite.label).join('|')}`,
    link: { type: 'ladder', id: ladder.id },
  }];
});

export const C9 = caliRule('C9', 4, (ctx) => {
  const { plan, ctx: c, statuses } = ctx.cali;
  const ladder = goalLadder(ctx);
  if (!plan || !ladder || waitingFor(ctx, ladder).length > 0) return [];
  const weeks = Array.from({ length: CALI_SKILL_WEEKS }, (_, i) => weekOf(ctx.today, i + 1));
  const from = weeks[weeks.length - 1].from;
  if (dateOf({ startedAt: plan.createdAt }) > from) return [];
  // Weeks without any training are a break, not too little skill work.
  if (!weeks.every((w) => c.history.sessions.some((s) => isCaliWorkout(s) && within(dateOf(s), w)))) return [];
  const st = statuses.get(ladder.id);
  const working = st && ctx.exercises.get(st.workingExerciseId);
  if (!st || !working || !st.available[st.workingIdx] || painOn(working, ctx.history.pain, ctx.today)) return [];
  const days = [...new Set(ladder.steps.flatMap((step) => trainedSessions(step, c.history).map((x) => x.date)))];
  const counts = weeks.map((w) => days.filter((d) => within(d, w)).length);
  if (counts.some((n) => n >= CALI_SKILL_MIN_PER_WEEK)) return [];
  return [{
    targetId: ladder.id,
    message: T.C9({ skills: `${skillName(ladder)}s`, hasPractice: plan.skillPractice }),
    why: [{ label: 'Last two weeks', value: `${counts[1]} and ${counts[0]} days with skill work` }, { label: 'Works best', value: `${CALI_SKILL_MIN_PER_WEEK} or more days a week` }],
    explain: 'Skills are mostly balance and control, which grow from many short, fresh tries rather than one long session.',
    fingerprint: `C9:${ladder.id}:${weeks[0].from}`,
    link: { type: 'plan', id: plan.id },
  }];
});

// ---------- C7, C8, C11: tests and blocks ----------

export const C7 = caliRule('C7', 4, (ctx) => {
  const { plan, retest, testing, ctx: c } = ctx.cali;
  const last = c.history.tests[0]?.date ?? null;
  if (testing || !retestDue(last, plan && { week: blockWeek(plan, ctx.today), startedOn: plan.blockStartedOn }, retest, ctx.today)) return [];
  return [{
    targetId: 'test',
    message: T.C7(),
    why: [{ label: 'Last test', value: `${daysBetween(last!, ctx.today)} days ago`, date: last! }],
    explain: 'Testing the same things again shows what your training changed, and can move a ladder up to the step you can really do. It never moves you down.',
    fingerprint: `C7:${last}`,
    link: { type: 'test', id: 'test' },
  }];
});

export const C8 = caliRule('C8', 4, (ctx) => {
  const { plan } = ctx.cali;
  if (!plan || !blockOver(plan, ctx.today)) return [];
  return [{
    targetId: plan.id,
    message: T.C8({ block: plan.blockNumber }),
    why: [{ label: 'Block started', value: plan.name, date: plan.blockStartedOn }],
    explain: 'A block is 3 normal weeks and a lighter one. Until you start the next, your sessions go on as normal weeks.',
    fingerprint: `C8:${plan.id}:${plan.blockNumber}`,
    link: { type: 'plan', id: plan.id },
    action: 'start_block',
  }];
});

export const C11 = caliRule('C11', 4, (ctx) => {
  const { plan, ctx: c } = ctx.cali;
  if (!plan) return [];
  const weeks = [weekOf(ctx.today, 2), weekOf(ctx.today, 1)];
  if (dateOf({ startedAt: plan.createdAt }) > weeks[0].from || (plan.blockNumber === 1 && plan.blockStartedOn > weeks[0].from)) return [];
  const sessions = planDone(plan, c.history.sessions);
  const [a, b] = weeks.map((w) => sessions.filter((s) => within(dateOf(s), w)).length);
  const enough = plan.daysPerWeek - CALI_MISSED_PLAN_SESSIONS;
  if (a >= enough || b >= enough) return [];
  return [{
    targetId: plan.id,
    message: T.C11({ done: [a, b], planned: plan.daysPerWeek, smaller: Math.min(plan.daysPerWeek - 1, Math.max(2, a + 1, b + 1)) }),
    why: [{ label: 'Planned', value: `${plan.daysPerWeek} days a week` }, { label: 'Done', value: `${a}, then ${b}` }],
    explain: 'A plan that fits your weeks works better than a bigger one you keep missing. Your steps and history stay as they are.',
    fingerprint: `C11:${plan.id}:${weeks[1].from}`,
    link: { type: 'plan', id: plan.id },
    action: 'change_plan',
    days: Math.min(plan.daysPerWeek - 1, Math.max(2, a + 1, b + 1)),
  }];
});

// ---------- C10: a big jump in volume ----------

export const C10 = caliRule('C10', 3, (ctx) => {
  const cali = new Set(ctx.cali.ctx.history.sessions.filter(isCaliWorkout).map((s) => s.id));
  const sessionOf = new Map(ctx.history.entries.map((e) => [e.id, e.sessionId]));
  const stats = ctx.history.stats.filter((s) => s.date <= ctx.today && cali.has(sessionOf.get(s.entryId) ?? ''));
  const first = stats.reduce<IsoDate | null>((a, s) => (a == null || s.date < a ? s.date : a), null);
  const before = { from: weekOf(ctx.today, CALI_VOLUME_HISTORY_WEEKS).from, to: weekOf(ctx.today, 1).to };
  // Your first weeks are meant to grow: there has to be something to compare with.
  if (!first || first > addDays(before.from, 6)) return [];
  const sets = (w: { from: IsoDate; to: IsoDate }) => stats.filter((s) => within(s.date, w)).reduce((n, s) => n + volumeSetsOf(s), 0);
  const now = Math.round(sets(weekOf(ctx.today, 0)));
  const avg = sets(before) / CALI_VOLUME_HISTORY_WEEKS;
  if (avg <= 0 || now < CALI_VOLUME_JUMP_MIN_SETS || now <= avg * (1 + CALI_VOLUME_JUMP_PCT)) return [];
  const about = Math.max(1, Math.round(avg));
  return [{
    targetId: 'week',
    message: T.C10({ sets: now, avg: about }),
    why: [{ label: 'This week', value: `${now} working sets` }, { label: `Average of the ${CALI_VOLUME_HISTORY_WEEKS} weeks before`, value: `${about} working sets` }],
    explain: 'A big jump in one week is a common way to get sore elbows, wrists or shoulders. Adding a few sets a week is enough.',
    fingerprint: `C10:${weekStartMonday(ctx.today)}`,
  }];
});

// ---------- C12: welcome back ----------

export const C12 = caliRule('C12', 5, (ctx) => {
  const { open, ctx: c } = ctx.cali;
  // A free circuit, EMOM, AMRAP or Tabata has no "last time": its targets don't change after a break.
  if (!open || !isCaliWorkout(open) || (isTimed(open.format) && !open.planId)) return [];
  const gap = breakSince({ sessions: c.history.sessions.filter((s) => s.startedAt < open.startedAt) }, dateOf(open));
  if (!gap) return [];
  return [{
    targetId: open.id,
    message: T.C12({ long: gap === 'long' }),
    why: [{ label: 'Break', value: gap === 'long' ? '4 weeks or more' : '10 days or more' }],
    fingerprint: `C12:${open.id}`,
    ...(gap === 'long' ? { link: { type: 'test' as const, id: 'test' } } : {}),
  }];
});

export const CALI_RULES: readonly Rule[] = [C1, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12];

// W1–W4 and B1: the weekly rules (docs/logic.md 9 and 11). They look at whole Monday-to-Sunday weeks, never the week in progress,
// so nothing says "low" on a Tuesday. They run once a week, when the app opens on a new Monday.
import {
  BALANCE_HOLD_WEEKS,
  DAY_LABEL,
  DAY_BALANCE_RATIO,
  DAY_BALANCE_WEEKS,
  FREQUENCY_WEEKS,
  HAM_QUAD_MIN,
  NEGLECT_DAYS,
  PULL_MUSCLES,
  PULL_PUSH_MIN,
  PUSH_MUSCLES,
  REAR_FRONT_MIN,
  W1_MAX_ADD,
  W1_MAX_FINDINGS,
  W1_MIN_ADD,
  WEEKLY_MIN_TARGET,
} from '../constants';
import { addDays, daysBetween, weekStartMonday } from '../chart';
import { weightRate } from '../bodytrend';
import { weeklySetsByMuscle, type Window } from '../heat';
import { formatPct, GOAL_RATE, goalRangeText, rateStatus } from '../profile';
import { groupShare } from '../balance';
import { volumeSetsOf } from '../calc';
import { isGymExercise } from '../exercises';
import { isDay } from '../session';
import type { Finding, Rule, RuleContext } from './engine';
import type { Exercise, IsoDate, MuscleId } from '@/types';

/** The Monday-to-Sunday week `back` weeks before the one `today` is in (back 1 = last week). */
export function fullWeek(today: IsoDate, back: number): Window {
  const from = addDays(weekStartMonday(today), -7 * back);
  return { from, to: addDays(from, 6), divisor: 1 };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Message templates for the weekly rules, with named slots. */
export const WEEKLY_TEMPLATES = {
  W1: (p: { region: string; sets: number; min: number; max: number; add: number; exercise: string; day: string }) =>
    `${p.region}: ${round1(p.sets)} sets last week (target ${p.min}–${p.max}). Add ${p.add} sets of ${p.exercise} on ${p.day} day.`,
  W2: (p: { region: string; days: number }) => `${p.region} not trained in ${p.days} days.`,
  W3: (p: { pull: number; push: number }) => `Pull ${round1(p.pull)} sets vs push ${round1(p.push)}. Add a row or face pulls on Pull day.`,
  W3rear: (p: { rear: number; front: number }) => `Rear delts ${round1(p.rear)} sets vs front delts ${round1(p.front)}. Add rear delt flies or face pulls.`,
  W3ham: (p: { ham: number; quad: number }) => `Hamstrings ${round1(p.ham)} sets vs quads ${round1(p.quad)}. Add a leg curl or a Romanian deadlift on Legs day.`,
  W3days: (p: { counts: string; skipped: string }) => `In the last 4 weeks: ${p.counts}. ${p.skipped} has been the one skipped.`,
  W4: (p: { region: string }) => `${p.region} below target 3 weeks running with one day a week. Consider running Push Pull Legs twice a week.`,
  B1: (p: { rate: string; goal: string }) => `${p.rate} a week; your goal is ${p.goal}.`,
} as const;

const setsIn = (ctx: RuleContext, w: Window) => weeklySetsByMuscle(ctx.history.stats, ctx.exercises, w, ctx.personal);

/** Days in a window on which a region got at least 2 effective sets (logic 9, frequency). */
function daysWithSets(ctx: RuleContext, w: Window, region: MuscleId): number {
  const perDay = new Map<IsoDate, number>();
  for (const s of ctx.history.stats) {
    if (s.date < w.from || s.date > w.to) continue;
    const ex = ctx.exercises.get(s.exerciseId);
    if (!ex) continue;
    const mine = ctx.personal?.get(s.exerciseId);
    const share = mine ? mine[region] ?? 0 : ex.primary.includes(region) ? 1 : ex.secondary.includes(region) ? 0.5 : 0;
    if (share > 0) perDay.set(s.date, (perDay.get(s.date) ?? 0) + volumeSetsOf(s) * share);
  }
  return [...perDay.values()].filter((v) => v >= 2).length;
}

/**
 * The exercise to suggest for a region: the one you did most in the last 8 weeks, else the first compound for it in the library.
 * Gym exercises only: these messages name a gym day.
 */
function suggestFor(ctx: RuleContext, region: MuscleId): Exercise | undefined {
  const since = addDays(ctx.today, -56);
  const count = new Map<string, number>();
  for (const s of ctx.history.stats) {
    if (s.date < since) continue;
    const ex = ctx.exercises.get(s.exerciseId);
    if (ex && !ex.hidden && isGymExercise(ex) && ex.primary.includes(region)) count.set(ex.id, (count.get(ex.id) ?? 0) + 1);
  }
  const best = [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  if (best) return ctx.exercises.get(best[0]);
  const all = [...ctx.exercises.values()].filter((e) => !e.hidden && isGymExercise(e) && e.primary.includes(region));
  return all.find((e) => e.category === 'compound') ?? all[0];
}

/** Regions that some exercise you have logged trains as a main muscle. The weekly rules only talk about those. */
function trainedAsMain(ctx: RuleContext): Set<MuscleId> {
  const out = new Set<MuscleId>();
  for (const id of ctx.history.statsByExercise.keys()) ctx.exercises.get(id)?.primary.forEach((m) => out.add(m));
  return out;
}

const finding = (f: Omit<Finding, 'priority'>): Finding => ({ priority: 4, ...f });

/** Is this person training at all right now? Weekly rules stay quiet on a quiet month, so a break does not look like a failure. */
const activeRecently = (ctx: RuleContext, days: number) => ctx.history.sessions.some((s) => daysBetween(s.date, ctx.today) <= days && daysBetween(s.date, ctx.today) >= 0);

export const W1: Rule = {
  id: 'W1',
  priority: 4,
  scope: 'muscle',
  implemented: true,
  evaluate(ctx) {
    if (!activeRecently(ctx, 14)) return [];
    const w = fullWeek(ctx.today, 1);
    const sets = setsIn(ctx, w);
    const main = trainedAsMain(ctx);
    const rows = ctx.regions
      .filter((r) => r.targetMin >= WEEKLY_MIN_TARGET && (sets[r.id] ?? 0) < r.targetMin && main.has(r.id))
      .sort((a, b) => (sets[a.id] ?? 0) / a.targetMin - (sets[b.id] ?? 0) / b.targetMin)
      .slice(0, W1_MAX_FINDINGS);
    const out: Finding[] = [];
    for (const r of rows) {
      const ex = suggestFor(ctx, r.id);
      if (!ex) continue;
      const have = sets[r.id] ?? 0;
      const add = Math.min(W1_MAX_ADD, Math.max(W1_MIN_ADD, Math.round(r.targetMin - have)));
      out.push(
        finding({
          ruleId: 'W1',
          targetId: r.id,
          exerciseId: ex.id,
          message: WEEKLY_TEMPLATES.W1({ region: r.label, sets: have, min: r.targetMin, max: r.targetMax, add, exercise: ex.name, day: DAY_LABEL[ex.day] }),
          why: [
            { label: 'Effective sets last week', value: String(round1(have)), date: w.from },
            { label: 'Target', value: `${r.targetMin}–${r.targetMax}` },
            { label: 'Suggested exercise', value: ex.name },
          ],
          explain: 'Most main muscles do best on 10 to 20 effective sets a week (a set on a main muscle counts 1, on a helping muscle ½). Below the range, add 2 to 4 sets on that muscle\'s next day.',
          fingerprint: `W1:${r.id}:${Math.floor(have)}:${w.from}`,
          link: { type: 'muscle', id: r.id },
        }),
      );
    }
    return out;
  },
};
export const W2: Rule = {
  id: 'W2',
  priority: 4,
  scope: 'muscle',
  implemented: true,
  evaluate(ctx) {
    if (!activeRecently(ctx, NEGLECT_DAYS)) return [];
    const last = new Map<MuscleId, IsoDate>();
    for (const s of ctx.history.stats) {
      const ex = ctx.exercises.get(s.exerciseId);
      if (!ex) continue;
      for (const m of [...ex.primary, ...ex.secondary]) if (!last.has(m) || s.date > (last.get(m) as IsoDate)) last.set(m, s.date);
    }
    const out: Finding[] = [];
    for (const r of ctx.regions) {
      const seen = last.get(r.id);
      if (!seen || r.targetMin < WEEKLY_MIN_TARGET) continue;
      const days = daysBetween(seen, ctx.today);
      if (days < NEGLECT_DAYS) continue;
      out.push(
        finding({
          ruleId: 'W2',
          targetId: r.id,
          message: WEEKLY_TEMPLATES.W2({ region: r.label, days }),
          why: [{ label: 'Last trained', value: `${days} days ago`, date: seen }, { label: 'Flagged after', value: `${NEGLECT_DAYS} days` }],
          explain: `A muscle with no sets for ${NEGLECT_DAYS} days is flagged, so nothing gets quietly dropped.`,
          fingerprint: `W2:${r.id}:${Math.floor(days / 7)}`,
          link: { type: 'muscle', id: r.id },
        }),
      );
    }
    return out;
  },
};

export const W3: Rule = {
  id: 'W3',
  priority: 4,
  scope: 'global',
  implemented: true,
  evaluate(ctx) {
    if (!activeRecently(ctx, 14)) return [];
    const out: Finding[] = [];
    const weeks = Array.from({ length: BALANCE_HOLD_WEEKS }, (_, i) => fullWeek(ctx.today, i + 1));
    const per = weeks.map((w) => {
      const perMuscle = setsIn(ctx, w);
      let push = 0;
      let pull = 0;
      for (const s of ctx.history.stats) {
        if (s.date < w.from || s.date > w.to) continue;
        const ex = ctx.exercises.get(s.exerciseId);
        if (!ex) continue;
        push += volumeSetsOf(s) * groupShare(ex, PUSH_MUSCLES);
        pull += volumeSetsOf(s) * groupShare(ex, PULL_MUSCLES);
      }
      return { w, push, pull, rear: perMuscle.delt_rear ?? 0, front: perMuscle.delt_front ?? 0, ham: perMuscle.hamstrings ?? 0, quad: perMuscle.quads ?? 0 };
    });
    const sum = (k: 'push' | 'pull' | 'rear' | 'front' | 'ham' | 'quad') => per.reduce((n, p) => n + p[k], 0);
    const held = (bad: (p: (typeof per)[number]) => boolean) => per.every(bad);

    if (held((p) => p.push > 0 && p.pull < PULL_PUSH_MIN * p.push)) {
      out.push(
        finding({
          ruleId: 'W3', targetId: 'push_pull', message: WEEKLY_TEMPLATES.W3({ pull: sum('pull'), push: sum('push') }),
          why: [{ label: 'Pull sets, last 2 weeks', value: String(round1(sum('pull'))) }, { label: 'Push sets, last 2 weeks', value: String(round1(sum('push'))) }, { label: 'Pull should be at least', value: `${PULL_PUSH_MIN} × push` }],
          explain: 'Pull sets (lats, mid back, rear delts, biceps) below 0.8 × push sets (chest, front delts, triceps) for 2 weeks in a row.',
          fingerprint: `W3:push_pull:${Math.round(sum('pull'))}:${Math.round(sum('push'))}`,
        }),
      );
    }
    if (held((p) => p.front > 0 && p.rear < REAR_FRONT_MIN * p.front)) {
      out.push(
        finding({
          ruleId: 'W3', targetId: 'rear_front', message: WEEKLY_TEMPLATES.W3rear({ rear: sum('rear'), front: sum('front') }),
          why: [{ label: 'Rear delt sets, last 2 weeks', value: String(round1(sum('rear'))) }, { label: 'Front delt sets, last 2 weeks', value: String(round1(sum('front'))) }],
          explain: 'Rear delt sets below one third of front delt sets for 2 weeks in a row.',
          fingerprint: `W3:rear_front:${Math.round(sum('rear'))}:${Math.round(sum('front'))}`,
        }),
      );
    }
    if (held((p) => p.quad > 0 && p.ham < HAM_QUAD_MIN * p.quad)) {
      out.push(
        finding({
          ruleId: 'W3', targetId: 'ham_quad', message: WEEKLY_TEMPLATES.W3ham({ ham: sum('ham'), quad: sum('quad') }),
          why: [{ label: 'Hamstring sets, last 2 weeks', value: String(round1(sum('ham'))) }, { label: 'Quad sets, last 2 weeks', value: String(round1(sum('quad'))) }],
          explain: 'Hamstring sets below 0.6 × quad sets for 2 weeks in a row.',
          fingerprint: `W3:ham_quad:${Math.round(sum('ham'))}:${Math.round(sum('quad'))}`,
        }),
      );
    }

    // Day balance: one of Push, Pull, Legs done twice as often as another over 4 weeks.
    const from = fullWeek(ctx.today, DAY_BALANCE_WEEKS).from;
    const to = fullWeek(ctx.today, 1).to;
    const days = { push: 0, pull: 0, legs: 0 };
    for (const s of ctx.history.sessions) if (s.date >= from && s.date <= to && isDay(s.day)) days[s.day]++;
    const entries = (Object.entries(days) as ['push' | 'pull' | 'legs', number][]).sort((a, b) => a[1] - b[1]);
    const [low, , high] = entries;
    if (high[1] >= 2 && high[1] >= DAY_BALANCE_RATIO * low[1]) {
      out.push(
        finding({
          ruleId: 'W3', targetId: 'days',
          message: WEEKLY_TEMPLATES.W3days({ counts: entries.slice().reverse().map(([d, n]) => `${DAY_LABEL[d]} ${n}`).join(', '), skipped: DAY_LABEL[low[0]] }),
          why: [{ label: 'Workouts in 4 weeks', value: entries.map(([d, n]) => `${DAY_LABEL[d]} ${n}`).join(', ') }, { label: 'Flagged when', value: `one day is done ${DAY_BALANCE_RATIO}× as often as another` }],
          explain: 'Push, Pull and Legs should come round about equally often. One that is done twice as often as another points at the day being skipped.',
          fingerprint: `W3:days:${entries.map(([d, n]) => `${d}${n}`).join('')}`,
        }),
      );
    }
    return out;
  },
};

export const W4: Rule = {
  id: 'W4',
  priority: 4,
  scope: 'muscle',
  implemented: true,
  evaluate(ctx) {
    if (!activeRecently(ctx, 14)) return [];
    const weeks = Array.from({ length: FREQUENCY_WEEKS }, (_, i) => fullWeek(ctx.today, i + 1));
    const perWeek = weeks.map((w) => setsIn(ctx, w));
    const main = trainedAsMain(ctx);
    const candidates = ctx.regions
      .filter((r) => r.targetMin >= WEEKLY_MIN_TARGET && main.has(r.id) && perWeek.every((p) => (p[r.id] ?? 0) < r.targetMin) && weeks.every((w) => daysWithSets(ctx, w, r.id) === 1))
      .sort((a, b) => perWeek.reduce((n, p) => n + (p[a.id] ?? 0), 0) / a.targetMin - perWeek.reduce((n, p) => n + (p[b.id] ?? 0), 0) / b.targetMin)
      .slice(0, W1_MAX_FINDINGS);
    const out: Finding[] = [];
    for (const r of candidates) {
      out.push(
        finding({
          ruleId: 'W4', targetId: r.id, message: WEEKLY_TEMPLATES.W4({ region: r.label }),
          why: [
            { label: 'Weeks below target', value: String(FREQUENCY_WEEKS) },
            { label: 'Sets each week', value: perWeek.map((p) => String(round1(p[r.id] ?? 0))).reverse().join(', ') },
            { label: 'Days a week with 2+ sets', value: '1' },
          ],
          explain: 'With one Push Pull Legs round a week each muscle gets one day. A second round gives low regions more volume without adding long sessions.',
          fingerprint: `W4:${r.id}:${weeks[0].from}`,
          link: { type: 'muscle', id: r.id },
        }),
      );
    }
    return out;
  },
};

export const B1: Rule = {
  id: 'B1',
  priority: 4,
  scope: 'global',
  implemented: true,
  evaluate(ctx) {
    const p = ctx.profile;
    if (!p) return [];
    const rate = weightRate(ctx.history.logs, ctx.today);
    if (!rate) return [];
    const status = rateStatus(p.goal, rate.ratePct);
    if (status === 'in') return [];
    const kg = round1(Math.abs(rate.kgPerWeek));
    return [
      finding({
        ruleId: 'B1',
        targetId: 'global',
        message: WEEKLY_TEMPLATES.B1({ rate: `${rate.kgPerWeek < 0 ? 'Down' : 'Up'} ${kg} kg`, goal: GOAL_RATE[p.goal].short }),
        why: [
          { label: 'Rate, last 2 weeks', value: `${formatPct(rate.ratePct)} a week (${rate.kgPerWeek >= 0 ? '+' : '−'}${kg} kg)` },
          { label: 'Your goal', value: `${GOAL_RATE[p.goal].label}: ${goalRangeText(p.goal)} a week` },
          { label: '7-day average', value: `${round1(rate.then)} kg → ${round1(rate.now)} kg` },
        ],
        explain: 'Body weight is judged by its 7-day average over 2 weeks, never by one day. The target rate depends on your goal.',
        fingerprint: `B1:${p.goal}:${status}:${Math.round(rate.ratePct * 10)}`,
      }),
    ];
  },
};

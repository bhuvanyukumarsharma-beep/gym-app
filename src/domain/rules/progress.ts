// G1 (stalled), G2 (deload due), F1 (felt mismatch), I1 (new record) and the P rules (next target), docs/logic.md 7, 8, 10.
import { DELOAD_DROPPING_EXERCISES, DELOAD_DROP_PCT, DELOAD_PAIN_SESSIONS, DELOAD_WEEKS, FELT_MIN_HITS, FELT_WINDOW, RECENT_PR_DAYS, STALL_NEXT_STEP_SESSIONS, STALL_SESSIONS } from '../constants';
import { daysBetween } from '../chart';
import { trend, trendPoints } from '../calc';
import { formatKg } from '../format';
import { weekWindow, weeklySetsByMuscle } from '../heat';
import { suggestSwaps } from '../swap';
import { computeTarget } from './target';
import { focusIds, type Finding, type Rule, type RuleContext } from './engine';
import type { Exercise, FeltLevel, MuscleId } from '@/types';

const swapNames = (ex: Exercise, ctx: RuleContext, n: number) =>
  suggestSwaps(ex, [...ctx.exercises.values()], { inSessionIds: new Set(), doneBeforeIds: new Set(ctx.history.statsByExercise.keys()), limit: n }).map((s) => s.exercise.name);

// ---------- G1 ----------

export const G1: Rule = {
  id: 'G1',
  priority: 3,
  scope: 'exercise',
  implemented: true,
  evaluate(ctx) {
    const out: Finding[] = [];
    const avg = weeklySetsByMuscle(ctx.history.stats, ctx.exercises, weekWindow('avg4', ctx.today), ctx.personal);
    for (const id of focusIds(ctx)) {
      const ex = ctx.exercises.get(id);
      const stats = (ctx.history.statsByExercise.get(id) ?? []).filter((s) => s.date <= ctx.today);
      if (!ex || ex.hidden || stats.length < STALL_SESSIONS) continue;
      const points = trendPoints(stats);
      if (points.length < STALL_SESSIONS) continue;
      const last = stats.slice(-STALL_SESSIONS);
      if (last.some((s) => s.prFlags.includes('e1rm') || s.prFlags.includes('weight'))) continue;
      const t = trend(points.slice(-STALL_SESSIONS), ctx.today);
      if (!t || t.label === 'improving') continue;

      let stalledFor = 0;
      for (let i = stats.length - 1; i >= 0 && !stats[i].prFlags.includes('e1rm'); i--) stalledFor++;
      let step: 1 | 2 | 3 = stalledFor >= STALL_SESSIONS + 2 * STALL_NEXT_STEP_SESSIONS ? 3 : stalledFor >= STALL_SESSIONS + STALL_NEXT_STEP_SESSIONS ? 2 : 1;
      const region = ctx.regions.find((r) => r.id === ex.primary[0]);
      const weekly = avg[ex.primary[0] as MuscleId] ?? 0;
      if (step === 1 && region && weekly >= region.targetMin) step = 2;

      const sets = last[last.length - 1].workingSets;
      const range = ex.repRangeOverride ?? { min: ex.repMin, max: ex.repMax };
      const label = t.label === 'flat' ? 'flat' : 'dropping';
      const lead = `${ex.name} ${ex.measure === 'reps' ? 'e1RM' : 'best'} ${label} for ${stalledFor} sessions.`;
      let fix: string;
      if (step === 1) fix = `Step 1: add a ${sets + 1}th set. ${region ? region.label : 'The muscle'} is getting ${Math.round(weekly * 10) / 10} sets a week against a target of ${region?.targetMin ?? '?'}–${region?.targetMax ?? '?'}.`;
      else if (step === 2) fix = `Step 2: switch to ${range.max <= 10 ? '10–15' : '5–8'} reps for 4 to 6 weeks.`;
      else {
        const swaps = swapNames(ex, ctx, 2);
        fix = `Step 3: swap to a variation${swaps.length ? `, for example ${swaps.join(' or ')}` : ''}.`;
      }
      out.push({
        ruleId: 'G1',
        targetId: id,
        exerciseId: id,
        priority: 3,
        message: `${lead} ${fix}`,
        why: [
          { label: 'Sessions without a record', value: String(stalledFor) },
          { label: 'Trend', value: `${t.label}, ${(Math.round(t.pctPerWeek * 10) / 10).toFixed(1)}% a week` },
          { label: 'Fix', value: `step ${step} of 3` },
        ],
        explain: `An exercise is stalled when its trend has been flat or dropping for ${STALL_SESSIONS} sessions in a row. The fixes come in order, and the next one starts after ${STALL_NEXT_STEP_SESSIONS} more sessions.`,
        fingerprint: `G1:${id}:${step}:${stalledFor}`,
        link: { type: 'exercise', id },
      });
    }
    return out;
  },
};

// ---------- G2 ----------

export const G2: Rule = {
  id: 'G2',
  priority: 3,
  scope: 'global',
  implemented: true,
  evaluate(ctx) {
    const { sessions, statsByExercise, pain } = ctx.history;
    if (sessions.length === 0) return [];
    if (ctx.settings.deloadUntil && ctx.settings.deloadUntil >= ctx.today) return [];
    const dates = sessions.map((s) => s.date).sort();
    const deloads = sessions.filter((s) => s.isDeload).map((s) => s.date).sort();
    if (deloads.length > 0 && daysBetween(deloads[deloads.length - 1], ctx.today) < 7) return [];
    const reference = deloads.length > 0 ? deloads[deloads.length - 1] : dates[0];
    const weeksSince = Math.floor(daysBetween(reference, ctx.today) / 7);

    const parts: string[] = [];
    const flags: string[] = [];
    if (weeksSince >= DELOAD_WEEKS) {
      parts.push(`${weeksSince} weeks since a light week`);
      flags.push('weeks');
    }
    let dropped = 0;
    for (const stats of statsByExercise.values()) {
      const recent = stats.filter((s) => s.date <= ctx.today);
      const [prev, last] = recent.slice(-2);
      if (last && prev && daysBetween(last.date, ctx.today) < 7 && last.bestE1rm != null && prev.bestE1rm != null && last.bestE1rm < prev.bestE1rm * (1 - DELOAD_DROP_PCT)) dropped++;
    }
    if (dropped >= DELOAD_DROPPING_EXERCISES) {
      parts.push(`${dropped} lifts dropped this week`);
      flags.push('drops');
    }
    const painSessions = new Set(pain.filter((p) => { const a = daysBetween(p.createdAt.slice(0, 10), ctx.today); return a >= 0 && a < 7; }).map((p) => p.sessionId));
    if (painSessions.size >= DELOAD_PAIN_SESSIONS) {
      parts.push(`pain marked in ${painSessions.size} workouts this week`);
      flags.push('pain');
    }
    if (parts.length === 0) return [];
    const text = parts.join(', and ');
    return [
      {
        ruleId: 'G2',
        targetId: 'global',
        priority: 3,
        message: `${text.charAt(0).toUpperCase()}${text.slice(1)}. Take a deload week: same exercises, half the working sets, about 10% lighter.`,
        why: [
          { label: 'Weeks since a light week', value: String(weeksSince), date: reference },
          { label: 'Lifts that dropped this week', value: String(dropped) },
          { label: 'Workouts with pain this week', value: String(painSessions.size) },
        ],
        explain: `A lighter week is suggested after ${DELOAD_WEEKS} weeks of training, when ${DELOAD_DROPPING_EXERCISES} or more lifts drop in the same week, or when pain is marked in ${DELOAD_PAIN_SESSIONS} or more workouts that week.`,
        fingerprint: `G2:${reference}:${flags.join('+')}`,
        action: 'deload',
      },
    ];
  },
};

// ---------- F1 ----------

export const F1: Rule = {
  id: 'F1',
  priority: 4,
  scope: 'exercise',
  implemented: true,
  evaluate(ctx) {
    const out: Finding[] = [];
    const feltByEntry = new Map<string, Map<MuscleId, FeltLevel>>();
    const edited = new Set<string>();
    for (const f of ctx.history.felt) {
      if (f.source !== 'edited') continue;
      edited.add(f.entryId);
      const m = feltByEntry.get(f.entryId) ?? new Map<MuscleId, FeltLevel>();
      m.set(f.muscleId, f.level);
      feltByEntry.set(f.entryId, m);
    }
    for (const id of focusIds(ctx)) {
      const ex = ctx.exercises.get(id);
      if (!ex) continue;
      const entries = ctx.history.entries
        .filter((e) => e.exerciseId === id && edited.has(e.id))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .slice(0, FELT_WINDOW);
      if (entries.length < FELT_MIN_HITS) continue;
      const maps = entries.map((e) => feltByEntry.get(e.id) as Map<MuscleId, FeltLevel>);
      const low = ex.primary.find((p) => maps.filter((m) => (m.get(p) ?? 0) < 2).length >= FELT_MIN_HITS);
      if (!low) continue;
      const strong = [...new Set(maps.flatMap((m) => [...m.keys()]))].find((q) => !ex.primary.includes(q) && maps.filter((m) => m.get(q) === 2).length >= FELT_MIN_HITS);
      if (!strong) continue;
      const lowName = ctx.labels.muscle(low).toLowerCase();
      const strongName = ctx.labels.muscle(strong).toLowerCase();
      const swaps = swapNames(ex, ctx, 3);
      out.push({
        ruleId: 'F1',
        targetId: id,
        exerciseId: id,
        priority: 4,
        message: `On ${ex.name} you mostly feel ${strongName}, not ${lowName}. Cue: ${ex.cue}${swaps.length ? ` Or try ${swaps.join(', ')}.` : ''}`,
        why: [
          { label: 'Not felt or light', value: `${lowName}, in ${maps.filter((m) => (m.get(low) ?? 0) < 2).length} of ${maps.length} workouts` },
          { label: 'Felt strongly', value: `${strongName}, in ${maps.filter((m) => m.get(strong) === 2).length} of ${maps.length} workouts` },
          ...(swaps.length ? [{ label: 'Same muscle, other equipment', value: swaps.join(', ') }] : []),
        ],
        explain: 'Only maps you edited count. If a main muscle was light or not felt in 2 of the last 3 workouts while another muscle was strong, the exercise may not be hitting what it should.',
        fingerprint: `F1:${id}:${low}:${strong}`,
        link: { type: 'exercise', id },
      });
    }
    return out;
  },
};

// ---------- I1 ----------

export const I1: Rule = {
  id: 'I1',
  priority: 5,
  scope: 'exercise',
  implemented: true,
  evaluate(ctx) {
    const out: Finding[] = [];
    for (const id of focusIds(ctx)) {
      const ex = ctx.exercises.get(id);
      const last = (ctx.history.statsByExercise.get(id) ?? []).filter((s) => s.date <= ctx.today).slice(-1)[0];
      if (!ex || !last || last.prFlags.length === 0 || daysBetween(last.date, ctx.today) >= RECENT_PR_DAYS) continue;
      const message = last.prFlags.includes('e1rm') && last.bestE1rm != null ? `New e1RM PR on ${ex.name}: ${formatKg(Math.round(last.bestE1rm * 10) / 10)} kg.`
        : last.prFlags.includes('weight') ? `New heaviest set on ${ex.name}: ${formatKg(last.topLoadKg ?? 0)} kg.`
        : last.prFlags.includes('reps') ? `New rep record on ${ex.name}.`
        : `New volume record on ${ex.name}.`;
      out.push({
        ruleId: 'I1', targetId: id, exerciseId: id, priority: 5, message,
        why: [{ label: 'Record', value: last.prFlags.join(', '), date: last.date }],
        fingerprint: `I1:${last.entryId}`, link: { type: 'exercise', id },
      });
    }
    return out;
  },
};

// ---------- P1–P5 ----------

function targetRule(id: 'P1' | 'P2' | 'P3' | 'P4' | 'P5'): Rule {
  return {
    id,
    priority: 2,
    scope: 'exercise',
    implemented: true,
    evaluate(ctx) {
      const out: Finding[] = [];
      for (const exId of focusIds(ctx)) {
        const ex = ctx.exercises.get(exId);
        const entries = ctx.history.past.get(exId);
        if (!ex || !entries) continue;
        const r = computeTarget({ exercise: { ...ex, stackStepKg: ctx.stackSteps.get(exId) ?? null }, entries, gym: ctx.gym, today: ctx.today });
        if (r.status !== 'target' || r.ruleId !== id) continue;
        out.push({
          ruleId: id, targetId: exId, exerciseId: exId, priority: 2, message: r.message, why: r.why, explain: r.explain, target: r.target,
          fingerprint: `${id}:${exId}:${r.target.weightKg ?? 'x'}:${r.target.aim.join(',')}`, link: { type: 'exercise', id: exId },
        });
      }
      return out;
    },
  };
}

export const P_RULES: Rule[] = (['P1', 'P2', 'P3', 'P4', 'P5'] as const).map(targetRule);

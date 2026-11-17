// S1, S2 and S3: pain rules. Safety first (logic 8). Messages never name a diagnosis and always point to a professional.
import { PAIN_LOAD_CUT, PAIN_RECURRING_COUNT, PAIN_RECURRING_DAYS, PAIN_REPEAT_SESSIONS } from '../constants';
import { daysBetween } from '../chart';
import { formatKg } from '../format';
import { nextLoad, roundToAchievable } from '../loads';
import { jointLabel } from '../pain';
import { suggestSwaps } from '../swap';
import { focusIds, type Finding, type Rule, type RuleContext } from './engine';
import type { JointId, MuscleId, PainMark } from '@/types';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "right knee", "biceps, left". */
export function painLocation(m: Pick<PainMark, 'kind' | 'locationId' | 'side'>, ctx: Pick<RuleContext, 'labels'>): string {
  if (m.kind === 'joint') return jointLabel(m.locationId as JointId, m.side);
  const name = ctx.labels.muscle(m.locationId as MuscleId).toLowerCase();
  return m.side && m.side !== 'both' ? `${name}, ${m.side === 'l' ? 'left' : 'right'}` : name;
}

const markKey = (m: Pick<PainMark, 'kind' | 'locationId' | 'side'>) => `${m.kind}:${m.locationId}:${m.side ?? ''}`;

export const S1: Rule = {
  id: 'S1',
  priority: 1,
  scope: 'global',
  implemented: true,
  evaluate(ctx) {
    const out: Finding[] = [];
    for (const m of ctx.history.pain) {
      if (!(m.severity === 3 || m.type === 'tingling') || m.createdAt.slice(0, 10) !== ctx.today) continue;
      const entry = m.entryId ? ctx.history.entries.find((e) => e.id === m.entryId) : undefined;
      const ex = entry ? ctx.exercises.get(entry.exerciseId) : undefined;
      const what = m.type === 'tingling' ? 'Tingling or numbness' : 'Sharp pain';
      out.push({
        ruleId: 'S1',
        targetId: m.id,
        priority: 1,
        message: `${what}, ${painLocation(m, ctx)}${ex ? `, ${ex.name}` : ''}. Stop this exercise today. If it lasts or limits movement, get it checked by a doctor or physiotherapist.`,
        why: [{ label: 'Marked', value: `${['Mild', 'Moderate', 'Sharp'][m.severity - 1]}${m.type === 'tingling' ? ', tingling or numbness' : ''}`, date: m.createdAt.slice(0, 10) }, { label: 'Where', value: painLocation(m, ctx) }],
        explain: 'Sharp pain, tingling or numbness is a reason to rest that area. The app only points out patterns; it cannot tell you what is wrong.',
        fingerprint: `S1:${m.id}`,
      });
    }
    return out;
  },
};

export const S2: Rule = {
  id: 'S2',
  priority: 1,
  scope: 'global',
  implemented: true,
  evaluate(ctx) {
    const groups = new Map<string, { mark: PainMark; sessions: Set<string> }>();
    for (const m of ctx.history.pain) {
      const age = daysBetween(m.createdAt.slice(0, 10), ctx.today);
      if (age < 0 || age > PAIN_RECURRING_DAYS) continue;
      const k = markKey(m);
      const g = groups.get(k) ?? { mark: m, sessions: new Set<string>() };
      g.sessions.add(m.sessionId);
      groups.set(k, g);
    }
    const out: Finding[] = [];
    for (const [k, g] of groups) {
      if (g.sessions.size < PAIN_RECURRING_COUNT) continue;
      const where = painLocation(g.mark, ctx);
      out.push({
        ruleId: 'S2',
        targetId: k,
        priority: 1,
        message: `${cap(where)} pain in ${g.sessions.size} workouts in the last 2 weeks. Pause exercises that load it, and see a physiotherapist or doctor if it keeps coming back.`,
        why: [{ label: 'Workouts with pain here', value: String(g.sessions.size) }, { label: 'Window', value: `${PAIN_RECURRING_DAYS} days` }],
        explain: `The same spot hurting in ${PAIN_RECURRING_COUNT} or more workouts within ${PAIN_RECURRING_DAYS} days is a pattern worth getting checked.`,
        fingerprint: `S2:${k}:${g.sessions.size}`,
        link: g.mark.kind === 'muscle' ? { type: 'muscle', id: g.mark.locationId } : undefined,
      });
    }
    return out;
  },
};

export const S3: Rule = {
  id: 'S3',
  priority: 1,
  scope: 'exercise',
  implemented: true,
  evaluate(ctx) {
    const out: Finding[] = [];
    for (const id of focusIds(ctx)) {
      const ex = ctx.exercises.get(id);
      if (!ex) continue;
      const entries = ctx.history.entries.filter((e) => e.exerciseId === id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      if (entries.length < PAIN_REPEAT_SESSIONS) continue;
      const keysOf = (entryId: string) => new Set(ctx.history.pain.filter((p) => p.entryId === entryId).map(markKey));
      let shared = keysOf(entries[0].id);
      let streak = 1;
      for (let i = 1; i < entries.length; i++) {
        const next = new Set([...shared].filter((k) => keysOf(entries[i].id).has(k)));
        if (next.size === 0) break;
        shared = next;
        streak++;
      }
      if (streak < PAIN_REPEAT_SESSIONS || shared.size === 0) continue;
      const key = [...shared][0];
      const mark = ctx.history.pain.find((p) => p.entryId === entries[0].id && markKey(p) === key) as PainMark;
      const where = painLocation(mark, ctx);
      const loadEx = { ...ex, stackStepKg: ctx.stackSteps.get(id) ?? null };
      const top = ctx.history.statsByExercise.get(id)?.slice(-1)[0]?.topLoadKg ?? null;
      let cut: number | null = null;
      if (top != null && top > 0 && ex.loadType !== 'band') {
        cut = roundToAchievable(top * (1 - PAIN_LOAD_CUT), loadEx, ctx.gym, 'down');
        if (cut >= top) cut = nextLoad(top, loadEx, ctx.gym, 'down');
        if (cut >= top) cut = null;
      }
      const avoid = mark.kind === 'joint' ? [mark.locationId as JointId] : [];
      const swaps = suggestSwaps(ex, [...ctx.exercises.values()], {
        inSessionIds: new Set(),
        doneBeforeIds: new Set(ctx.history.statsByExercise.keys()),
        avoidJoints: avoid,
        limit: 2,
      }).map((s) => s.exercise.name);
      const swapText = swaps.length > 0 ? ` or swap to ${swaps.join(' or ')}` : '';
      const message =
        cut != null && top != null
          ? `${cap(where)} pain on ${ex.name} ${streak === 2 ? 'twice' : `${streak} times`} in a row. Try ${formatKg(cut)} kg instead of ${formatKg(top)} kg${swapText}. If it keeps happening, get it checked.`
          : `${cap(where)} pain on ${ex.name} ${streak === 2 ? 'twice' : `${streak} times`} in a row. Go lighter${swapText}. If it keeps happening, get it checked.`;
      out.push({
        ruleId: 'S3',
        targetId: id,
        exerciseId: id,
        priority: 1,
        message,
        why: [
          { label: 'Pain here', value: `${where}, ${streak} workouts in a row`, date: entries[0].date },
          ...(cut != null && top != null ? [{ label: 'Load', value: `${formatKg(top)} kg, cut ${Math.round(PAIN_LOAD_CUT * 100)}% to ${formatKg(cut)} kg` }] : []),
          ...(swaps.length > 0 ? [{ label: 'Swaps', value: swaps.join(', ') }] : []),
        ],
        explain: `Pain on the same exercise ${PAIN_REPEAT_SESSIONS} workouts in a row means the load or the movement is not right for you now. The next target drops ${Math.round(PAIN_LOAD_CUT * 100)}%.`,
        fingerprint: `S3:${id}:${key}:${streak}`,
        target: cut != null ? { weightKg: cut, repsMin: ex.repMin, repsMax: ex.repMax, sets: 3, reason: 'S3', aim: [ex.repMin, ex.repMin, ex.repMin] } : undefined,
        link: { type: 'exercise', id },
      });
    }
    return out;
  },
};

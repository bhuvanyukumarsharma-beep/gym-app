// The gym's plateau, record, felt, pain and deload rules read gym workouts only (decision C7). A push-up plateau belongs to the
// ladder card C3, not to "add a 4th set"; a calisthenics record or step down must not ask for a gym deload.
import type { HistoryIndex, Rule, RuleContext } from './engine';

const cache = new WeakMap<HistoryIndex, HistoryIndex>();

/** The history without calisthenics workouts; the very same object when there are none. `stats` stays whole: weekly sets count both sides. */
export function gymHistory(h: HistoryIndex): HistoryIndex {
  const cali = new Set(h.sessions.filter((s) => s.day === 'cali').map((s) => s.id));
  for (const id of h.openCali ?? []) cali.add(id);
  if (cali.size === 0) return h;
  let out = cache.get(h);
  if (!out) {
    const gone = new Set(h.entries.filter((e) => cali.has(e.sessionId)).map((e) => e.id));
    const statsByExercise = new Map([...h.statsByExercise].map(([id, list]) => [id, list.filter((s) => !gone.has(s.entryId))] as const).filter(([, list]) => list.length > 0));
    out = {
      ...h,
      statsByExercise,
      sessions: h.sessions.filter((s) => !cali.has(s.id)),
      entries: h.entries.filter((e) => !gone.has(e.id)),
      felt: h.felt.filter((f) => !gone.has(f.entryId)),
      pain: h.pain.filter((p) => !cali.has(p.sessionId)),
    };
    cache.set(h, out);
  }
  return out;
}

export function gymOnly(rule: Rule): Rule {
  return {
    ...rule,
    evaluate: (ctx: RuleContext) => {
      const history = gymHistory(ctx.history);
      return rule.evaluate(history === ctx.history ? ctx : { ...ctx, history });
    },
  };
}

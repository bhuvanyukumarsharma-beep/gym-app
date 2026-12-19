// Editing a plan (docs/calisthenics SPEC 14.4, 14.8). Pure. The first edit copies the template's sessions into the plan
// (`customSessions`); every later edit changes that copy, and Reset drops it (CA-22).
import { CALI_EDIT_MAX_SETS, CALI_FREE_SETS, CALI_REST_BY_ROLE } from './constants';
import { asTemplate, isEditedSession, pickTemplate, planRotation, planSessions, spreadDays, type PlanEnv } from './plan';
import { resolveSession } from './planSession';
import { moveItem } from '../reorder';
import type { Exercise, Goal, KitState, Ladder, Plan, TemplateSession, TemplateSlot, TrainingLevel, TrainingMode } from '@/types';

type Seeds = Pick<PlanEnv, 'templates' | 'goals'>;

/** Every session you can edit: your copy, or the template's. Also sessions you took out of the order. */
export const copySessions = (plan: Plan, env: Seeds): TemplateSession[] => plan.customSessions ?? planSessions(asTemplate(plan), env.templates, env.goals);

/** A circuit, EMOM or AMRAP: its rounds set the sets, so they are not edited per exercise. */
export const hasRounds = (s: Pick<TemplateSession, 'format'>): boolean => !!s.format && s.format.type !== 'straight' && s.format.type !== 'pairs';

const LEVELS: readonly TrainingLevel[] = ['beginner', 'intermediate', 'advanced'];

/**
 * What the editor starts from. For a session you haven't edited, that is what the plan shows you: the sets with your goal's extras
 * and without what was left out for time, so the first edit changes one thing and not the rest. Exercises waiting for equipment or
 * a prerequisite stay in, as they join by themselves later.
 */
export function editableSession(plan: Plan, key: string, env: PlanEnv): TemplateSession {
  const session = copySessions(plan, env).find((s) => s.key === key);
  if (!session) throw new Error(`This plan has no session "${key}"`);
  if (isEditedSession(plan, key, env) || hasRounds(session)) return session;
  // A session out of the order is not resolved by the plan; ask for it as if it were in.
  const r = resolveSession({ ...plan, customRotation: [key] }, key, env);
  const shown = new Map(r.slots.map((s) => [s.key, s]));
  const cut = new Set(r.dropped.filter((d) => d.kind === 'time').map((d) => d.key));
  const level = plan.level ?? 'beginner';
  const slots = session.slots.filter((s) => !cut.has(s.key)).map((s) => {
    const now = shown.get(s.key);
    return now ? { ...s, sets: { ...s.sets, [level]: now.sets }, restS: now.restS } : s;
  });
  return { ...session, slots };
}

/** Changes one session's exercises. Returns the plan unchanged when the change does nothing. */
export function updateSession(plan: Plan, key: string, change: (s: TemplateSession) => TemplateSession, env: PlanEnv): Plan {
  const from = editableSession(plan, key, env);
  const to = change(from);
  if (JSON.stringify(to) === JSON.stringify(from)) return plan;
  return { ...plan, customSessions: copySessions(plan, env).map((s) => (s.key === key ? to : s)) };
}

export function renameSession(plan: Plan, key: string, name: string, env: Seeds): Plan {
  const next = name.trim();
  const sessions = copySessions(plan, env);
  if (!next || sessions.find((s) => s.key === key)?.name === next) return plan;
  return { ...plan, customSessions: sessions.map((s) => (s.key === key ? { ...s, name: next } : s)) };
}

/** The order sessions come in. A session may repeat or be left out; at least one stays. */
export function setRotation(plan: Plan, keys: readonly string[], env: Seeds): Plan {
  const known = new Set(copySessions(plan, env).map((s) => s.key));
  const next = keys.filter((k) => known.has(k));
  if (next.length === 0 || next.join() === planRotation(plan, env.templates).join()) return plan;
  return { ...plan, customRotation: next };
}

export const resetToTemplate = (plan: Plan): Plan => asTemplate(plan);
/** Undo: the plan's choices as they were, in the block it is in now. */
export const undoTo = (now: Plan, before: Plan): Plan => ({ ...before, status: now.status, blockNumber: now.blockNumber, blockStartedOn: now.blockStartedOn });
export const isCustomised = (plan: Plan): boolean => !!plan.customSessions || !!plan.customRotation;

export type PlanBasics = Partial<Pick<Plan, 'daysPerWeek' | 'minutes' | 'preferredDays' | 'skillPractice'>>;
/** Days, minutes, preferred days and skill practice. New days spread your week again, unless you had chosen your own days. */
export function changeBasics(plan: Plan, patch: PlanBasics): Plan {
  const next = { ...plan, ...patch };
  if (patch.daysPerWeek && patch.daysPerWeek !== plan.daysPerWeek) {
    next.name = plan.name.replace(/, \d days$/, `, ${patch.daysPerWeek} days`);
    if (!patch.preferredDays && plan.preferredDays.join() === spreadDays(plan.daysPerWeek).join()) next.preferredDays = spreadDays(patch.daysPerWeek);
  }
  return next;
}

// ---------- one session's exercises ----------

const LETTERS = 'ABCDEFGHIJKLMNOPQRTUVWXYZ'.split(''); // S is the skill slot
/** Keys follow the order: pair members A1, A2; an exercise on its own keeps its key, or takes the next free letter. */
function rekey(slots: readonly TemplateSlot[]): TemplateSlot[] {
  const pairs = new Set(slots.flatMap((s) => (s.pair ? [s.pair] : [])));
  const used = new Set<string>();
  const count = new Map<string, number>();
  // First the keys that are settled, then new ones for the rest.
  const settled = slots.map((s) => {
    const n = s.pair ? (count.get(s.pair) ?? 0) + 1 : 0;
    if (s.pair) count.set(s.pair, n);
    const key = s.pair ? `${s.pair}${n}` : s.key;
    if (key === '' || used.has(key) || (!s.pair && pairs.has(key[0]))) return null;
    used.add(key);
    return key;
  });
  const numbered = [...used].every((k) => /^\d+$/.test(k));
  return slots.map((s, i) => {
    let key = settled[i];
    if (key === null) {
      const letters = new Set([...pairs, ...[...used].map((k) => k[0])]);
      key = numbered ? String(Math.max(0, ...[...used].map(Number)) + 1) : `${LETTERS.find((l) => !letters.has(l)) ?? `X${i}`}1`;
      used.add(key);
    }
    return s.key === key ? s : { ...s, key };
  });
}
const withoutPair = ({ pair: _p, ...s }: TemplateSlot): TemplateSlot => s;

/** A pair is done back to back, so its exercises sit next to each other. One that was moved away is on its own. */
function tidyPairs(slots: readonly TemplateSlot[]): TemplateSlot[] {
  const best = new Map<string, { from: number; to: number }>();
  for (let i = 0; i < slots.length; i++) {
    const p = slots[i].pair;
    if (!p) continue;
    let to = i;
    while (slots[to + 1]?.pair === p) to++;
    const b = best.get(p);
    if (!b || to - i > b.to - b.from) best.set(p, { from: i, to });
    i = to;
  }
  return slots.map((s, i) => (s.pair && (i < best.get(s.pair)!.from || i > best.get(s.pair)!.to) ? withoutPair(s) : s));
}
const withSlots = (s: TemplateSession, slots: readonly TemplateSlot[]): TemplateSession => ({ ...s, slots: rekey(tidyPairs(slots)) });

export type SlotChoice = { kind: 'ladder'; ladder: Ladder } | { kind: 'easier'; ladder: Ladder } | { kind: 'exercise'; exercise: Exercise };
/** A new exercise for a session: 3 sets and the usual rest for its kind. It gets its key when it is added. */
export function newSlot(c: SlotChoice): TemplateSlot {
  const area = c.kind === 'exercise' ? c.exercise.day : c.ladder.area;
  const role = c.kind !== 'exercise' && c.ladder.kind === 'skill' ? 'skill' : area === 'core' ? 'core' : c.kind === 'ladder' ? 'strength' : 'accessory';
  const sets = sameSets(CALI_FREE_SETS);
  const source = c.kind === 'ladder' ? { choose: [c.ladder.id] } : c.kind === 'easier' ? { support: { ladder: c.ladder.id, offset: -1 } } : { exercise: c.exercise.id };
  return { key: '', role, ...source, sets, restS: CALI_REST_BY_ROLE[role] };
}
export const addSlot = (s: TemplateSession, slot: TemplateSlot): TemplateSession => withSlots(s, [...s.slots, slot]);
/** Takes an exercise out; the last one stays. */
export const removeSlot = (s: TemplateSession, key: string): TemplateSession =>
  s.slots.length < 2 || !s.slots.some((x) => x.key === key) ? s : withSlots(s, s.slots.filter((x) => x.key !== key));
export const moveSlot = (s: TemplateSession, from: number, to: number): TemplateSession => (from === to ? s : withSlots(s, moveItem(s.slots, from, to)));

export function updateSlot(s: TemplateSession, key: string, patch: Partial<Pick<TemplateSlot, 'sets' | 'restS' | 'optional'>>): TemplateSession {
  return { ...s, slots: s.slots.map((x) => {
    if (x.key !== key) return x;
    const { optional, ...next } = { ...x, ...patch };
    return optional ? { ...next, optional } : next;
  }) };
}
/** The same sets at every training level. */
export const sameSets = (n: number): TemplateSlot['sets'] => Object.fromEntries(LEVELS.map((l) => [l, Math.max(1, Math.min(CALI_EDIT_MAX_SETS, n))])) as TemplateSlot['sets'];

/** Puts an exercise in a pair, right after its partner, or on its own with null. */
export function setPair(s: TemplateSession, key: string, pair: string | null): TemplateSession {
  const from = s.slots.findIndex((x) => x.key === key);
  if (from < 0 || (s.slots[from].pair ?? null) === pair) return s;
  const slot = pair ? { ...s.slots[from], pair } : withoutPair(s.slots[from]);
  const rest = s.slots.filter((_, i) => i !== from);
  const partner = pair ? rest.findLastIndex((x) => x.pair === pair) : -1;
  rest.splice(partner >= 0 ? partner + 1 : from, 0, slot);
  return withSlots(s, rest);
}

// ---------- the goal ----------

/**
 * A new goal for a plan (SPEC 14.8): 'keep' when the goal gives the same template, so the plan and your edits stay; 'new' when
 * it needs another one.
 */
export function goalChange(plan: Plan, goal: Goal, kit: Pick<KitState, 'items'>, mode: TrainingMode): 'same' | 'keep' | 'new' {
  if (goal.id === plan.goalId) return 'same';
  return pickTemplate(goal, plan.daysPerWeek, kit, mode) === plan.templateId ? 'keep' : 'new';
}
export const withGoal = (plan: Plan, goal: Goal): Plan => ({ ...plan, goalId: goal.id, skillPractice: plan.skillPractice && goal.skillLadder != null });

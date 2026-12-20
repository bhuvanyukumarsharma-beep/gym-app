// The rule engine (docs/build-spec.md 5.2): pure rules over a read-only history index, merged into stored suggestions.
import { MAX_HOME, MAX_PER_EXERCISE, S1_SNOOZE_DAYS, SNOOZE_DAYS } from '../constants';
import { addDays } from '../chart';
import type { GymProfile } from '../loads';
import type { PersonalWeights } from '../heat';
import type { Profile } from '../profile';
import type { CaliRuleData } from './cali';
import type { PastEntry, RuleId, Target, WhyItem } from './types';
import type { BodyLog, EntryStat, Exercise, FeltMark, IsoDate, IsoDateTime, MuscleId, MuscleRegion, PainMark, SessionDay, Suggestion } from '@/types';

/** Read-only history, built once by the repo. Entries and sessions are those of finished workouts. */
export interface HistoryIndex {
  stats: readonly EntryStat[];
  /** Stats of each exercise, oldest first. */
  statsByExercise: ReadonlyMap<string, readonly EntryStat[]>;
  sessions: readonly { id: string; date: IsoDate; day: SessionDay; isDeload: boolean }[];
  entries: readonly { id: string; sessionId: string; exerciseId: string; date: IsoDate }[];
  felt: readonly FeltMark[];
  pain: readonly PainMark[];
  logs: readonly BodyLog[];
  /** Past workouts with sets, newest first, only for the exercises being looked at (`focus`). */
  past: ReadonlyMap<string, readonly PastEntry[]>;
  /** Open calisthenics workouts: their pain marks are in `pain` already, but they are in no other list. */
  openCali?: readonly string[];
}

export interface RuleContext {
  today: IsoDate;
  exercises: ReadonlyMap<string, Exercise>;
  regions: readonly MuscleRegion[];
  history: HistoryIndex;
  gym: GymProfile;
  /** Stack steps saved on exercise notes, by exercise id. */
  stackSteps: ReadonlyMap<string, number>;
  settings: { deloadUntil?: IsoDate; lastWeeklyRunAt?: IsoDate };
  /** Your goal and body details, or null before you set them. */
  profile: Profile | null;
  labels: { muscle: (id: MuscleId) => string };
  /** "Count volume by what I feel": your own muscle split per exercise, or undefined when the setting is off. */
  personal?: PersonalWeights;
  /** The exercises an exercise-scope rule should look at; null means every exercise with history. */
  focus: readonly string[] | null;
  /** What the calisthenics rules read; null when there is nothing calisthenics yet, then they say nothing. */
  cali?: CaliRuleData | null;
}

export interface Finding {
  ruleId: RuleId;
  targetId: string;
  exerciseId?: string;
  priority: 1 | 2 | 3 | 4 | 5;
  message: string;
  why: WhyItem[];
  explain?: string;
  target?: Target;
  /** Ruleid + target + the numbers that matter. A different fingerprint means "worse", so a dismissal no longer applies. */
  fingerprint: string;
  link?: Suggestion['link'];
  action?: Suggestion['action'];
  days?: number;
  swapTo?: string;
  group?: string;
  lead?: boolean;
}

export interface Rule {
  id: RuleId;
  priority: 1 | 2 | 3 | 4 | 5;
  scope: 'exercise' | 'muscle' | 'global';
  /** False for rules whose logic arrives later (W1–W4, B1 in M6). */
  implemented: boolean;
  evaluate(ctx: RuleContext): Finding[];
}

/** The exercises an exercise-scope rule should look at. */
export function focusIds(ctx: Pick<RuleContext, 'focus' | 'history'>): string[] {
  return ctx.focus ? [...ctx.focus] : [...ctx.history.statsByExercise.keys()];
}

/** Runs the given rules (all of them when `ids` is omitted) and returns every finding, safety first. */
export function runRules(rules: readonly Rule[], ctx: RuleContext, ids?: readonly RuleId[]): Finding[] {
  const wanted = ids ? new Set<RuleId>(ids) : null;
  const out = rules.filter((r) => !wanted || wanted.has(r.id)).flatMap((r) => r.evaluate(ctx));
  return out.sort((a, b) => a.priority - b.priority);
}

/** C1–C12: the calisthenics rules, shown on the calisthenics side and in Both mode. */
export const isCaliRule = (ruleId: string): boolean => /^C\d+$/.test(ruleId);

export const suggestionId = (ruleId: string, targetId: string) => `${ruleId}:${targetId}`;

export interface MergeResult {
  put: Suggestion[];
  remove: string[];
}

/**
 * Brings stored suggestions in line with a run. For the rules that ran (and, for exercise rules, only the exercises looked at):
 * rows with no finding any more are removed; findings replace the row with the same id. A dismissal survives only while the
 * fingerprint is unchanged. Rows of other rules are left alone. Calisthenics rules always look at everything.
 */
export function mergeSuggestions(
  existing: readonly Suggestion[],
  findings: readonly Finding[],
  ran: readonly RuleId[],
  scope: { exerciseIds: readonly string[] | null },
  now: IsoDateTime,
): MergeResult {
  const ranSet = new Set<string>(ran);
  const inScope = new Set(scope.exerciseIds ?? []);
  const byId = new Map(existing.map((s) => [s.id, s]));
  const put: Suggestion[] = [];
  const found = new Set<string>();
  for (const f of findings) {
    const id = suggestionId(f.ruleId, f.targetId);
    found.add(id);
    const old = byId.get(id);
    const same = old && old.fingerprint === f.fingerprint;
    put.push({
      id,
      ruleId: f.ruleId,
      targetId: f.targetId,
      exerciseId: f.exerciseId,
      priority: f.priority,
      message: f.message,
      why: f.why,
      explain: f.explain,
      fingerprint: f.fingerprint,
      createdAt: same ? old.createdAt : now,
      dismissedUntil: same ? old.dismissedUntil : undefined,
      target: f.target,
      link: f.link,
      action: f.action,
      ...(f.days != null ? { days: f.days } : {}),
      ...(f.swapTo ? { swapTo: f.swapTo } : {}),
      ...(f.group ? { group: f.group } : {}),
      ...(f.lead ? { lead: true } : {}),
    });
  }
  const remove = existing
    .filter((s) => ranSet.has(s.ruleId) && !found.has(s.id) && (scope.exerciseIds == null || s.exerciseId == null || isCaliRule(s.ruleId) || inScope.has(s.exerciseId)))
    .map((s) => s.id);
  return { put, remove };
}

export const isSnoozed = (s: Pick<Suggestion, 'dismissedUntil'>, today: IsoDate): boolean => s.dismissedUntil != null && s.dismissedUntil > today;

/** The day a dismissal ends: S1 comes back tomorrow, everything else after SNOOZE_DAYS. */
export const snoozeUntil = (ruleId: string, today: IsoDate): IsoDate => addDays(today, ruleId === 'S1' ? S1_SNOOZE_DAYS : SNOOZE_DAYS);

/** Rules whose findings can be a card on Home. Next targets, felt notes and records live on the exercise and summary instead; C12 on the open workout. */
export const HOME_RULES: ReadonlySet<string> = new Set(['S1', 'S2', 'G1', 'G2', 'C1', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11']);

/** Safety first; sharp or returning pain (S1–S3) before a kinder exercise (C5). */
const rank = (s: Suggestion) => (s.ruleId === 'C5' ? s.priority + 0.5 : s.priority);
const byPriorityThenNewest = (a: Suggestion, b: Suggestion) => rank(a) - rank(b) || (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);

/**
 * Home: not dismissed, safety first, then priority, newest first; at most MAX_HOME. Of a group (one sore spot) one card shows,
 * and dismissing it doesn't bring up the next one.
 */
export function homeSuggestions(rows: readonly Suggestion[], today: IsoDate): Suggestion[] {
  const lead = new Map<string, Suggestion>();
  for (const s of rows) {
    if (!s.group) continue;
    const cur = lead.get(s.group);
    if (!cur || (s.lead && !cur.lead) || (!!s.lead === !!cur.lead && byPriorityThenNewest(s, cur) < 0)) lead.set(s.group, s);
  }
  return rows.filter((s) => HOME_RULES.has(s.ruleId) && !isSnoozed(s, today) && (!s.group || lead.get(s.group) === s)).sort(byPriorityThenNewest).slice(0, MAX_HOME);
}

/** Everything worth saying about one exercise (not its next target, which has its own card), safety first. */
export function exerciseSuggestions(rows: readonly Suggestion[], exerciseId: string, today: IsoDate, limit = Infinity): Suggestion[] {
  return rows
    .filter((s) => s.exerciseId === exerciseId && !/^P\d$/.test(s.ruleId) && s.ruleId !== 'I1' && !isSnoozed(s, today))
    .sort(byPriorityThenNewest)
    .slice(0, limit);
}

/** One line for an exercise row on a list: the single most important finding. */
export const exerciseRowSuggestion = (rows: readonly Suggestion[], exerciseId: string, today: IsoDate): Suggestion | undefined => exerciseSuggestions(rows, exerciseId, today, MAX_PER_EXERCISE)[0];

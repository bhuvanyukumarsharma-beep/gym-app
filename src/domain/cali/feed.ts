// What calisthenics adds to the changes feed (calisthenics spec 16.3). Built from history on demand, like the rest of the feed.
import { addDays, weekStartMonday } from '../chart';
import type { CaliFeedKind, CaliFeedPart, FeedEvent, FeedLink } from '../feed';
import { CALI_BLOCK_WEEKS } from './constants';
import { exercisePhrase } from './format';
import { levelLine } from './ladderView';
import { graduated, stepSessions, type LadderCtx } from './ladders';
import { stepsGained } from './progress';
import { PROFILE_AREAS, PROFILE_AREA_LABEL, latestResults, resultsAsOf, strengthProfile, testSessions, type TestEnv } from './tests';
import type { EntryStat, IsoDate, Ladder, Plan, PrereqOverrides } from '@/types';

export interface CaliFeedInput {
  stats: readonly EntryStat[];
  /** The effective ladders (with your edits). */
  ladders: readonly Ladder[];
  ctx: LadderCtx;
  testEnv: TestEnv;
  plans: readonly Plan[];
  prereqOverrides: PrereqOverrides;
}

/** "pull-up ladder", "L-sit ladder". */
const ladderPhrase = (l: Pick<Ladder, 'name'>): string => (/^[A-Z]-/.test(l.name) ? l.name : l.name.charAt(0).toLowerCase() + l.name.slice(1));

/** "pull-ups (pull-up ladder)", or with a comma after a name that already ends in brackets. */
const stepOn = (step: string, l: Pick<Ladder, 'name'>): string => (step.endsWith(')') ? `${step}, ${ladderPhrase(l)}` : `${step} (${ladderPhrase(l)})`);

/** The first date each foundation of an advanced ladder was met, and so the date the ladder unlocked; null while one is open. */
function unlockedOn(ladder: Ladder, i: CaliFeedInput): IsoDate | null {
  let on: IsoDate = '';
  for (const p of ladder.prerequisites) {
    const dates = p.anyOf.flatMap((a): IsoDate[] => {
      if ('test' in a) return i.ctx.history.tests.filter((t) => t.testId === a.test && t.value >= a.min).map((t) => t.date);
      return i.ladders.flatMap((l) => {
        const idx = l.steps.findIndex((s) => s.exerciseId === a.step);
        const g = idx >= 0 ? graduated(l, idx, i.ctx) : null;
        return g?.on ? [g.on] : [];
      });
    }).sort();
    if (dates.length === 0) return null;
    if (dates[0] > on) on = dates[0];
  }
  return on || null;
}

/** The Sunday each finished block ended: it had workouts, its last week has passed and no later block cut it short. */
function blocksFinished(plan: Plan, i: CaliFeedInput): { block: number; on: IsoDate }[] {
  const starts = new Map<number, IsoDate>();
  for (const s of i.ctx.history.sessions) {
    if (s.planId !== plan.id || !s.blockNumber || !s.blockWeek || starts.has(s.blockNumber)) continue;
    starts.set(s.blockNumber, addDays(weekStartMonday(s.startedAt.slice(0, 10)), -7 * (s.blockWeek - 1)));
  }
  return [...starts].flatMap(([block, start]) => {
    const on = addDays(start, 7 * CALI_BLOCK_WEEKS - 1);
    const next = starts.get(block + 1) ?? (plan.blockNumber === block + 1 ? plan.blockStartedOn : null);
    const stopped = (next != null && next <= on) || (plan.archivedAt != null && plan.archivedAt.slice(0, 10) <= on);
    return !stopped && on < i.ctx.today ? [{ block, on }] : [];
  });
}

/** Every calisthenics event, and the first workouts on a ladder (they replace "Added …"). `entries` is filled in by the caller. */
export function caliFeed(i: CaliFeedInput): CaliFeedPart {
  const { history, exercises, today } = i.ctx;
  const events: FeedEvent[] = [];
  const started = new Set<string>();
  const add = (kind: CaliFeedKind, date: IsoDate, key: string, text: string, link: FeedLink) =>
    events.push({ id: `${kind}:${key}:${date}`, date, kind, group: kind === 'cali_step' ? 'records' : 'changes', text, link, cali: true });

  const byId = new Map(i.ladders.map((l) => [l.id, l]));
  for (const s of stepsGained(i.stats, i.ladders, exercises, today)) {
    add('cali_step', s.date, s.ladderId, `New step: ${stepOn(s.name, byId.get(s.ladderId)!)}`, { type: 'ladder', id: s.ladderId });
  }

  const caliSessions = new Set(history.sessions.filter((s) => s.day === 'cali').map((s) => s.id));
  for (const ladder of i.ladders) {
    const link: FeedLink = { type: 'ladder', id: ladder.id };
    const line = levelLine(ladder, i.ctx);
    const first = line.find((p) => caliSessions.has(p.sessionId));
    // A shared exercise done in the gym puts you on a ladder too, but the ladder starts with your first calisthenics workout on it.
    if (first) {
      add('cali_ladder', first.date, ladder.id, `Started the ${ladderPhrase(ladder)}`, link);
      for (const step of ladder.steps) for (const s of stepSessions(step, history)) if (s.sessionId === first.sessionId) for (const x of s.sets) started.add(`${x.exerciseId}:${first.date}`);
    }
    line.forEach((p, n) => {
      const ex = n > 0 && p.stepIdx < line[n - 1].stepIdx && caliSessions.has(p.sessionId) ? exercises.get(ladder.steps[p.stepIdx].exerciseId) : undefined;
      if (ex) add('cali_step_down', p.date, ladder.id, `Moved back to ${stepOn(exercisePhrase(ex), ladder)}`, link);
    });
    const on = ladder.advanced && ladder.prerequisites.length > 0 ? unlockedOn(ladder, i) : null;
    if (on) add('cali_unlock', on, ladder.id, `${ladder.name} unlocked: its foundations are done`, link);
    const shown = i.prereqOverrides[ladder.id];
    if (shown) add('cali_override', shown.slice(0, 10), ladder.id, `You chose to show the ${ladderPhrase(ladder)} before its foundations`, link);
  }

  for (const t of testSessions(history.tests)) {
    const profile = strengthProfile(latestResults(resultsAsOf(history.tests, t.sessionId, true)), i.testEnv);
    const levels = PROFILE_AREAS.filter((a) => profile[a].level != null).map((a) => `${PROFILE_AREA_LABEL[a].toLowerCase()} ${profile[a].level}`);
    add('cali_test', t.date, t.sessionId, levels.length > 0 ? `Level test: ${levels.join(', ')}` : 'Level test', { type: 'test', id: t.sessionId });
  }

  const plans = [...i.plans].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  plans.forEach((p, n) => {
    const link: FeedLink = p.status === 'active' ? { type: 'plan', id: p.id } : null;
    add('cali_plan', p.createdAt.slice(0, 10), p.id, n === 0 ? `Started the plan ${p.name}` : `Changed plan to ${p.name}`, link);
    for (const b of blocksFinished(p, i)) add('cali_block', b.on, `${p.id}:${b.block}`, `Finished block ${b.block} of ${p.name}`, link);
  });
  return { events, started, entries: new Set() };
}

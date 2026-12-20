// C6 through the repo with the mixed sample data: 12 gym weeks and 14 calisthenics weeks on a plan (spec 16; CA-26, CA-27).
import 'fake-indexeddb/auto';
import { liveQuery } from 'dexie';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { TEST_BY_ID } from '@/data/caliSeed';
import { MUSCLES } from '@/data/seed';
import { createRepo, type Repo } from '@/data/repo';
import { loadSampleData } from '@/dev/loadSample';
import { generateCaliSample } from '@/dev/sampleCali';
import { addDays, weekStartMonday } from '@/domain/chart';
import { caliBadges, isRecord } from '@/domain/cali/records';
import { caliFeed } from '@/domain/cali/feed';
import { buildCaliRecordCards, caliEntryIds, caliMonth, caliWeek, exerciseRows, newestSteps, recentWork, statsOfKind, stepsGained, trainedInCali } from '@/domain/cali/progress';
import { buildFeed, filterFeed } from '@/domain/feed';
import { weekWindow, weeklySetsByMuscle } from '@/domain/heat';
import { buildMonthlyRecap } from '@/domain/recap';
import { buildRecordCards } from '@/domain/records';
import { buildWeeklyReport } from '@/domain/weekly';
import { isoDateLocal } from '@/domain/time';
import type { Exercise } from '@/types';

const NOW = new Date(2026, 11, 18, 20, 0); // a Friday
const TODAY = isoDateLocal(NOW);
let db: GymDB;
let repo: Repo;
let byId: Map<string, Exercise>;

async function load() {
  const [inputs, cali, feed] = await Promise.all([repo.progressInputs(), repo.cali.progressData(NOW), repo.feedHistory()]);
  return { inputs, cali, feed, entries: caliEntryIds(inputs) };
}
let d: Awaited<ReturnType<typeof load>>;

beforeAll(async () => {
  db = new GymDB('c6-sample');
  repo = createRepo(db);
  await repo.init();
  await loadSampleData(db, repo, NOW, 12, 14);
  byId = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
  d = await load();
}, 60_000);
afterAll(() => db.delete());

describe('the mixed sample tells every story', () => {
  it('is the same every time', () => expect(generateCaliSample(TODAY, 14)).toEqual(generateCaliSample(TODAY, 14)));
  it('has both kinds of workout, steps gained, a step down, tests, GTG days, deload weeks and a finished block', () => {
    const { events } = caliFeed({ stats: d.inputs.stats, ladders: d.cali.ladders, ctx: d.cali.ctx, testEnv: d.cali.testEnv, plans: d.cali.plans, prereqOverrides: d.cali.prereqOverrides });
    const kinds = new Set(events.map((e) => e.kind));
    for (const k of ['cali_step', 'cali_step_down', 'cali_ladder', 'cali_test', 'cali_plan', 'cali_block'] as const) expect([...kinds], k).toContain(k);
    expect(d.inputs.sessions.some((s) => s.day !== 'cali')).toBe(true);
    expect(d.cali.ctx.history.sessions.some((s) => s.caliFocus === 'gtg')).toBe(true);
    expect(d.inputs.sessions.some((s) => s.day === 'cali' && s.isDeload)).toBe(true);
  });
});

describe('CA-26: the summary badges, the record wall and the recap agree', () => {
  it('for every calisthenics exercise: the wall is new exactly when a badge was shown in the last 14 days', () => {
    const mine = trainedInCali(d.inputs.stats, d.entries);
    const cards = buildCaliRecordCards(d.inputs.stats.filter((s) => mine.has(s.exerciseId)), byId, d.entries, TODAY);
    expect(cards.length).toBeGreaterThan(5);
    for (const c of cards) {
      const rows = d.inputs.stats.filter((s) => s.exerciseId === c.exerciseId);
      const badged = rows.filter((s) => d.entries.has(s.entryId) && caliBadges(s.cali, 'x').length > 0);
      const last = badged.map((s) => s.date).sort().pop();
      expect(c.isNew, c.exerciseId).toBe(last != null && last >= addDays(TODAY, -14));
      if (last) expect(c.latestRecord).toBe(last);
      const best = Math.max(0, ...rows.map((s) => s.cali?.repsBest['0|'] ?? 0));
      if (best > 0) expect(c.records.reps?.value).toBe(best);
    }
  });
  it('the recap counts what the summaries show, and the reports of its weeks list the same records', () => {
    const month = TODAY.slice(0, 7);
    const recap = buildMonthlyRecap({ stats: d.inputs.stats, sessions: d.inputs.sessions, exById: byId, caliEntries: d.entries }, month);
    const shown = d.inputs.stats.filter((s) => s.date.startsWith(month) && (d.entries.has(s.entryId) && s.cali ? caliBadges(s.cali, 'x').length > 0 : s.prFlags.length > 0));
    expect(recap.newRecords).toBe(shown.length);
    expect(shown.length).toBeGreaterThan(0);
    const steps = caliMonth({ sessions: d.inputs.sessions, stats: d.inputs.stats, tests: d.cali.ctx.history.tests, testById: TEST_BY_ID, ladders: d.cali.ladders, exercises: byId }, month).steps;
    expect(steps).toEqual(stepsGained(d.inputs.stats, d.cali.ladders, byId, TODAY).filter((s) => s.date.startsWith(month)));
  });
  it('the summary and the wall name the same newest step of a ladder', async () => {
    const [newest] = newestSteps(d.inputs.stats, d.cali.ladders, byId, TODAY);
    const stat = d.inputs.stats.find((s) => s.date === newest.date && s.cali?.newStep?.ladderId === newest.ladderId)!;
    const session = d.inputs.entries.find((e) => e.id === stat.entryId)!.sessionId;
    const sum = await repo.cali.sessionSummary(session, NOW);
    expect(sum!.progress.some((p) => p.ladderId === newest.ladderId && p.newStep)).toBe(true);
  });
});

describe('an exercise done in both kinds of workout', () => {
  it('shows gym numbers under Gym and calisthenics numbers under Calisthenics', () => {
    const rows = (kind: 'all' | 'gym' | 'cali') => exerciseRows(d.inputs.stats, d.entries, byId, kind, TODAY);
    expect(rows('all').length).toBe(new Set(d.inputs.stats.map((s) => s.exerciseId)).size);
    expect(rows('gym').every((r) => r.gym && !r.cali)).toBe(true);
    const push = rows('cali').find((r) => r.exerciseId === 'push_up')!;
    expect(push.cali!.sessions).toBe(statsOfKind(d.inputs.stats, d.entries, 'cali').filter((s) => s.exerciseId === 'push_up').length);
    expect(rows('cali').every((r) => byId.get(r.exerciseId)?.cali ? !!r.cali : !!r.gym)).toBe(true);
    // Newest first.
    const dates = rows('all').map((r) => r.lastDate);
    expect(dates).toEqual([...dates].sort().reverse());
  });
  it('recent work leaves GTG days out and counts the sets where the form broke', () => {
    const all = recentWork(d.cali.ctx.history, 'pull_up', 'all', 100);
    const gtgDays = new Set(d.cali.ctx.history.sessions.filter((s) => s.caliFocus === 'gtg').map((s) => s.id));
    expect(all.length).toBeGreaterThan(5);
    expect(all.some((r) => gtgDays.has(r.sessionId))).toBe(false);
    expect(all.some((r) => r.formBroke === 1)).toBe(true);
    expect(recentWork(d.cali.ctx.history, 'pull_up', 'gym', 100)).toEqual([]);
    expect(recentWork(d.cali.ctx.history, 'pull_up', 'all', 3)).toEqual(all.slice(0, 3));
  });
});

describe('laddersAndTests', () => {
  it('gives the same ladders and test results as the full history', async () => {
    const light = await repo.cali.laddersAndTests();
    expect(light.ladders).toEqual(d.cali.ladders);
    expect(light.tests).toEqual(d.cali.ctx.history.tests);
    expect(light.tests.length).toBeGreaterThan(5);
  });
});

describe('CA-27: the weekly report of a mixed week', () => {
  it('counts calisthenics workouts by focus, its sets in the muscles and the ladders trained', () => {
    const week = addDays(weekStartMonday(TODAY), -7);
    const report = buildWeeklyReport({ stats: d.inputs.stats, sessions: d.inputs.sessions, pain: d.inputs.pain, logs: d.inputs.logs, exById: byId, regions: MUSCLES, profile: null, suggestions: [], today: TODAY, caliEntries: d.entries }, week);
    const cali = caliWeek({ sessions: d.inputs.sessions, stats: d.inputs.stats, ladders: d.cali.ladders, statuses: d.cali.statuses, lines: d.cali.lines, exercises: byId, today: TODAY }, week);
    const inWeek = d.inputs.sessions.filter((s) => s.date >= week && s.date <= addDays(week, 6));
    expect(report.sessions.total).toBe(inWeek.length);
    expect(cali.focuses.reduce((n, f) => n + f.count, 0)).toBe(inWeek.filter((s) => s.day === 'cali').length);
    expect(cali.trained.map((t) => t.ladder.id)).toContain('pull_up_ladder');
    const sum = weeklySetsByMuscle(d.inputs.stats, byId, weekWindow('last', TODAY));
    for (const r of report.regions) expect(r.sets, r.id).toBeCloseTo(sum[r.id] ?? 0, 5);
    const gymOnly = weeklySetsByMuscle(statsOfKind(d.inputs.stats, d.entries, 'gym'), byId, weekWindow('last', TODAY));
    expect(sum.lats).toBeGreaterThan(gymOnly.lats ?? 0);
    for (const p of report.prs) expect(isRecord(d.inputs.stats.find((s) => s.exerciseId === p.exerciseId && s.date === p.date)!, p.badge != null)).toBe(true);
  });
});

describe('the gym side', () => {
  it('reads the same with calisthenics history when calisthenics is off', async () => {
    const other = new GymDB('c6-gym-only');
    const r = createRepo(other);
    await r.init();
    await loadSampleData(other, r, NOW, 12);
    const gym = await r.progressInputs();
    const mine = statsOfKind(d.inputs.stats, d.entries, 'gym');
    expect(buildRecordCards(mine, byId, TODAY)).toEqual(buildRecordCards(gym.stats, byId, TODAY));
    const gymFeed = filterFeed(buildFeed(await r.feedHistory(), TODAY, { exercise: (id) => id, location: () => 'x' }), 'records').map((e) => e.text);
    const mixed = buildFeed(d.feed, TODAY, { exercise: (id) => id, location: () => 'x' }, { events: [], started: new Set(), entries: d.entries }).filter((e) => e.group === 'records' && !e.cali).map((e) => e.text);
    expect(mixed).toEqual(gymFeed);
    await other.delete();
  }, 60_000);
});

describe('progressData is live', () => {
  it('updates when a workout is finished and when a plan changes', async () => {
    const seen: number[] = [];
    const plans: number[] = [];
    const sub = liveQuery(async () => repo.cali.progressData(NOW)).subscribe((v) => { seen.push(v.ctx.history.sessions.length); plans.push(v.plans.length); });
    const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 30)); expect(f()).toBe(true); };
    await until(() => seen.length > 0);
    const before = seen[0];
    const id = await repo.cali.startCaliSession('push', ['push_up'], NOW);
    const [entry] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(entry.id, { weightKg: null, reps: 5 }, NOW);
    await repo.finishSession(id, NOW);
    await until(() => seen[seen.length - 1] === before + 1);
    await db.plans.clear();
    await until(() => plans[plans.length - 1] === 0);
    sub.unsubscribe();
  }, 30_000);
});

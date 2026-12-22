// Gym regression check (calisthenics brief 3.3). The expected values below were captured in C0 on the code at commit 17a6fc9,
// before any calisthenics change. They must never change: the gym side behaves exactly as it did.
// To see the current values (for example after a deliberate, agreed gym change): CAPTURE=1 npx vitest run tests/cali/gymRegression.test.ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// These build whole databases in fake IndexedDB: well inside 5 s alone, but over it when several suites run at once (C8).
vi.setConfig({ testTimeout: 20_000 });
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { MUSCLES } from '@/data/seed';
import { suggestNextDay } from '@/domain/session';
import { buildWeeklyReport } from '@/domain/weekly';
import { heatLevels, weekWindow, weeklySetsByMuscle } from '@/domain/heat';
import { sessionsPerWeek } from '@/domain/balance';
import { buildMonthlyRecap } from '@/domain/recap';
import { buildFeed } from '@/domain/feed';
import { draftFor } from '@/domain/prefill';
import { suggestSwaps } from '@/domain/swap';
import { computeTarget } from '@/domain/rules/target';
import { isoDateLocal } from '@/domain/time';
import type { Exercise, SessionDay, SetRow } from '@/types';
import { addCaliSessions } from '../fixtures/cali/gymRegressionCali';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`gym-regression-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const TODAY = '2026-11-25'; // a Wednesday
const at = (day: number, h = 18, min = 0) => new Date(2026, 10, day, h, min);

type SetSpec = { kg: number | null; reps?: number; s?: number };
async function workout(day: number, kind: SessionDay, exercises: [string, SetSpec[]][]) {
  const id = await repo.startSession(kind, exercises.map(([e]) => e), at(day));
  const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
  for (const [i, [, sets]] of exercises.entries()) {
    for (const [k, s] of sets.entries()) await repo.logSet(entries[i].id, { weightKg: s.kg, reps: s.reps ?? null, seconds: s.s }, at(day, 18, k + 1));
  }
  await repo.finishSession(id, at(day, 19));
  return id;
}
const x3 = (kg: number | null, reps: number): SetSpec[] => [{ kg, reps }, { kg, reps }, { kg, reps }];

/** Four weeks of Push / Pull / Legs with an Other day, body weights and a knee pain mark. Uses shared exercises (push-ups, pull-ups, plank). */
async function gymHistory() {
  await repo.saveBodyWeight(80, at(2, 8));
  await workout(2, 'push', [['barbell_bench_press', x3(60, 10)], ['incline_dumbbell_press', x3(20, 10)], ['push_up', x3(null, 15)]]);
  await workout(3, 'pull', [['lat_pulldown', x3(50, 10)], ['pull_up', x3(null, 6)], ['barbell_row', x3(50, 8)]]);
  await workout(5, 'legs', [['back_squat', x3(80, 8)], ['leg_press', x3(120, 10)], ['romanian_deadlift', x3(70, 8)]]);
  await repo.saveBodyWeight(80.4, at(9, 8));
  await workout(9, 'push', [['barbell_bench_press', x3(62.5, 10)], ['incline_dumbbell_press', x3(20, 11)], ['push_up', x3(null, 16)]]);
  await workout(11, 'pull', [['lat_pulldown', x3(52.5, 10)], ['pull_up', x3(null, 7)], ['barbell_row', x3(52.5, 8)]]);
  const legs = await workout(13, 'legs', [['back_squat', x3(82.5, 8)], ['leg_press', x3(125, 10)], ['romanian_deadlift', x3(70, 9)]]);
  const squat = (await db.entries.where('sessionId').equals(legs).toArray()).find((e) => e.exerciseId === 'back_squat')!;
  await repo.addPain({ kind: 'joint', locationId: 'knee', side: 'l', severity: 2, type: 'joint' }, { sessionId: legs, entryId: squat.id }, at(13, 18, 30));
  await workout(14, 'other', [['plank', [{ kg: null, s: 45 }, { kg: null, s: 50 }]], ['hanging_leg_raise', x3(null, 10)]]);
  await repo.saveBodyWeight(80.9, at(16, 8));
  await workout(16, 'push', [['barbell_bench_press', x3(62.5, 11)], ['incline_dumbbell_press', x3(22, 10)], ['push_up', x3(null, 18)]]);
  await workout(17, 'pull', [['lat_pulldown', x3(52.5, 11)], ['pull_up', x3(null, 8)], ['barbell_row', x3(55, 8)]]);
  await workout(19, 'legs', [['back_squat', x3(80, 8)], ['leg_press', x3(125, 11)], ['romanian_deadlift', x3(72.5, 8)]]);
  await repo.saveBodyWeight(81.2, at(23, 8));
  await workout(23, 'push', [['barbell_bench_press', x3(65, 9)], ['incline_dumbbell_press', x3(22, 11)], ['push_up', x3(null, 20)]]);
  await workout(24, 'pull', [['lat_pulldown', x3(55, 10)], ['pull_up', x3(null, 8)], ['barbell_row', x3(55, 9)]]);
  await repo.refreshAll(at(25, 9));
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const roundAll = (o: Partial<Record<string, number>>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v as number)]).sort(([a], [b]) => (a < b ? -1 : 1)));

/** What the gym side shows, worked out with the same domain functions the screens use. Ids are left out (they are random). */
async function gymOutputs() {
  const exercises = await db.exercises.toArray();
  const exById = new Map<string, Exercise>(exercises.map((e) => [e.id, e]));
  const visible = exercises.filter((e) => !e.hidden);
  const inputs = await repo.progressInputs();
  const gymSessions = inputs.sessions.filter((s) => s.day !== ('cali' as SessionDay));
  const finishedNewestFirst = (await db.sessions.where('status').equals('finished').toArray()).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  const suggestions = (await db.suggestions.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1));
  const regions = MUSCLES;

  const usual: Record<string, string[]> = {};
  const sameAsLast: Record<string, string[]> = {};
  for (const d of ['push', 'pull', 'legs', 'other'] as const) {
    usual[d] = await repo.usualFor(d);
    sameAsLast[d] = await repo.lastSessionExercises(d);
  }
  const lastDone: Record<string, string> = {};
  for (const s of finishedNewestFirst) if (s.day !== ('cali' as SessionDay) && !lastDone[s.day]) lastDone[s.day] = s.startedAt.slice(0, 10);

  const report = (weekStart: string) => {
    const r = buildWeeklyReport({ stats: inputs.stats, sessions: inputs.sessions, pain: inputs.pain, logs: inputs.logs, exById, regions, profile: null, suggestions, today: TODAY }, weekStart);
    const { push, pull, legs, other, deload } = r.sessions;
    return {
      sessions: { push, pull, legs, other, deload },
      sets: Object.fromEntries(r.regions.filter((x) => x.sets > 0).map((x) => [x.id, round(x.sets)])),
      levels: r.levels,
      fastest: r.fastest.map((f) => ({ ...f, pctPerWeek: round(f.pctPerWeek) })),
      stalled: r.stalled,
      prs: r.prs.map((p) => `${p.date} ${p.exerciseId} ${p.flags.join("+")}`).sort(), // ties are ordered by random ids
      weightAvg: r.weight.avg == null ? null : round(r.weight.avg),
      findings: r.findings.map((f) => f.id),
    };
  };

  const heat = (week: 'this' | 'last' | 'avg4', mode: 'volume' | 'felt' | 'pain') =>
    heatLevels(mode, { regions, exById, stats: inputs.stats, felt: inputs.felt, pain: inputs.pain, today: TODAY, week });

  const recap = buildMonthlyRecap({ stats: inputs.stats, sessions: inputs.sessions, exById }, '2026-11');
  const { push, pull, legs, other } = recap.byDay;

  const statRows = [...inputs.stats]
    .filter((s) => gymSessions.some((g) => g.id === inputs.entries.find((e) => e.id === s.entryId)?.sessionId))
    .map((s) => `${s.date} ${s.exerciseId} sets=${s.workingSets} top=${s.topLoadKg} e1rm=${s.bestE1rm == null ? null : round(s.bestE1rm)} vol=${round(s.volumeKg)} pr=${s.prFlags.join('+')}`)
    .sort();

  const feed = buildFeed(await repo.feedHistory(), TODAY, { exercise: (id) => exById.get(id)?.name ?? id, location: (m) => `${m.side ?? ''} ${m.locationId}` })
    .map((e) => `${e.date} ${e.kind} ${e.text}`)
    .sort(); // events on one day are ordered by random ids, so compare them sorted

  const gym = await repo.getGym();
  const prefill: Record<string, unknown> = {};
  for (const id of ['barbell_bench_press', 'push_up', 'back_squat']) {
    const ex = exById.get(id)!;
    const past = await repo.pastEntries(id);
    const t = computeTarget({ exercise: ex, entries: past, gym, today: TODAY });
    prefill[id] = { target: t.status === 'target' ? t.headline : t.status, draft: draftFor(ex, [], past[0]?.sets as SetRow[] | undefined, t.status === 'target' ? t.target : null) };
  }

  const doneBeforeIds = new Set(inputs.stats.map((s) => s.exerciseId));
  const swaps: Record<string, string[]> = {};
  for (const id of ['barbell_bench_press', 'lat_pulldown', 'back_squat', 'push_up', 'pull_up', 'plank']) {
    swaps[id] = suggestSwaps(exById.get(id)!, visible, { inSessionIds: new Set([id]), doneBeforeIds }).map((o) => o.exercise.id);
    swaps[`${id} (knee)`] = suggestSwaps(exById.get(id)!, visible, { inSessionIds: new Set([id]), doneBeforeIds, avoidJoints: ['knee'] }).map((o) => o.exercise.id);
  }

  return {
    usual,
    sameAsLast,
    lastDone,
    suggestedNext: suggestNextDay(finishedNewestFirst.map((s) => s.day)),
    reportThisWeek: report('2026-11-23'),
    reportLastWeek: report('2026-11-16'),
    weeklySetsThisWeek: roundAll(weeklySetsByMuscle(inputs.stats, exById, weekWindow('this', TODAY))),
    weeklySetsAvg4: roundAll(weeklySetsByMuscle(inputs.stats, exById, weekWindow('avg4', TODAY))),
    heatVolumeThis: heat('this', 'volume'),
    heatVolumeAvg4: heat('avg4', 'volume'),
    heatPain: heat('this', 'pain'),
    sessionsPerWeek: sessionsPerWeek(gymSessions, TODAY).map(({ weekStart, push: p, pull: q, legs: l, other: o }) => ({ weekStart, push: p, pull: q, legs: l, other: o })),
    recap: { totals: { ...recap.totals, volumeKg: round(recap.totals.volumeKg) }, byDay: { push, pull, legs, other }, newRecords: recap.newRecords, biggestGain: recap.biggestGain, topMuscle: recap.topMuscle },
    stats: statRows,
    feed,
    suggestions: suggestions.map((s) => `${s.id}: ${s.message}`),
    prefill,
    swaps,
  };
}

const capture = typeof process !== 'undefined' && process.env.CAPTURE === '1';

describe('gym regression (calisthenics brief 3.3)', () => {
  it('a gym-only history gives exactly the outputs captured before calisthenics', async () => {
    await gymHistory();
    const out = await gymOutputs();
    if (capture) console.log(JSON.stringify(out, null, 2));
    expect(out).toEqual(EXPECTED);
  });

  it('adding calisthenics sessions to the same database leaves every gym-only output unchanged', async () => {
    await gymHistory();
    await addCaliSessions(db, repo, TODAY);
    await repo.refreshAll(at(25, 9));
    const out = await gymOutputs();
    // Shared analytics (weekly sets, heat, report totals, recap) include calisthenics on purpose; the next test checks that part.
    const perMode = { usual: out.usual, sameAsLast: out.sameAsLast, lastDone: out.lastDone, suggestedNext: out.suggestedNext, stats: out.stats, prefill: out.prefill, swaps: out.swaps, sessionsPerWeek: out.sessionsPerWeek };
    const expected = { usual: EXPECTED.usual, sameAsLast: EXPECTED.sameAsLast, lastDone: EXPECTED.lastDone, suggestedNext: EXPECTED.suggestedNext, stats: EXPECTED.stats, prefill: EXPECTED.prefill, swaps: EXPECTED.swaps, sessionsPerWeek: EXPECTED.sessionsPerWeek };
    expect(perMode).toEqual(expected);
    expect(out.reportThisWeek.sessions).toEqual(EXPECTED.reportThisWeek.sessions);
    expect(out.reportLastWeek.sessions).toEqual(EXPECTED.reportLastWeek.sessions);
    expect(out.recap.byDay).toEqual(EXPECTED.recap.byDay);
    for (const line of EXPECTED.feed) expect(out.feed).toContain(line);
  });

  it('calisthenics sets add to the shared weekly sets on top of the gym ones, weighted (GTG 0, circuit 0.5)', async () => {
    await gymHistory();
    const added = await addCaliSessions(db, repo, TODAY);
    const out = await gymOutputs();
    const expected: Record<string, number> = { ...EXPECTED.weeklySetsThisWeek };
    for (const [m, v] of Object.entries(added.thisWeek)) expected[m] = round((expected[m] ?? 0) + v);
    expect(out.weeklySetsThisWeek).toEqual(roundAll(expected));
  });

  it('the database day of each finished gym workout is unchanged', async () => {
    await gymHistory();
    const days = (await db.sessions.toArray()).map((s) => `${s.startedAt.slice(0, 10)} ${s.day}`).sort();
    expect(days).toEqual(EXPECTED_DAYS);
    expect(isoDateLocal(at(25))).toBe(TODAY);
  });
});

const EXPECTED_DAYS: string[] = [
  "2026-11-02 push",
  "2026-11-03 pull",
  "2026-11-05 legs",
  "2026-11-09 push",
  "2026-11-11 pull",
  "2026-11-13 legs",
  "2026-11-14 other",
  "2026-11-16 push",
  "2026-11-17 pull",
  "2026-11-19 legs",
  "2026-11-23 push",
  "2026-11-24 pull"
];
// Captured before any calisthenics change (C0, 2026-12-12). Do not edit by hand.
const EXPECTED = {
  "usual": {
    "push": [
      "barbell_bench_press",
      "incline_dumbbell_press",
      "push_up"
    ],
    "pull": [
      "lat_pulldown",
      "pull_up",
      "barbell_row"
    ],
    "legs": [
      "back_squat",
      "leg_press",
      "romanian_deadlift"
    ],
    "other": []
  },
  "sameAsLast": {
    "push": [
      "barbell_bench_press",
      "incline_dumbbell_press",
      "push_up"
    ],
    "pull": [
      "lat_pulldown",
      "pull_up",
      "barbell_row"
    ],
    "legs": [
      "back_squat",
      "leg_press",
      "romanian_deadlift"
    ],
    "other": [
      "plank",
      "hanging_leg_raise"
    ]
  },
  "lastDone": {
    "pull": "2026-11-24",
    "push": "2026-11-23",
    "legs": "2026-11-19",
    "other": "2026-11-14"
  },
  "suggestedNext": "legs",
  "reportThisWeek": {
    "sessions": {
      "push": 1,
      "pull": 1,
      "legs": 0,
      "other": 0,
      "deload": 0
    },
    "sets": {
      "chest_upper": 4.5,
      "chest_lower": 6,
      "delt_front": 4.5,
      "delt_rear": 4.5,
      "biceps": 4.5,
      "triceps": 4.5,
      "forearms": 3,
      "upper_back": 6,
      "lats": 9,
      "lower_back": 1.5,
      "abs": 1.5
    },
    "levels": {
      "chest_upper": 1,
      "chest_lower": 1,
      "delt_front": 1,
      "delt_side": 0,
      "delt_rear": 1,
      "rotator_cuff": 0,
      "biceps": 1,
      "triceps": 1,
      "forearms": 1,
      "traps_upper": 0,
      "upper_back": 1,
      "lats": 1,
      "lower_back": 1,
      "abs": 1,
      "obliques": 0,
      "hip_flexors": 0,
      "glutes": 0,
      "abductors": 0,
      "adductors": 0,
      "quads": 0,
      "hamstrings": 0,
      "calves": 0,
      "tibialis": 0
    },
    "fastest": [
      {
        "exerciseId": "push_up",
        "pctPerWeek": 9.855
      },
      {
        "exerciseId": "barbell_row",
        "pctPerWeek": 4.136
      },
      {
        "exerciseId": "pull_up",
        "pctPerWeek": 2.419
      }
    ],
    "stalled": [],
    "prs": [
      "2026-11-23 barbell_bench_press weight+e1rm",
      "2026-11-23 incline_dumbbell_press reps+volume",
      "2026-11-23 push_up weight+volume",
      "2026-11-24 barbell_row reps+e1rm+volume",
      "2026-11-24 lat_pulldown weight+e1rm",
      "2026-11-24 pull_up weight+e1rm+volume"
    ],
    "weightAvg": 81.2,
    "findings": [
      "W1:abs",
      "W1:chest_upper",
      "W1:hamstrings",
      "W2:obliques",
      "W4:chest_lower",
      "W4:chest_upper",
      "W4:hamstrings"
    ]
  },
  "reportLastWeek": {
    "sessions": {
      "push": 1,
      "pull": 1,
      "legs": 1,
      "other": 0,
      "deload": 0
    },
    "sets": {
      "chest_upper": 4.5,
      "chest_lower": 6,
      "delt_front": 4.5,
      "delt_rear": 4.5,
      "biceps": 4.5,
      "triceps": 4.5,
      "forearms": 4.5,
      "upper_back": 6,
      "lats": 9,
      "lower_back": 4.5,
      "abs": 1.5,
      "glutes": 7.5,
      "adductors": 3,
      "quads": 6,
      "hamstrings": 4.5
    },
    "levels": {
      "chest_upper": 1,
      "chest_lower": 1,
      "delt_front": 1,
      "delt_side": 0,
      "delt_rear": 1,
      "rotator_cuff": 0,
      "biceps": 1,
      "triceps": 1,
      "forearms": 2,
      "traps_upper": 0,
      "upper_back": 1,
      "lats": 1,
      "lower_back": 2,
      "abs": 1,
      "obliques": 0,
      "hip_flexors": 0,
      "glutes": 1,
      "abductors": 0,
      "adductors": 1,
      "quads": 1,
      "hamstrings": 1,
      "calves": 0,
      "tibialis": 0
    },
    "fastest": [
      {
        "exerciseId": "push_up",
        "pctPerWeek": 9.184
      },
      {
        "exerciseId": "incline_dumbbell_press",
        "pctPerWeek": 5.97
      },
      {
        "exerciseId": "barbell_row",
        "pctPerWeek": 4.73
      }
    ],
    "stalled": [],
    "prs": [
      "2026-11-16 barbell_bench_press reps+volume",
      "2026-11-16 incline_dumbbell_press weight+e1rm",
      "2026-11-16 push_up weight+volume",
      "2026-11-17 barbell_row weight+e1rm+volume",
      "2026-11-17 lat_pulldown reps+volume",
      "2026-11-17 pull_up weight+e1rm+volume",
      "2026-11-19 leg_press reps+volume",
      "2026-11-19 romanian_deadlift weight+e1rm"
    ],
    "weightAvg": 80.9,
    "findings": [
      "W1:abs",
      "W1:chest_upper",
      "W1:hamstrings",
      "W2:obliques",
      "W4:chest_lower",
      "W4:chest_upper",
      "W4:hamstrings"
    ]
  },
  "weeklySetsThisWeek": {
    "abs": 1.5,
    "biceps": 4.5,
    "chest_lower": 6,
    "chest_upper": 4.5,
    "delt_front": 4.5,
    "delt_rear": 4.5,
    "forearms": 3,
    "lats": 9,
    "lower_back": 1.5,
    "triceps": 4.5,
    "upper_back": 6
  },
  "weeklySetsAvg4": {
    "abs": 2.75,
    "adductors": 2.25,
    "biceps": 4.5,
    "chest_lower": 6,
    "chest_upper": 4.5,
    "delt_front": 4.75,
    "delt_rear": 4.5,
    "forearms": 4.5,
    "glutes": 5.625,
    "hamstrings": 3.375,
    "hip_flexors": 0.75,
    "lats": 9,
    "lower_back": 3.75,
    "obliques": 0.625,
    "quads": 4.5,
    "triceps": 4.5,
    "upper_back": 6
  },
  "heatVolumeThis": {
    "chest_upper": 1,
    "chest_lower": 1,
    "delt_front": 1,
    "delt_side": 0,
    "delt_rear": 1,
    "rotator_cuff": 0,
    "biceps": 1,
    "triceps": 1,
    "forearms": 1,
    "traps_upper": 0,
    "upper_back": 1,
    "lats": 1,
    "lower_back": 1,
    "abs": 1,
    "obliques": 0,
    "hip_flexors": 0,
    "glutes": 0,
    "abductors": 0,
    "adductors": 0,
    "quads": 0,
    "hamstrings": 0,
    "calves": 0,
    "tibialis": 0
  },
  "heatVolumeAvg4": {
    "chest_upper": 1,
    "chest_lower": 1,
    "delt_front": 1,
    "delt_side": 0,
    "delt_rear": 1,
    "rotator_cuff": 0,
    "biceps": 1,
    "triceps": 1,
    "forearms": 2,
    "traps_upper": 0,
    "upper_back": 1,
    "lats": 1,
    "lower_back": 1,
    "abs": 1,
    "obliques": 1,
    "hip_flexors": 2,
    "glutes": 1,
    "abductors": 0,
    "adductors": 1,
    "quads": 1,
    "hamstrings": 1,
    "calves": 0,
    "tibialis": 0
  },
  "heatPain": {
    "chest_upper": 0,
    "chest_lower": 0,
    "delt_front": 0,
    "delt_side": 0,
    "delt_rear": 0,
    "rotator_cuff": 0,
    "biceps": 0,
    "triceps": 0,
    "forearms": 0,
    "traps_upper": 0,
    "upper_back": 0,
    "lats": 0,
    "lower_back": 0,
    "abs": 0,
    "obliques": 0,
    "hip_flexors": 0,
    "glutes": 0,
    "abductors": 0,
    "adductors": 0,
    "quads": 0,
    "hamstrings": 0,
    "calves": 0,
    "tibialis": 0
  },
  "sessionsPerWeek": [
    {
      "weekStart": "2026-10-05",
      "push": 0,
      "pull": 0,
      "legs": 0,
      "other": 0
    },
    {
      "weekStart": "2026-10-12",
      "push": 0,
      "pull": 0,
      "legs": 0,
      "other": 0
    },
    {
      "weekStart": "2026-10-19",
      "push": 0,
      "pull": 0,
      "legs": 0,
      "other": 0
    },
    {
      "weekStart": "2026-10-26",
      "push": 0,
      "pull": 0,
      "legs": 0,
      "other": 0
    },
    {
      "weekStart": "2026-11-02",
      "push": 1,
      "pull": 1,
      "legs": 1,
      "other": 0
    },
    {
      "weekStart": "2026-11-09",
      "push": 1,
      "pull": 1,
      "legs": 1,
      "other": 1
    },
    {
      "weekStart": "2026-11-16",
      "push": 1,
      "pull": 1,
      "legs": 1,
      "other": 0
    },
    {
      "weekStart": "2026-11-23",
      "push": 1,
      "pull": 1,
      "legs": 0,
      "other": 0
    }
  ],
  "recap": {
    "totals": {
      "workouts": 12,
      "sets": 104,
      "volumeKg": 64818.672
    },
    "byDay": {
      "push": 4,
      "pull": 4,
      "legs": 3,
      "other": 1
    },
    "newRecords": 23,
    "biggestGain": null,
    "topMuscle": {
      "muscleId": "lats",
      "sets": 36
    }
  },
  "stats": [
    "2026-11-02 barbell_bench_press sets=3 top=60 e1rm=80 vol=1800 pr=",
    "2026-11-02 incline_dumbbell_press sets=3 top=20 e1rm=26.667 vol=1200 pr=",
    "2026-11-02 push_up sets=3 top=51.2 e1rm=null vol=2304 pr=",
    "2026-11-03 barbell_row sets=3 top=50 e1rm=63.333 vol=1200 pr=",
    "2026-11-03 lat_pulldown sets=3 top=50 e1rm=66.667 vol=1500 pr=",
    "2026-11-03 pull_up sets=3 top=80 e1rm=96 vol=1440 pr=",
    "2026-11-05 back_squat sets=3 top=80 e1rm=101.333 vol=1920 pr=",
    "2026-11-05 leg_press sets=3 top=120 e1rm=160 vol=3600 pr=",
    "2026-11-05 romanian_deadlift sets=3 top=70 e1rm=88.667 vol=1680 pr=",
    "2026-11-09 barbell_bench_press sets=3 top=62.5 e1rm=83.333 vol=1875 pr=weight+e1rm+volume",
    "2026-11-09 incline_dumbbell_press sets=3 top=20 e1rm=null vol=1320 pr=reps+volume",
    "2026-11-09 push_up sets=3 top=51.456 e1rm=null vol=2469.888 pr=weight+volume",
    "2026-11-11 barbell_row sets=3 top=52.5 e1rm=66.5 vol=1260 pr=weight+e1rm+volume",
    "2026-11-11 lat_pulldown sets=3 top=52.5 e1rm=70 vol=1575 pr=weight+e1rm+volume",
    "2026-11-11 pull_up sets=3 top=80.4 e1rm=99.16 vol=1688.4 pr=weight+e1rm+volume",
    "2026-11-13 back_squat sets=3 top=82.5 e1rm=104.5 vol=1980 pr=weight+e1rm+volume",
    "2026-11-13 leg_press sets=3 top=125 e1rm=166.667 vol=3750 pr=weight+e1rm+volume",
    "2026-11-13 romanian_deadlift sets=3 top=70 e1rm=91 vol=1890 pr=reps+e1rm+volume",
    "2026-11-14 hanging_leg_raise sets=3 top=null e1rm=null vol=0 pr=",
    "2026-11-14 plank sets=2 top=null e1rm=null vol=0 pr=",
    "2026-11-16 barbell_bench_press sets=3 top=62.5 e1rm=null vol=2062.5 pr=reps+volume",
    "2026-11-16 incline_dumbbell_press sets=3 top=22 e1rm=29.333 vol=1320 pr=weight+e1rm",
    "2026-11-16 push_up sets=3 top=51.776 e1rm=null vol=2795.904 pr=weight+volume",
    "2026-11-17 barbell_row sets=3 top=55 e1rm=69.667 vol=1320 pr=weight+e1rm+volume",
    "2026-11-17 lat_pulldown sets=3 top=52.5 e1rm=null vol=1732.5 pr=reps+volume",
    "2026-11-17 pull_up sets=3 top=80.9 e1rm=102.473 vol=1941.6 pr=weight+e1rm+volume",
    "2026-11-19 back_squat sets=3 top=80 e1rm=101.333 vol=1920 pr=",
    "2026-11-19 leg_press sets=3 top=125 e1rm=null vol=4125 pr=reps+volume",
    "2026-11-19 romanian_deadlift sets=3 top=72.5 e1rm=91.833 vol=1740 pr=weight+e1rm",
    "2026-11-23 barbell_bench_press sets=3 top=65 e1rm=84.5 vol=1755 pr=weight+e1rm",
    "2026-11-23 incline_dumbbell_press sets=3 top=22 e1rm=null vol=1452 pr=reps+volume",
    "2026-11-23 push_up sets=3 top=51.968 e1rm=null vol=3118.08 pr=weight+volume",
    "2026-11-24 barbell_row sets=3 top=55 e1rm=71.5 vol=1485 pr=reps+e1rm+volume",
    "2026-11-24 lat_pulldown sets=3 top=55 e1rm=73.333 vol=1650 pr=weight+e1rm",
    "2026-11-24 pull_up sets=3 top=81.2 e1rm=102.853 vol=1948.8 pr=weight+e1rm+volume"
  ],
  "feed": [
    "2026-11-02 new Added Barbell Bench Press",
    "2026-11-02 new Added Incline Dumbbell Press",
    "2026-11-02 new Added Push-Up",
    "2026-11-03 new Added Barbell Bent-Over Row",
    "2026-11-03 new Added Lat Pulldown (Wide Grip)",
    "2026-11-03 new Added Pull-Up",
    "2026-11-05 new Added Barbell Back Squat",
    "2026-11-05 new Added Leg Press (45°)",
    "2026-11-05 new Added Romanian Deadlift (Barbell)",
    "2026-11-09 pr Reps PR on Incline Dumbbell Press: 11",
    "2026-11-09 pr Weight PR on Push-Up: 51.46 kg",
    "2026-11-09 pr e1RM PR on Barbell Bench Press: 83.3 kg",
    "2026-11-09 up Barbell Bench Press +2.5 kg (60 → 62.5)",
    "2026-11-09 up Push-Up +0.3 kg (51.2 → 51.46)",
    "2026-11-11 pr e1RM PR on Barbell Bent-Over Row: 66.5 kg",
    "2026-11-11 pr e1RM PR on Lat Pulldown (Wide Grip): 70 kg",
    "2026-11-11 pr e1RM PR on Pull-Up: 99.2 kg",
    "2026-11-11 up Barbell Bent-Over Row +2.5 kg (50 → 52.5)",
    "2026-11-11 up Lat Pulldown (Wide Grip) +2.5 kg (50 → 52.5)",
    "2026-11-11 up Pull-Up +0.4 kg (80 → 80.4)",
    "2026-11-13 pain_first First pain mark: l knee",
    "2026-11-13 pr e1RM PR on Barbell Back Squat: 104.5 kg",
    "2026-11-13 pr e1RM PR on Leg Press (45°): 166.7 kg",
    "2026-11-13 pr e1RM PR on Romanian Deadlift (Barbell): 91 kg",
    "2026-11-13 up Barbell Back Squat +2.5 kg (80 → 82.5)",
    "2026-11-13 up Leg Press (45°) +5 kg (120 → 125)",
    "2026-11-14 new Added Hanging Leg Raise",
    "2026-11-14 new Added Plank",
    "2026-11-16 pr Reps PR on Barbell Bench Press: 11",
    "2026-11-16 pr Weight PR on Push-Up: 51.78 kg",
    "2026-11-16 pr e1RM PR on Incline Dumbbell Press: 29.3 kg",
    "2026-11-16 up Incline Dumbbell Press +2 kg (20 → 22)",
    "2026-11-16 up Push-Up +0.3 kg (51.46 → 51.78)",
    "2026-11-17 pr Reps PR on Lat Pulldown (Wide Grip): 11",
    "2026-11-17 pr e1RM PR on Barbell Bent-Over Row: 69.7 kg",
    "2026-11-17 pr e1RM PR on Pull-Up: 102.5 kg",
    "2026-11-17 up Barbell Bent-Over Row +2.5 kg (52.5 → 55)",
    "2026-11-17 up Pull-Up +0.5 kg (80.4 → 80.9)",
    "2026-11-19 pr Reps PR on Leg Press (45°): 11",
    "2026-11-19 pr e1RM PR on Romanian Deadlift (Barbell): 91.8 kg",
    "2026-11-19 up Romanian Deadlift (Barbell) +2.5 kg (70 → 72.5)",
    "2026-11-23 pr Reps PR on Incline Dumbbell Press: 11",
    "2026-11-23 pr Weight PR on Push-Up: 51.97 kg",
    "2026-11-23 pr e1RM PR on Barbell Bench Press: 84.5 kg",
    "2026-11-23 up Barbell Bench Press +2.5 kg (62.5 → 65)",
    "2026-11-23 up Push-Up +0.2 kg (51.78 → 51.97)",
    "2026-11-24 pr e1RM PR on Barbell Bent-Over Row: 71.5 kg",
    "2026-11-24 pr e1RM PR on Lat Pulldown (Wide Grip): 73.3 kg",
    "2026-11-24 pr e1RM PR on Pull-Up: 102.9 kg",
    "2026-11-24 up Lat Pulldown (Wide Grip) +2.5 kg (52.5 → 55)",
    "2026-11-24 up Pull-Up +0.3 kg (80.9 → 81.2)"
  ],
  "suggestions": [
    "I1:barbell_bench_press: New e1RM PR on Barbell Bench Press: 84.5 kg.",
    "I1:barbell_row: New e1RM PR on Barbell Bent-Over Row: 71.5 kg.",
    "I1:incline_dumbbell_press: New rep record on Incline Dumbbell Press.",
    "I1:lat_pulldown: New e1RM PR on Lat Pulldown (Wide Grip): 73.3 kg.",
    "I1:leg_press: New rep record on Leg Press (45°).",
    "I1:pull_up: New e1RM PR on Pull-Up: 102.9 kg.",
    "I1:push_up: New heaviest set on Push-Up: 51.97 kg.",
    "I1:romanian_deadlift: New e1RM PR on Romanian Deadlift (Barbell): 91.8 kg.",
    "P1:back_squat: Every set reached 8. Add one step: 80 kg → 85 kg, back to 5 reps.",
    "P1:push_up: Every set reached 20. Add one step: 0 kg → 2.5 kg, back to 8 reps.",
    "P2:barbell_bench_press: Same 65 kg. Aim for 10, 10, 10 (last: 9, 9, 9).",
    "P2:barbell_row: Same 55 kg. Aim for 10, 10, 10 (last: 9, 9, 9).",
    "P2:incline_dumbbell_press: Same 22 kg. Aim for 12, 12, 12 (last: 11, 11, 11).",
    "P2:lat_pulldown: Same 55 kg. Aim for 11, 11, 11 (last: 10, 10, 10).",
    "P2:leg_press: Same 125 kg. Aim for 12, 12, 12 (last: 11, 11, 11).",
    "P2:pull_up: Aim for 9, 9, 9 (last: 8, 8, 8).",
    "P2:romanian_deadlift: Same 72.5 kg. Aim for 9, 9, 9 (last: 8, 8, 8).",
    "W1:abs: Abs: 1.5 sets last week (target 6–12). Add 4 sets of Hanging Leg Raise on Core day.",
    "W1:chest_upper: Upper chest: 4.5 sets last week (target 10–20). Add 4 sets of Incline Dumbbell Press on Push day.",
    "W1:hamstrings: Hamstrings: 4.5 sets last week (target 10–20). Add 4 sets of Romanian Deadlift (Barbell) on Legs day.",
    "W2:obliques: Obliques not trained in 11 days.",
    "W4:chest_lower: Mid & lower chest below target 3 weeks running with one day a week. Consider running Push Pull Legs twice a week.",
    "W4:chest_upper: Upper chest below target 3 weeks running with one day a week. Consider running Push Pull Legs twice a week.",
    "W4:hamstrings: Hamstrings below target 3 weeks running with one day a week. Consider running Push Pull Legs twice a week."
  ],
  "prefill": {
    "barbell_bench_press": {
      "target": "65 kg × 6–10 · 3 sets",
      "draft": {
        "weightKg": 65,
        "reps": 10
      }
    },
    "push_up": {
      "target": "2.5 kg × 8–20 · 3 sets",
      "draft": {
        "weightKg": 2.5,
        "reps": 8
      }
    },
    "back_squat": {
      "target": "85 kg × 5–8 · 3 sets",
      "draft": {
        "weightKg": 85,
        "reps": 5
      }
    }
  },
  "swaps": {
    "barbell_bench_press": [
      "machine_chest_press",
      "plate_loaded_chest_press",
      "smith_bench_press"
    ],
    "barbell_bench_press (knee)": [
      "machine_chest_press",
      "plate_loaded_chest_press",
      "smith_bench_press"
    ],
    "lat_pulldown": [
      "machine_high_row",
      "barbell_row",
      "pull_up"
    ],
    "lat_pulldown (knee)": [
      "machine_high_row",
      "barbell_row",
      "pull_up"
    ],
    "back_squat": [
      "belt_squat",
      "pistol_squat",
      "smith_squat"
    ],
    "back_squat (knee)": [
      "trap_bar_deadlift",
      "back_extension",
      "cable_pull_through"
    ],
    "push_up": [
      "barbell_bench_press",
      "incline_push_up",
      "assisted_dip"
    ],
    "push_up (knee)": [
      "barbell_bench_press",
      "incline_push_up",
      "assisted_dip"
    ],
    "pull_up": [
      "assisted_pull_up",
      "barbell_row",
      "lat_pulldown"
    ],
    "pull_up (knee)": [
      "assisted_pull_up",
      "barbell_row",
      "lat_pulldown"
    ],
    "plank": [
      "ab_wheel_rollout",
      "ab_crunch_machine",
      "cable_crunch"
    ],
    "plank (knee)": [
      "ab_wheel_rollout",
      "ab_crunch_machine",
      "cable_crunch"
    ]
  }
};

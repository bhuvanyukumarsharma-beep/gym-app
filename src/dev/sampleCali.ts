// SAMPLE_DATA_DEV_ONLY — see sampleHistory.ts.
import { addDays, weekStartMonday } from '@/domain/chart';
import { generatePlan, planSessions } from '@/domain/cali/plan';
import { GOAL_BY_ID, TEMPLATE_BY_ID } from '@/data/caliSeed';
import type { CaliFocus, Entry, IsoDate, KitState, PainMark, Plan, Session, SetRow } from '@/types';

export interface CaliSample {
  sessions: Session[];
  entries: Entry[];
  sets: SetRow[];
  pain: PainMark[];
  plans: Plan[];
  kit: KitState;
}

const KIT: KitState = { items: ['floor', 'wall', 'raised_surface', 'pullup_bar', 'low_bar', 'dip_bars', 'bands', 'added_weight'], bands: [{ id: 'red', label: 'Red' }], addedWeightsKg: [2.5, 5, 10] };

/** A stretch of the history on one step: from this share of the weeks on, best sets climbing from → to; `kg` adds weight. */
interface Phase { at: number; exerciseId: string; from: number; to: number; kg?: [number, number] }
/**
 * Six ladders with a story each: push-ups and pull-ups move up two steps (pull-ups then take added weight), rows stall, squats go
 * back a step, the plank climbs and the handstand work starts late.
 */
const STORY: Record<string, Phase[]> = {
  push_up_ladder: [{ at: 0, exerciseId: 'incline_push_up', from: 11, to: 16 }, { at: 0.3, exerciseId: 'push_up', from: 9, to: 16 }, { at: 0.7, exerciseId: 'diamond_push_up', from: 6, to: 11 }],
  pull_up_ladder: [{ at: 0, exerciseId: 'negative_pull_up', from: 4, to: 7 }, { at: 0.25, exerciseId: 'pull_up', from: 4, to: 11 }, { at: 0.75, exerciseId: 'pull_up', from: 5, to: 7, kg: [2.5, 10] }],
  row_ladder: [{ at: 0, exerciseId: 'inverted_row', from: 10, to: 10 }],
  pistol_ladder: [{ at: 0, exerciseId: 'bw_bulgarian_split_squat', from: 8, to: 10 }, { at: 0.3, exerciseId: 'bw_split_squat', from: 10, to: 14 }],
  core_anti_extension_ladder: [{ at: 0, exerciseId: 'plank', from: 30, to: 58 }],
  handstand_ladder: [{ at: 0.4, exerciseId: 'box_pike_hold', from: 20, to: 40 }],
};
const HOLDS = new Set(['plank', 'box_pike_hold', 'dead_hang', 'hollow_hold']);
const SIDED = new Set(['bw_bulgarian_split_squat', 'bw_split_squat']);

/**
 * Calisthenics beside the gym weeks: three full-body days on a plan (Wednesday, Friday, Sunday) in four-week blocks with a deload
 * and a level test in the fourth, an AMRAP every third week, greasing the groove in the last month, sets where the form broke and
 * wrist pain. `weeks` should leave a remainder of 2 when divided by 4, so this week is week 2 of a block. Deterministic.
 */
export function generateCaliSample(today: IsoDate, weeks = 14): CaliSample {
  const first = addDays(weekStartMonday(today), -7 * (weeks - 1));
  const out: CaliSample = { sessions: [], entries: [], sets: [], pain: [], plans: [], kit: KIT };
  let n = 0;
  const id = (kind: string) => `sample-cali-${kind}-${++n}`;
  const planId = 'sample-cali-plan';
  const plan = generatePlan({
    id: planId, goal: GOAL_BY_ID.get('general_strength')!, days: 3, minutes: 45, preferredDays: [3, 5, 7], level: 'beginner', kit: KIT, mode: 'both',
    templates: TEMPLATE_BY_ID, today: first, now: `${first}T08:00:00+05:30`, templateId: 'fb3_same',
  });
  const key = planSessions(plan, TEMPLATE_BY_ID, GOAL_BY_ID)[0].key;
  const block = Math.floor((weeks - 1) / 4);
  out.plans.push({ ...plan, blockNumber: block + 1, blockStartedOn: addDays(first, block * 28) });

  const session = (date: IsoDate, hour: string, focus: CaliFocus, extra: Partial<Session> = {}): string => {
    const sid = id('s');
    out.sessions.push({ id: sid, day: 'cali', caliFocus: focus, startedAt: `${date}T${hour}:00:00+05:30`, endedAt: `${date}T${hour}:45:00+05:30`, status: 'finished', isDeload: false, ...extra });
    return sid;
  };
  const entry = (sid: string, date: IsoDate, hour: string, order: number, exerciseId: string, values: number[], o: { ladderId?: string; kg?: number; brokeLast?: boolean; testId?: string; gtg?: boolean } = {}) => {
    const eid = id('e');
    out.entries.push({ id: eid, sessionId: sid, exerciseId, order, date, ...(o.ladderId ? { ladderId: o.ladderId } : {}), ...(o.testId ? { testId: o.testId } : {}) });
    const sides = SIDED.has(exerciseId) && !o.testId ? (['l', 'r'] as const) : ([undefined] as const);
    values.forEach((v, i) => sides.forEach((side) => {
      out.sets.push({
        id: id('x'), entryId: eid, order: i * sides.length + (side === 'r' ? 1 : 0), type: 'working', typeSource: 'manual', weightKg: o.kg ?? null,
        reps: HOLDS.has(exerciseId) ? null : v, ...(HOLDS.has(exerciseId) ? { seconds: v } : {}), ...(side ? { side } : {}),
        ...(o.brokeLast && i === values.length - 1 ? { formBroke: true } : {}), ...(o.gtg ? { gtg: true } : {}),
        completedAt: `${date}T${hour}:${String(5 + order * 6 + i).padStart(2, '0')}:00+05:30`,
      });
    }));
  };

  let workout = 0;
  for (let w = 0; w < weeks; w++) {
    const blockWeek = (w % 4) + 1;
    const deload = blockWeek === 4;
    for (const day of [2, 4, 6]) {
      const date = addDays(first, w * 7 + day);
      if (date > today) continue;
      workout++;
      const share = (w + day / 7) / weeks;
      if (deload && day === 6) {
        const b = Math.floor(w / 4);
        const sid = session(date, '08', 'test');
        const grow = (from: number, step: number, max: number) => Math.min(max, from + b * step);
        entry(sid, date, '08', 0, 'dead_hang', [grow(35, 8, 90)], { testId: 't_dead_hang' });
        entry(sid, date, '08', 1, 'pull_up', [grow(3, 3, 12)], { testId: 't_pull_up' });
        entry(sid, date, '08', 2, 'push_up', [grow(14, 6, 34)], { testId: 't_push_up' });
        entry(sid, date, '08', 3, 'triceps_dip', [grow(5, 3, 14)], { testId: 't_dip' });
        entry(sid, date, '08', 4, 'hollow_hold', [grow(20, 6, 60)], { testId: 't_hollow' });
        continue;
      }
      if (w % 3 === 2 && day === 6) {
        const sid = session(date, '08', 'conditioning', { format: 'amrap', formatPlan: { minutes: 10 }, amrapRounds: 5, amrapExtraReps: 4 });
        ['push_up', 'air_squat', 'inverted_row'].forEach((x, i) => entry(sid, date, '08', i, x, [8, 8, 8, 8, 8]));
        continue;
      }
      const sid = session(date, '08', 'full', { isDeload: deload, planId, planSessionKey: key, blockNumber: Math.floor(w / 4) + 1, blockWeek });
      Object.entries(STORY).forEach(([ladderId, phases], order) => {
        const k = phases.findLastIndex((p) => p.at <= share);
        if (k < 0) return;
        const p = phases[k];
        const end = phases[k + 1]?.at ?? 1;
        const t = Math.min(1, (share - p.at) / Math.max(0.01, (end - p.at) * 0.9));
        const unit = HOLDS.has(p.exerciseId) ? 2 : 1;
        const top = Math.round(p.from + (p.to - p.from) * t) - (deload ? 2 * unit : 0);
        const kg = p.kg ? Math.round((p.kg[0] + (p.kg[1] - p.kg[0]) * t) / 2.5) * 2.5 : undefined;
        const values = (deload ? [top, top] : [top, top, t > 0.75 ? top : top - unit]).map((v) => Math.max(1, v));
        entry(sid, date, '08', order, p.exerciseId, values, { ladderId, kg, brokeLast: !deload && (workout + order) % 7 === 0 });
      });
      if (w >= weeks - 3 && day === 4) {
        const at = out.entries.find((e) => e.sessionId === sid)!;
        out.pain.push({ id: id('p'), sessionId: sid, entryId: at.id, kind: 'joint', locationId: 'wrist', side: 'r', severity: 1, type: 'joint', createdAt: `${date}T08:20:00+05:30` });
      }
    }
    if (w < weeks - 4) continue;
    for (const day of [0, 3]) {
      const date = addDays(first, w * 7 + day);
      if (date > today) continue;
      entry(session(date, '10', 'gtg'), date, '10', 0, 'pull_up', [4, 4, 5, 4], { gtg: true });
    }
  }
  return out;
}

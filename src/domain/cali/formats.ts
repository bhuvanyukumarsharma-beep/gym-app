// Timed workouts (docs/calisthenics/LOGIC.md 10.10, SPEC 7.5, 9): how big one is, what each exercise asks for, and the words for it.
import { addDays } from '../chart';
import {
  CALI_AMRAP_REPS, CALI_CURRENT_STEP_WINDOW_DAYS, CALI_DELOAD_SET_FACTOR, CALI_EMOM_MAX_WORK_S, CALI_EMOM_SHARE, CALI_FORMAT_MINUTES, CALI_FORMAT_MIN_MINUTES, CALI_FORMAT_ROUNDS,
  CALI_ROUND_REST_S, CALI_SECONDS_PER_REP, CALI_TABATA_INTERVALS, CALI_TABATA_REST_S, CALI_TABATA_WORK_S, CALI_TRIM_MIN_SETS, CALI_WARMUP_MIN,
} from './constants';
import type { CaliHistory } from './history';
import { againstClock } from './ladders';
import { prescribeSlot, type Break, type PlanEnv, type RxOpts, type SlotSpec } from './plan';
import { setsToday, type Prescription } from './prescribe';
import { isTimed, scheduleSeconds, type IntervalSlot, type TimedFormat } from './schedule';
import { exercisePhrase } from './format';
import type { Entry, Exercise, FormatPlan, IsoDate, SessionFormat, TemplateSession, TrainingLevel } from '@/types';

// ---------- how big it is ----------

/** What a free timed workout starts from. */
export function defaultFormatPlan(format: SessionFormat): FormatPlan {
  if (format === 'circuit') return { rounds: CALI_FORMAT_ROUNDS, restBetweenRoundsS: CALI_ROUND_REST_S };
  return format === 'emom' || format === 'amrap' ? { minutes: CALI_FORMAT_MINUTES } : {};
}
/** A workout's own size, or the default for one saved before sizes were kept. */
export const formatPlanOf = (s: { format?: SessionFormat; formatPlan?: FormatPlan }): FormatPlan => ({ ...defaultFormatPlan(s.format ?? 'straight'), ...s.formatPlan });

/** A plan session's size in a normal week. */
export function templateFormatPlan(f: NonNullable<TemplateSession['format']>, level: TrainingLevel): FormatPlan {
  return {
    ...defaultFormatPlan(f.type),
    ...(f.rounds ? { rounds: f.rounds[level] } : {}),
    ...(f.minutes ? { minutes: f.minutes[level] } : {}),
    ...(f.restBetweenRoundsS != null ? { restBetweenRoundsS: f.restBetweenRoundsS } : {}),
  };
}

/** Fewer rounds or minutes until it fits your session length with the warm-up: at least 2 rounds, or a few minutes. */
export function fitFormatPlan(format: TimedFormat, plan: FormatPlan, slots: readonly IntervalSlot[], minutes: number): FormatPlan {
  const limit = (minutes - CALI_WARMUP_MIN) * 60;
  let p = plan;
  while (scheduleSeconds(format, { ...p, slots }) > limit) {
    if (p.rounds && p.rounds > CALI_TRIM_MIN_SETS) p = { ...p, rounds: p.rounds - 1 };
    else if (p.minutes && p.minutes > CALI_FORMAT_MIN_MINUTES) p = { ...p, minutes: p.minutes - 1 };
    else break;
  }
  return p;
}
/** The size today: fewer rounds or minutes in a deload week, one round fewer on your first session back. */
export function formatPlanToday(plan: FormatPlan, o: { deload: boolean; back: Break }): FormatPlan {
  return {
    ...plan,
    ...(plan.rounds ? { rounds: setsToday({ deload: o.deload, comingBack: o.back != null }, plan.rounds) } : {}),
    ...(plan.minutes && o.deload ? { minutes: Math.round(plan.minutes * CALI_DELOAD_SET_FACTOR) } : {}),
  };
}

/** How many sets an exercise gets: one a round, its share of an EMOM's minutes, 8 Tabata intervals, one line for an AMRAP. */
export function timedSets(format: TimedFormat, plan: FormatPlan, index: number, count: number): number {
  if (format === 'circuit') return plan.rounds ?? CALI_FORMAT_ROUNDS;
  if (format === 'tabata') return CALI_TABATA_INTERVALS;
  if (format === 'amrap') return 1;
  return Math.max(0, Math.ceil(((plan.minutes ?? CALI_FORMAT_MINUTES) - index) / count));
}

// ---------- what each exercise asks for ----------

/**
 * Your best clean set of an exercise in the last 4 weeks, else ever: level tests count, sets against the clock, GTG, warm-ups and
 * band help don't. Reps, or seconds for a hold. Null with nothing logged.
 */
export function bestClean(ex: Pick<Exercise, 'id' | 'measure' | 'loadType'>, history: Pick<CaliHistory, 'sessions' | 'entriesByExercise'>, today: IsoDate): number | null {
  const byId = new Map(history.sessions.map((s) => [s.id, s]));
  const since = addDays(today, -CALI_CURRENT_STEP_WINDOW_DAYS);
  const rows = (history.entriesByExercise.get(ex.id) ?? []).flatMap((e) => {
    const session = byId.get(e.sessionId);
    if (e.date > today || againstClock(session) || session?.caliFocus === 'gtg') return [];
    return e.sets
      .filter((s) => (s.type === 'working' || s.type === 'failure') && !s.formBroke && !s.gtg && (!s.band || ex.loadType === 'band'))
      .map((s) => ({ date: e.date, value: (ex.measure === 'time_s' ? s.seconds : s.reps) ?? 0 }));
  });
  const recent = rows.filter((r) => r.date >= since);
  const best = Math.max(0, ...(recent.length > 0 ? recent : rows).map((r) => r.value));
  return best > 0 ? best : null;
}

/** About half your best set, or a small start with none yet; never longer than `capS`. */
function halfSet(p: Prescription, best: number | null, capS: number): number {
  const perRep = (p.unit === 'reps' ? CALI_SECONDS_PER_REP : 1) * (p.perSide ? 2 : 1);
  const want = best != null ? Math.round(best * CALI_EMOM_SHARE) : Math.min(p.range.min, Math.ceil(p.range.max * CALI_EMOM_SHARE));
  return Math.max(1, Math.min(want, Math.floor(capS / perRep)));
}
/** The plan's notes (decision C5): 5 pulls, or 3 when the step is hard; 10 pushes or core reps; 15 for legs. Never over your best set. */
function amrapReps(ex: Pick<Exercise, 'day' | 'cali'>, p: Prescription, best: number | null): number {
  if (p.unit === 's') return halfSet(p, best, CALI_EMOM_MAX_WORK_S);
  const { pull, pullHard } = CALI_AMRAP_REPS;
  const hard = (best != null ? best * CALI_EMOM_SHARE : p.range.min) < pull;
  const want = ex.day === 'pull' || ex.cali?.skill ? (hard ? pullHard : pull) : CALI_AMRAP_REPS[ex.day];
  return best != null ? Math.min(want, best) : want;
}

export interface TimedSpec {
  format: TimedFormat;
  plan: FormatPlan;
  /** Its place among the workout's exercises, and how many there are. */
  index: number;
  count: number;
}

/**
 * The target of an exercise in a timed workout (decision C5). A circuit uses your normal targets, one set a round, on one step: no
 * "finish with" part. EMOM, AMRAP and Tabata ask for a number you can repeat. Recent pain keeps its caution in all of them.
 */
export function prescribeTimed(env: PlanEnv, spec: SlotSpec, o: RxOpts, t: TimedSpec): Prescription | null {
  const sets = timedSets(t.format, t.plan, t.index, t.count);
  const base = prescribeSlot(env, { ...spec, sets: Math.max(1, sets), hold: true }, o);
  if (!base) return null;
  const all = (v: number) => Array.from({ length: sets }, () => v);
  if (t.format === 'circuit') return { ...base, sets, targets: Array.from({ length: sets }, (_, i) => base.targets[Math.min(i, base.targets.length - 1)]) };
  const best = bestClean(spec.exercise, env.ctx.history, env.ctx.today);
  const amount = t.format === 'amrap' ? amrapReps(spec.exercise, base, best) : halfSet(base, best, t.format === 'tabata' ? CALI_TABATA_WORK_S : CALI_EMOM_MAX_WORK_S);
  if (base.ruleId === 'C5') return { ...base, sets, targets: all(Math.min(amount, ...base.targets)) };
  const { addedKg: _kg, mixed: _mixed, ...rest } = base;
  return { ...rest, sets, targets: all(amount), ruleId: 'FORMAT', why: [timedWhy(t.format, best, base.unit)] };
}

function timedWhy(format: TimedFormat, best: number | null, unit: 'reps' | 's'): string {
  if (format === 'amrap') return 'A number you can repeat every round without stopping.';
  if (best == null) return 'No sets of this yet, so it starts small. Stop each set well before your form breaks.';
  const half = `About half your best recent set (${best}${unit === 's' ? ' s' : ''})`;
  return format === 'tabata' ? `${half}, to keep a steady pace for all ${CALI_TABATA_INTERVALS} intervals.` : `${half}, so every minute has rest left in it.`;
}

// ---------- words ----------

export const FORMATS: readonly { id: 'straight' | TimedFormat; label: string; about: string }[] = [
  { id: 'straight', label: 'Straight sets', about: 'All sets of one exercise, then the next.' },
  { id: 'circuit', label: 'Circuit', about: 'One set of each exercise in turn, then rest and go round again.' },
  { id: 'emom', label: 'EMOM', about: 'Every minute on the minute: one set at the start of each minute, then rest until the next.' },
  { id: 'amrap', label: 'AMRAP', about: 'As many rounds as possible: go through your exercises again and again until time is up.' },
  { id: 'tabata', label: 'Tabata', about: `${CALI_TABATA_WORK_S} s of work, ${CALI_TABATA_REST_S} s of rest, ${CALI_TABATA_INTERVALS} times for each exercise.` },
];
/** The format chosen for a free workout, with its size. */
export interface FormatChoice {
  format: (typeof FORMATS)[number]['id'];
  plan: FormatPlan;
}
/** "Push-ups × 10", "Plank × 30 s each side" */
export const setLabel = (ex: Pick<Exercise, 'name' | 'measure' | 'unilateral'>, amount: number, unit: 'reps' | 's'): string =>
  `${phraseOf(ex)} × ${amount}${unit === 's' ? ' s' : ''}${ex.unilateral ? ' each side' : ''}`;
const phraseOf = (ex: Pick<Exercise, 'name' | 'measure'>) => {
  const s = exercisePhrase(ex);
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/** One timer slot per exercise of a workout, keyed by its entry. Tabata names only the exercise: every interval is 20 s. */
export function timerSlots(entries: readonly Pick<Entry, 'id' | 'exerciseId' | 'prescription'>[], exercises: ReadonlyMap<string, Exercise>, format?: SessionFormat): IntervalSlot[] {
  return entries.flatMap((e) => {
    const ex = exercises.get(e.exerciseId);
    if (!ex) return [];
    const p = e.prescription;
    return [{ key: e.id, label: p && format !== 'tabata' ? setLabel(ex, p.targets[0] ?? 1, p.unit) : phraseOf(ex), ...(p ? { restS: p.restS } : {}) }];
  });
}
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "EMOM · 10 minutes"; null for ordinary sets and pairs. */
export function formatLine(format: SessionFormat | undefined, p: FormatPlan): string | null {
  if (!isTimed(format)) return null;
  if (format === 'circuit') return `Circuit · ${plural(p.rounds ?? 0, 'round')}, ${p.restBetweenRoundsS ?? 0} s between rounds`;
  if (format === 'tabata') return `Tabata · ${CALI_TABATA_INTERVALS} × ${CALI_TABATA_WORK_S} s per exercise`;
  return `${format === 'emom' ? 'EMOM' : 'AMRAP'} · ${plural(p.minutes ?? 0, 'minute')}`;
}

/** "4 rounds and 6 reps" */
export const amrapResultText = (rounds: number, extraReps: number): string =>
  [rounds > 0 ? plural(rounds, 'round') : '', extraReps > 0 ? plural(extraReps, 'rep') : ''].filter(Boolean).join(' and ') || 'No rounds';

/** One exercise's target in the words of the format: "8 reps each round", "7 reps, 5 times". */
export function formatTargetText(format: TimedFormat, p: Pick<Prescription, 'unit' | 'sets' | 'targets'> & { perSide?: boolean }): string {
  if (format === 'tabata') return `${CALI_TABATA_INTERVALS} × ${CALI_TABATA_WORK_S} s work, ${CALI_TABATA_REST_S} s rest`;
  const unit = p.unit === 's' ? ' s' : p.targets[0] === 1 ? ' rep' : ' reps';
  const side = p.perSide ? ' each side' : '';
  const first = `${p.targets[0] ?? 0}${unit}${side}`;
  if (format === 'emom') return `${first}, ${p.sets === 1 ? 'once' : `${p.sets} times`}`;
  if (format === 'circuit' && new Set(p.targets).size > 1) return `${p.targets.join(', ')}${p.unit === 's' ? ' s' : ' reps'}${side} by round`;
  return side ? `${first}, each round` : `${first} each round`;
}

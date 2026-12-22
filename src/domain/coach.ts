// The AI coach (M11): builds the compact, text-only summary that is sent, and the rules for caching one review a day.
// Pure: no I/O, no clock. The caller passes `today`. Nothing here ever reads notes, photos, names of people or times of day.
import { trend, trendPoints } from './calc';
import { addDays } from './chart';
import { bodyweightOn } from './body';
import { volumeLevel, weeklySetsByMuscle, weekWindow, type PersonalWeights } from './heat';
import { isCaliRule, isSnoozed } from './rules/engine';
import {
  COACH_HISTORY_DAYS, COACH_LIFT_SESSIONS, COACH_LIFT_WINDOW_DAYS, COACH_MAX_LIFTS, COACH_MAX_PAIN, COACH_MAX_RULES, COACH_MAX_SETS,
  COACH_MIN_SESSIONS_28D, COACH_RECENT_DAYS, COACH_REFRESHES_PER_DAY,
} from './constants';
import { buildCaliCoachBlock, coachExerciseName, type CaliCoachInput } from './cali/coachBlock';
import { COACH_SCHEMA_VERSION, PAYLOAD_CAPS, type CoachDay, type CoachExercise, type CoachLift, type CoachPayload, type CoachReply, type CoachSet, type CoachWeekday } from './coachSchema';
import type { Goal } from './profile';
import type { BodyLog, EntryStat, Exercise, FeltMark, IsoDate, MuscleRegion, PainMark, SessionDay, SetRow, Suggestion, TrainingMode } from '@/types';

/** What the payload is built from. The repo reads it; only the fields listed here are ever looked at. */
export interface CoachInput {
  /** Finished workouts that have statistics. `startedAt` only orders two workouts on one day; it is never sent. */
  sessions: readonly { id: string; date: IsoDate; startedAt: string; day: SessionDay }[];
  entries: readonly { id: string; sessionId: string; exerciseId: string; order: number }[];
  stats: readonly EntryStat[];
  /** The sets of the newest workout at least. Notes on sets are never read. */
  sets: readonly Pick<SetRow, 'entryId' | 'order' | 'type' | 'weightKg' | 'reps' | 'rir' | 'side' | 'seconds' | 'metres'>[];
  felt: readonly FeltMark[];
  pain: readonly PainMark[];
  logs: readonly Pick<BodyLog, 'date' | 'weightKg'>[];
  /** `source` and `discipline` only decide whether a name is sent: a custom calisthenics exercise goes as "Custom exercise". */
  exercises: ReadonlyMap<string, Pick<Exercise, 'name' | 'primary' | 'secondary' | 'category'> & Partial<Pick<Exercise, 'source' | 'discipline'>>>;
  regions: readonly MuscleRegion[];
  goal: Goal | null;
  suggestions: readonly Suggestion[];
  personal?: PersonalWeights;
  /** Missing = gym. In Calisthenics or Both mode the payload gains the calisthenics block and the C findings (C9). */
  mode?: TrainingMode;
  /** What the calisthenics block is built from; only read outside Gym mode. */
  cali?: Omit<CaliCoachInput, 'mode'> | null;
}

const WEEKDAYS: CoachWeekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The Coach's day names; a calisthenics workout is 'cali' (version 2). */
const coachDay = (d: SessionDay): CoachDay => d;

export function weekdayOf(date: IsoDate): CoachWeekday {
  return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
}

/** Monday = 1 … Sunday = 7. */
function dayOfWeek(date: IsoDate): number {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

function setOf(s: CoachInput['sets'][number]): CoachSet {
  const out: CoachSet = { kg: s.weightKg == null ? null : r2(s.weightKg), reps: s.reps ?? null };
  if (s.rir != null) out.rir = s.rir;
  if (s.type !== 'working') out.type = s.type;
  if (s.side) out.side = s.side;
  if (s.seconds != null) out.seconds = s.seconds;
  if (s.metres != null) out.metres = s.metres;
  return out;
}

/**
 * The summary sent to the coach, for `today`. Same input, same output: every list is sorted with a tie-breaker, and the caps
 * (60 sets, 6 lifts, 14 pain marks, 10 rule findings) always cut from the same end.
 */
export function buildCoachPayload(input: CoachInput, today: IsoDate): CoachPayload {
  const sessions = [...input.sessions]
    .filter((s) => s.date <= today)
    .sort((a, b) => cmp(a.date, b.date) || cmp(a.startedAt, b.startedAt) || cmp(a.id, b.id));
  const sessionIds = new Set(sessions.map((s) => s.id));
  const sessionOf = new Map(sessions.map((s) => [s.id, s]));
  const entries = input.entries.filter((e) => sessionIds.has(e.sessionId));
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const stats = input.stats.filter((s) => entryById.has(s.entryId) && s.date <= today);
  const statByEntry = new Map(stats.map((s) => [s.entryId, s]));
  const nameOf = (id: string) => coachExerciseName(input.exercises.get(id));
  const mode: TrainingMode = input.mode ?? 'gym';
  const recentFrom = addDays(today, -(COACH_RECENT_DAYS - 1));

  // ---- last session ----
  let setsTruncated = false;
  let lastSession: CoachPayload['lastSession'] = null;
  const last = sessions[sessions.length - 1];
  if (last) {
    const mine = entries.filter((e) => e.sessionId === last.id && statByEntry.has(e.id)).sort((a, b) => a.order - b.order || cmp(a.id, b.id));
    let budget = COACH_MAX_SETS;
    const exercises: CoachExercise[] = [];
    for (const e of mine) {
      const sets = input.sets.filter((s) => s.entryId === e.id).sort((a, b) => a.order - b.order);
      if (sets.length === 0) continue;
      if (budget <= 0) {
        setsTruncated = true;
        break;
      }
      const kept = sets.slice(0, budget);
      if (kept.length < sets.length) setsTruncated = true;
      budget -= kept.length;
      exercises.push({
        name: nameOf(e.exerciseId),
        sets: kept.map(setOf),
        felt: input.felt
          .filter((f) => f.entryId === e.id && f.source === 'edited')
          .map((f) => ({ region: f.muscleId, level: f.level }))
          .sort((a, b) => cmp(a.region, b.region)),
        pain: input.pain
          .filter((p) => p.entryId === e.id)
          .sort((a, b) => cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id))
          .map((p) => ({ region: p.locationId, severity: p.severity, type: p.type ?? null })),
      });
    }
    lastSession = { date: last.date, day: coachDay(last.day), exercises };
  }

  // ---- last 14 days ----
  const last14Days = sessions
    .filter((s) => s.date >= recentFrom)
    .map((s) => {
      const st = entries.filter((e) => e.sessionId === s.id).map((e) => statByEntry.get(e.id)).filter((x): x is EntryStat => !!x);
      return {
        date: s.date,
        day: coachDay(s.day),
        exercises: st.length,
        sets: st.reduce((n, x) => n + (x.totalSets ?? x.workingSets), 0),
        volumeKg: Math.round(st.reduce((n, x) => n + x.volumeKg, 0)),
      };
    });

  // ---- main lifts ----
  const liftFrom = addDays(today, -(COACH_LIFT_WINDOW_DAYS - 1));
  const byExercise = new Map<string, EntryStat[]>();
  for (const s of stats) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
  const candidates = [...byExercise.entries()]
    .map(([id, list]) => ({
      id,
      list: list.sort((a, b) => cmp(a.date, b.date) || cmp(sessionOf.get(entryById.get(a.entryId)!.sessionId)!.startedAt, sessionOf.get(entryById.get(b.entryId)!.sessionId)!.startedAt) || cmp(a.entryId, b.entryId)),
      recent: list.filter((s) => s.date >= liftFrom).length,
      compound: input.exercises.get(id)?.category === 'compound',
      name: nameOf(id),
    }))
    .filter((c) => c.recent > 0)
    .sort((a, b) => Number(b.compound) - Number(a.compound) || b.recent - a.recent || cmp(b.list[b.list.length - 1].date, a.list[a.list.length - 1].date) || cmp(a.name, b.name) || cmp(a.id, b.id));
  const lifts: CoachLift[] = candidates.slice(0, COACH_MAX_LIFTS).map((c) => {
    const t = trend(trendPoints(c.list), today);
    return {
      name: c.name,
      recent: c.list
        .slice(-COACH_LIFT_SESSIONS)
        .reverse()
        .map((s) => {
          const kg = s.topLoadKg == null ? null : r2(s.topLoadKg);
          const reps = kg == null ? s.bestReps : s.bestRepsByLoad[String(kg)] ?? s.bestReps;
          return { date: s.date, bestSet: { kg, reps: reps == null ? null : Math.round(reps) }, e1rmKg: s.bestE1rm == null ? null : r1(s.bestE1rm) };
        }),
      trend: t == null ? 'unknown' : t.label === 'improving' ? 'up' : t.label === 'dropping' ? 'down' : 'flat',
      prInLast14Days: c.list.some((s) => s.date >= recentFrom && s.prFlags.length > 0),
    };
  });

  // ---- this week's sets per muscle ----
  const exMuscles = new Map([...input.exercises].map(([id, e]) => [id, { primary: e.primary, secondary: e.secondary }]));
  const week = weeklySetsByMuscle(stats, exMuscles, weekWindow('this', today), input.personal);
  const weeklySets = input.regions.map((r) => ({ region: r.id, sets: Math.round((week[r.id] ?? 0) * 2) / 2, targetMin: r.targetMin, targetMax: r.targetMax }));
  const heatmap: CoachPayload['heatmap'] = { under: [], within: [], over: [] };
  for (const w of weeklySets) {
    const level = volumeLevel(w.sets, w.targetMin, w.targetMax);
    (level <= 1 ? heatmap.under : level === 2 ? heatmap.within : heatmap.over).push(w.region);
  }

  // ---- pain, newest first ----
  const recentPain = input.pain
    .filter((p) => p.createdAt.slice(0, 10) >= recentFrom && p.createdAt.slice(0, 10) <= today)
    .sort((a, b) => cmp(b.createdAt, a.createdAt) || cmp(a.id, b.id));
  const pain = recentPain.slice(0, COACH_MAX_PAIN).map((p) => ({
    kind: p.kind,
    location: p.locationId,
    side: p.side,
    severity: p.severity,
    type: p.type ?? null,
    date: p.createdAt.slice(0, 10),
  }));

  // ---- rule findings, most important first ----
  const ruleSuggestions = input.suggestions
    // Calisthenics cards (C1–C12) only show in Calisthenics and Both mode, so only then are they sent.
    .filter((s) => !isSnoozed(s, today) && (mode !== 'gym' || !isCaliRule(s.ruleId)))
    .sort((a, b) => a.priority - b.priority || cmp(b.createdAt, a.createdAt) || cmp(a.id, b.id))
    .slice(0, COACH_MAX_RULES)
    .map((s) => ({
      ruleId: s.ruleId,
      title: cut(s.message.trim() || s.ruleId, PAYLOAD_CAPS.ruleText),
      reason: cut((s.explain ?? s.why.map((w) => `${w.label}: ${w.value}`).join('; ')).trim(), PAYLOAD_CAPS.ruleText),
    }));

  // ---- body weight ----
  const weighIns = input.logs
    .filter((l): l is { date: IsoDate; weightKg: number } => l.weightKg != null && l.date <= today)
    .sort((a, b) => cmp(b.date, a.date))
    .slice(0, PAYLOAD_CAPS.bodyweight)
    .map((l) => ({ date: l.date, kg: r1(l.weightKg) }));
  const avg = bodyweightOn(today, input.logs);

  const from28 = addDays(today, -27);
  const cali = mode !== 'gym' && input.cali ? buildCaliCoachBlock({ ...input.cali, mode }, today) : null;
  return {
    schemaVersion: COACH_SCHEMA_VERSION,
    today,
    weekday: weekdayOf(today),
    goal: input.goal ?? 'unspecified',
    bodyweight: { recent: weighIns, avg7Kg: avg == null ? null : r1(avg) },
    lastSession,
    last14Days,
    lifts,
    weeklySets,
    heatmap,
    pain,
    ruleSuggestions,
    limits: {
      sessionsInLast28Days: sessions.filter((s) => s.date >= from28).length,
      sessionsTotal: sessions.length,
      daysIntoWeek: dayOfWeek(today),
      setsTruncated,
      painTruncated: recentPain.length > COACH_MAX_PAIN,
    },
    ...(cali ? { cali } : {}),
  };
}

/** Too little to say anything useful: the app does not call the function and asks for a few more workouts. */
export const isThinData = (p: Pick<CoachPayload, 'limits'>): boolean => p.limits.sessionsInLast28Days < COACH_MIN_SESSIONS_28D;

/**
 * Shown above any Coach content when you marked pain in the last 14 days, whatever the Coach says (the app's own S1 banner
 * still shows for sharp pain and tingling). Calm, no diagnosis, and it ends with the app's standard advice.
 */
export const COACH_PAIN_MESSAGE =
  'You marked pain in the last 14 days. Treat it as a stop sign for that movement: swap it or go lighter, and never train through it. If it lasts or limits movement, get it checked by a physio or doctor.';

/** Any pain mark in the 14 days up to `today` (the same window the payload uses). */
export function hasPainSince(marks: readonly Pick<PainMark, 'createdAt'>[], today: IsoDate): boolean {
  const from = addDays(today, -(COACH_RECENT_DAYS - 1));
  return marks.some((m) => m.createdAt.slice(0, 10) >= from && m.createdAt.slice(0, 10) <= today);
}

/** True when any pain mark is in the payload: the safety message then comes before anything the coach says. */
export const hasRecentPain = (p: Pick<CoachPayload, 'pain'>): boolean => p.pain.length > 0;

/** A short, stable fingerprint of a payload (FNV-1a over its JSON), so a cached review can say what it was built from. */
export function payloadHash(p: CoachPayload): string {
  const s = JSON.stringify(p);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// ---------- one review a day ----------

export interface CoachLatest {
  date: IsoDate;
  payloadHash: string;
  reply: CoachReply;
  createdAt: string;
  /** How many times Refresh asked again today. */
  refreshes: number;
}

export interface CoachHistoryItem {
  date: IsoDate;
  reply: CoachReply;
}

export type RequestDecision = { call: true } | { call: false; reason: 'cached' | 'refresh_used' };

/**
 * "Get today's review" uses today's cached review if there is one. "Refresh" asks again, but only COACH_REFRESHES_PER_DAY times a day.
 * A new day always allows a new request.
 */
export function decideRequest(latest: CoachLatest | null, today: IsoDate, mode: 'get' | 'refresh'): RequestDecision {
  if (!latest || latest.date !== today) return { call: true };
  if (mode === 'get') return { call: false, reason: 'cached' };
  return latest.refreshes < COACH_REFRESHES_PER_DAY ? { call: true } : { call: false, reason: 'refresh_used' };
}

/** Refresh is still allowed today. */
export const canRefresh = (latest: CoachLatest | null, today: IsoDate): boolean => decideRequest(latest, today, 'refresh').call;

/** The new cached review. A second review on the same day counts as a refresh. */
export function nextLatest(prev: CoachLatest | null, today: IsoDate, hash: string, reply: CoachReply, createdAt: string): CoachLatest {
  return { date: today, payloadHash: hash, reply, createdAt, refreshes: prev && prev.date === today ? prev.refreshes + 1 : 0 };
}

/** History: newest first, one review per day (a refresh replaces that day's), at most COACH_HISTORY_DAYS. */
export function pushHistory(history: readonly CoachHistoryItem[], item: CoachHistoryItem): CoachHistoryItem[] {
  return [item, ...history.filter((h) => h.date !== item.date)].sort((a, b) => cmp(b.date, a.date)).slice(0, COACH_HISTORY_DAYS);
}

// ---------- what the app says when something goes wrong ----------

export type CoachProblem =
  | 'unauthorized' | 'not_configured' | 'offline' | 'timeout' | 'rate_limited' | 'daily_limit' | 'limit_unavailable' | 'blocked'
  | 'bad_reply' | 'upstream' | 'invalid_payload' | 'too_large' | 'not_found' | 'unknown';

/** One plain sentence per problem: what went wrong and what to do. */
export function coachProblemText(p: CoachProblem): string {
  switch (p) {
    case 'unauthorized': return 'Wrong passcode. Check it in Settings → Coach.';
    case 'not_configured': return 'Server not set up. Add GEMINI_API_KEY and COACH_PASSCODE in Netlify, then deploy again.';
    case 'offline': return 'You’re offline. The review needs a connection.';
    case 'timeout': return 'The review took too long. Try again in a minute.';
    case 'rate_limited': return 'Google’s free limit is used up for now. It resets at 1:30 pm India time (12:30 pm from March to early November).';
    case 'daily_limit': return 'Today’s reviews on the server are used up. Try again tomorrow.';
    case 'limit_unavailable': return 'The server could not check today’s limit, so it did not ask for a review. Try again in a few minutes.';
    case 'blocked': return 'Gemini declined to answer this one. Try again after your next workout.';
    case 'bad_reply': return 'The review came back in the wrong shape. Try again.';
    case 'upstream': return 'Gemini is not answering right now. Try again in a few minutes.';
    case 'invalid_payload':
    case 'too_large': return 'The server did not accept the data. Update the app and try again.';
    case 'not_found': return 'There is no Coach server at this address. It works on the deployed address only.';
    default: return 'Something went wrong on the way to the server. Try again.';
  }
}

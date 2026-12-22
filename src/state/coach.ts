// The Coach request: one at a time, cancellable, never in the way of logging.
// `runReview` holds the rules (off, no passcode, thin data, one review a day) and is tested with a fake sender.
import { create } from 'zustand';
import { buildCoachPayload, decideRequest, isThinData, payloadHash, type CoachLatest, type CoachProblem } from '@/domain/coach';
import type { CoachPayload } from '@/domain/coachSchema';
import { COACH_ENDPOINT } from '@/domain/constants';
import { isoDateLocal } from '@/domain/time';
import { pingCoach, requestReview, type CoachClientDeps, type PingResult, type ReviewResult } from '@/data/coachClient';
import { repo as defaultRepo, type Repo } from '@/data/repo';

export type ReviewOutcome =
  | { kind: 'off' }
  | { kind: 'no_passcode' }
  | { kind: 'thin' }
  | { kind: 'cached'; latest: CoachLatest }
  | { kind: 'refresh_used'; latest: CoachLatest }
  | { kind: 'fresh'; latest: CoachLatest }
  | { kind: 'error'; problem: CoachProblem }
  | { kind: 'aborted' };

export interface RunDeps {
  repo: Pick<Repo, 'getCoachState' | 'coachPayloadInputs' | 'saveCoachResult'>;
  send: (payload: CoachPayload, passcode: string, signal?: AbortSignal) => Promise<ReviewResult>;
  now: Date;
  mode: 'get' | 'refresh';
  signal?: AbortSignal;
}

/** Gets today's review: from the cache when there is one, otherwise from the server, and saves it. */
export async function runReview({ repo, send, now, mode, signal }: RunDeps): Promise<ReviewOutcome> {
  const state = await repo.getCoachState();
  if (!state.enabled) return { kind: 'off' };
  const today = isoDateLocal(now);
  const decision = decideRequest(state.latest, today, mode);
  if (!decision.call) return { kind: decision.reason, latest: state.latest as CoachLatest };
  if (!state.passcode) return { kind: 'no_passcode' };
  const payload = buildCoachPayload(await repo.coachPayloadInputs(now), today);
  if (isThinData(payload)) return { kind: 'thin' };
  const res = await send(payload, state.passcode, signal);
  if (!res.ok) return res.problem === 'aborted' ? { kind: 'aborted' } : { kind: 'error', problem: res.problem };
  // Turned off while the request was on its way: the answer is thrown away.
  if (!(await repo.getCoachState()).enabled) return { kind: 'off' };
  const latest = await repo.saveCoachResult({ today, payloadHash: payloadHash(payload), reply: res.reply }, now);
  return { kind: 'fresh', latest };
}

function browserDeps(): CoachClientDeps {
  return {
    endpoint: COACH_ENDPOINT,
    fetch: (...args) => globalThis.fetch(...args),
    isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  };
}

export type CoachOrigin = 'screen' | 'home' | 'auto';

interface CoachStore {
  loading: boolean;
  origin: CoachOrigin | null;
  /** The last outcome that needs a message (an error, thin data, no passcode, refresh used). Cleared by the next request. */
  outcome: ReviewOutcome | null;
  controller: AbortController | null;
  start: (mode: 'get' | 'refresh', origin: CoachOrigin) => Promise<ReviewOutcome | null>;
  /** Cancels the request in flight. With an origin, only a request started there (leaving a screen cancels its own request). */
  cancel: (origin?: CoachOrigin) => void;
}

export const useCoach = create<CoachStore>((set, get) => ({
  loading: false,
  origin: null,
  outcome: null,
  controller: null,
  async start(mode, origin) {
    if (get().loading) return null; // one request at a time
    const controller = new AbortController();
    set({ loading: true, origin, outcome: null, controller });
    let outcome: ReviewOutcome;
    try {
      const deps = browserDeps();
      outcome = await runReview({ repo: defaultRepo, send: (p, code, signal) => requestReview(deps, p, code, signal), now: new Date(), mode, signal: controller.signal });
    } catch (e) {
      console.error('coach: review failed', e instanceof Error ? e.name : 'error');
      outcome = { kind: 'error', problem: 'unknown' };
    }
    if (get().controller === controller) set({ loading: false, origin: null, controller: null, outcome: outcome.kind === 'fresh' || outcome.kind === 'cached' || outcome.kind === 'aborted' ? null : outcome });
    return outcome;
  },
  cancel(origin) {
    const { controller, origin: current } = get();
    if (!controller || (origin && origin !== current)) return;
    controller.abort();
    set({ loading: false, origin: null, controller: null, outcome: null });
  },
}));

/** After Finish: one automatic review, only when you turned on "Review after each workout" (and the Coach). Never waits. */
export async function reviewAfterWorkout(): Promise<void> {
  const [settings, state] = await Promise.all([defaultRepo.getSettings(), defaultRepo.getCoachState()]);
  if (settings.coachAfterWorkout === true && state.enabled) void useCoach.getState().start('get', 'auto');
}

/** "Test connection" with the passcode typed in Settings. */
export function testConnection(passcode: string, signal?: AbortSignal): Promise<PingResult> {
  return pingCoach(browserDeps(), passcode, signal);
}

// The only place in the app that talks to the network for the Coach. It calls the app's own server function and nothing else.
// `endpoint` and `fetch` are passed in, so tests use a fake and never touch the network.
import { PING_BODY, validateReply, type CoachPayload, type CoachReply } from '@/domain/coachSchema';
import type { CoachProblem } from '@/domain/coach';
import { COACH_TIMEOUT_MS } from '@/domain/constants';

export interface CoachClientDeps {
  endpoint: string;
  fetch: typeof fetch;
  timeoutMs?: number;
  /** navigator.onLine where there is one. */
  isOnline?: () => boolean;
}

export type CoachFailure = { ok: false; problem: CoachProblem | 'aborted' };
export type ReviewResult = { ok: true; reply: CoachReply } | CoachFailure;
export type PingResult = { ok: true } | CoachFailure;

const KNOWN: ReadonlySet<string> = new Set<CoachProblem>([
  'unauthorized', 'not_configured', 'timeout', 'rate_limited', 'daily_limit', 'limit_unavailable', 'blocked', 'bad_reply', 'upstream', 'invalid_payload', 'too_large',
]);

/** Maps a failed response to a problem: the function's own error code when it sent one, else by status. */
function problemFor(status: number, code: unknown): CoachProblem {
  if (typeof code === 'string' && KNOWN.has(code)) return code as CoachProblem;
  if (status === 401) return 'unauthorized';
  if (status === 404 || status === 405) return 'not_found';
  if (status === 413) return 'too_large';
  if (status === 400 || status === 415) return 'invalid_payload';
  if (status === 429) return 'rate_limited';
  if (status === 504) return 'timeout';
  if (status === 502) return 'bad_reply';
  if (status >= 500) return 'upstream';
  return 'unknown';
}

async function post(deps: CoachClientDeps, body: unknown, passcode: string, signal?: AbortSignal): Promise<{ ok: true; json: unknown } | CoachFailure> {
  if (deps.isOnline && !deps.isOnline()) return { ok: false, problem: 'offline' };
  if (signal?.aborted) return { ok: false, problem: 'aborted' };
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, deps.timeoutMs ?? COACH_TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    // The passcode travels in a header only: never in the address and never in the body.
    const res = await deps.fetch(deps.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-coach-passcode': passcode },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!res.ok) return { ok: false, problem: problemFor(res.status, (json as { error?: unknown } | null)?.error) };
    return { ok: true, json };
  } catch {
    if (timedOut) return { ok: false, problem: 'timeout' };
    if (signal?.aborted) return { ok: false, problem: 'aborted' };
    return { ok: false, problem: 'offline' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Asks for a review. The reply is checked again here; anything that does not match the schema is refused. */
export async function requestReview(deps: CoachClientDeps, payload: CoachPayload, passcode: string, signal?: AbortSignal): Promise<ReviewResult> {
  const r = await post(deps, payload, passcode, signal);
  if (!r.ok) return r;
  // The reply must be in the version that was sent (an old reply shape is refused, so a half-updated server shows as bad_reply).
  const check = validateReply((r.json as { reply?: unknown } | null)?.reply, payload.schemaVersion);
  return check.ok ? { ok: true, reply: check.value } : { ok: false, problem: 'bad_reply' };
}

/** "Test connection": the server checks its settings, the passcode and its counter, without asking Gemini anything. */
export async function pingCoach(deps: CoachClientDeps, passcode: string, signal?: AbortSignal): Promise<PingResult> {
  const r = await post(deps, PING_BODY, passcode, signal);
  if (!r.ok) return r;
  return (r.json as { ok?: unknown } | null)?.ok === true ? { ok: true } : { ok: false, problem: 'unknown' };
}

// The Coach server function, written as a plain (Request) => Response handler so tests can run it with fakes.
// It holds the Gemini key (from the environment, never anywhere else), checks the passcode, the size, the payload and the
// daily limit, then asks Gemini and checks the answer. It logs status and error codes only: never a payload, a reply or a secret.
import { createHash, timingSafeEqual } from 'node:crypto';
import { PING_BODY, validatePayload, type CoachErrorCode } from '../../src/domain/coachSchema';
import { callGemini } from './gemini';
import { counterDay, type DailyCounter } from './limit';

/** Requests allowed per day in total, across every phone that knows the passcode. */
export const DAILY_LIMIT = 10;
/** Bodies larger than this are refused before they are read into JSON. */
export const MAX_BODY_BYTES = 40 * 1024;
/** One Gemini attempt gives up after this long. */
export const GEMINI_TIMEOUT_MS = 20_000;
/** The whole request, retry included, ends inside this, so the app (25 s) always hears back first. */
export const TOTAL_BUDGET_MS = 22_000;
/** A retry is only started with at least this much of the budget left. */
const MIN_RETRY_MS = 4_000;

export interface HandlerDeps {
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
  counter: DailyCounter;
  log: (line: string) => void;
  now: () => number;
}

const STATUS: Record<CoachErrorCode, number> = {
  not_configured: 500,
  unauthorized: 401,
  method_not_allowed: 405,
  unsupported_media_type: 415,
  too_large: 413,
  invalid_payload: 400,
  daily_limit: 429,
  limit_unavailable: 503,
  rate_limited: 429,
  blocked: 502,
  timeout: 504,
  upstream: 502,
  bad_reply: 502,
  forbidden_origin: 403,
};

// Same-origin only: there is no Access-Control-Allow-Origin header at all, so another site's page cannot read the answer.
const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
}

/** Compares in constant time: both sides are hashed to the same length first, so the time taken says nothing about the passcode. */
export function passcodeMatches(given: string | null, expected: string): boolean {
  const a = createHash('sha256').update(given ?? '').digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b) && given !== null && given.length > 0;
}

function isPing(body: unknown): boolean {
  return typeof body === 'object' && body !== null && !Array.isArray(body) && Object.keys(body).length === 1 && (body as Record<string, unknown>).ping === PING_BODY.ping;
}

export function createCoachHandler(deps: HandlerDeps) {
  const fail = (code: CoachErrorCode, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) => {
    deps.log(`coach ${STATUS[code]} ${code}`);
    return json(STATUS[code], { error: code, ...extra }, headers);
  };

  return async function handle(req: Request): Promise<Response> {
    const started = deps.now();
    if (req.method !== 'POST') return fail('method_not_allowed', {}, { Allow: 'POST' });

    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin) return fail('forbidden_origin');

    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail('unsupported_media_type');

    const apiKey = deps.env('GEMINI_API_KEY');
    const passcode = deps.env('COACH_PASSCODE');
    const missing = [!apiKey && 'GEMINI_API_KEY', !passcode && 'COACH_PASSCODE'].filter(Boolean);
    if (missing.length > 0 || !apiKey || !passcode) {
      deps.log(`coach missing environment variable: ${missing.join(', ')}`);
      return fail('not_configured');
    }

    if (!passcodeMatches(req.headers.get('x-coach-passcode'), passcode)) return fail('unauthorized');

    const declared = Number(req.headers.get('content-length') ?? '0');
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return fail('too_large');
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return fail('too_large');

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return fail('invalid_payload', { reason: 'not JSON' });
    }

    const day = counterDay(new Date(started));

    // Test connection: settings, passcode and the counter store, without Gemini and without using a slot.
    if (isPing(body)) {
      try {
        await deps.counter.used(day);
      } catch {
        return fail('limit_unavailable');
      }
      deps.log('coach 200 ping');
      return json(200, { ok: true });
    }

    const check = validatePayload(body);
    if (!check.ok) return fail('invalid_payload', { reason: check.reason.slice(0, 120) });

    // Fail closed: if the counter cannot be read or written, Gemini is never called.
    try {
      if ((await deps.counter.reserve(day, DAILY_LIMIT)) === 'full') return fail('daily_limit');
    } catch {
      return fail('limit_unavailable');
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      const left = TOTAL_BUDGET_MS - (deps.now() - started);
      const r = await callGemini(deps.fetch, apiKey, check.value, Math.max(1, Math.min(GEMINI_TIMEOUT_MS, left)));
      if (r.ok) {
        deps.log(`coach 200 reply attempt ${attempt}`);
        return json(200, { reply: r.reply });
      }
      deps.log(`coach gemini ${r.error} (${r.detail}) attempt ${attempt}`);
      const remaining = TOTAL_BUDGET_MS - (deps.now() - started);
      if (r.error !== 'bad_reply' || attempt === 2 || remaining < MIN_RETRY_MS) return fail(r.error);
    }
    return fail('bad_reply');
  };
}

import { describe, expect, it, vi } from 'vitest';
import { pingCoach, requestReview, type CoachClientDeps } from '@/data/coachClient';
import { buildCoachPayload } from '@/domain/coach';
import { PPL, TODAY, VALID_REPLY, history } from './fixtures/coach';

const payload = buildCoachPayload(history(PPL), TODAY);
const ENDPOINT = '/.netlify/functions/coach';

function respond(status: number, body: unknown) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
}
const deps = (fetch: CoachClientDeps['fetch'], extra: Partial<CoachClientDeps> = {}): CoachClientDeps => ({ endpoint: ENDPOINT, fetch, ...extra });

describe('coachClient', () => {
  it('posts the payload as JSON with the passcode in a header only', async () => {
    const f = respond(200, { reply: VALID_REPLY });
    const r = await requestReview(deps(f as never), payload, 'my-pass-123');
    expect(r).toEqual({ ok: true, reply: VALID_REPLY });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(String(url)).not.toContain('my-pass-123');
    expect(init?.method).toBe('POST');
    const headers = init?.headers as Record<string, string>;
    expect(headers['x-coach-passcode']).toBe('my-pass-123');
    expect(headers['Content-Type']).toBe('application/json');
    expect(String(init?.body)).not.toContain('my-pass-123');
    expect(JSON.parse(String(init?.body))).toEqual(payload);
  });

  it('maps each failure to a problem the screen can explain', async () => {
    const cases: [number, unknown, string][] = [
      [401, { error: 'unauthorized' }, 'unauthorized'],
      [413, { error: 'too_large' }, 'too_large'],
      [429, { error: 'rate_limited' }, 'rate_limited'],
      [429, { error: 'daily_limit' }, 'daily_limit'],
      [502, { error: 'bad_reply' }, 'bad_reply'],
      [502, { error: 'blocked' }, 'blocked'],
      [503, { error: 'limit_unavailable' }, 'limit_unavailable'],
      [500, { error: 'not_configured' }, 'not_configured'],
      [504, { error: 'timeout' }, 'timeout'],
      [404, null, 'not_found'],
      [500, 'not json', 'upstream'],
    ];
    for (const [status, body, problem] of cases) {
      expect(await requestReview(deps(respond(status, body) as never), payload, 'p')).toEqual({ ok: false, problem });
    }
  });

  it('refuses a reply that does not match the schema', async () => {
    const r = await requestReview(deps(respond(200, { reply: { ...VALID_REPLY, headline: 'x'.repeat(91) } }) as never), payload, 'p');
    expect(r).toEqual({ ok: false, problem: 'bad_reply' });
    expect(await requestReview(deps(respond(200, { raw: 'hello' }) as never), payload, 'p')).toEqual({ ok: false, problem: 'bad_reply' });
  });

  it('says offline without trying when the phone has no connection, and when the request cannot be sent', async () => {
    const f = vi.fn();
    expect(await requestReview(deps(f as never, { isOnline: () => false }), payload, 'p')).toEqual({ ok: false, problem: 'offline' });
    expect(f).not.toHaveBeenCalled();
    const failing = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await requestReview(deps(failing as never), payload, 'p')).toEqual({ ok: false, problem: 'offline' });
  });

  it('gives up after the timeout', async () => {
    const hang = vi.fn((_u: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))));
    expect(await requestReview(deps(hang as never, { timeoutMs: 20 }), payload, 'p')).toEqual({ ok: false, problem: 'timeout' });
  });

  it('stops when you navigate away (the caller aborts)', async () => {
    const hang = vi.fn((_u: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))));
    const ctrl = new AbortController();
    const pending = requestReview(deps(hang as never), payload, 'p', ctrl.signal);
    ctrl.abort();
    expect(await pending).toEqual({ ok: false, problem: 'aborted' });
    const already = new AbortController();
    already.abort();
    expect(await requestReview(deps(hang as never), payload, 'p', already.signal)).toEqual({ ok: false, problem: 'aborted' });
  });

  it('Test connection sends only the ping and reads ok', async () => {
    const f = respond(200, { ok: true });
    expect(await pingCoach(deps(f as never), 'p')).toEqual({ ok: true });
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({ ping: true });
    expect(await pingCoach(deps(respond(401, { error: 'unauthorized' }) as never), 'bad')).toEqual({ ok: false, problem: 'unauthorized' });
    expect(await pingCoach(deps(respond(500, { error: 'not_configured' }) as never), 'p')).toEqual({ ok: false, problem: 'not_configured' });
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createCoachHandler, DAILY_LIMIT, MAX_BODY_BYTES, passcodeMatches, type HandlerDeps } from '../netlify/lib/coachHandler';
import { GEMINI_MODEL, GEMINI_URL } from '../netlify/lib/gemini';
import { blobCounter, counterDay, type CounterStore, type DailyCounter } from '../netlify/lib/limit';
import { buildCoachPayload } from '@/domain/coach';
import { PPL, TODAY, VALID_REPLY, history } from './fixtures/coach';

const KEY = 'AIzaTEST-FAKE-KEY-0000000000000000000';
const PASS = 'correct horse battery';
const URL_ = 'https://gym.example.netlify.app/.netlify/functions/coach';
const payload = buildCoachPayload(history(PPL), TODAY);

/** Gemini's answer in the Interactions API shape. */
const interaction = (text: string, status = 'completed') => ({ id: 'i1', object: 'interaction', status, steps: [{ type: 'model_output', content: [{ type: 'text', text }] }] });
const geminiOk = (reply: unknown = VALID_REPLY) => new Response(JSON.stringify(interaction(JSON.stringify(reply))), { status: 200 });

function memoryCounter(): DailyCounter & { count: number } {
  const c = {
    count: 0,
    async reserve(_day: string, limit: number) {
      if (c.count >= limit) return 'full' as const;
      c.count++;
      return 'ok' as const;
    },
    async used() {
      return c.count;
    },
  };
  return c;
}

function setup(over: Partial<HandlerDeps> = {}, env: Record<string, string | undefined> = { GEMINI_API_KEY: KEY, COACH_PASSCODE: PASS }) {
  const logs: string[] = [];
  const gemini = vi.fn(async (_u: RequestInfo | URL, _i?: RequestInit) => geminiOk());
  const counter = memoryCounter();
  let t = 0;
  const deps: HandlerDeps = { env: (n) => env[n], fetch: gemini as never, counter, log: (l) => logs.push(l), now: () => t, ...over };
  return { handle: createCoachHandler(deps), logs, gemini: (over.fetch as typeof gemini | undefined) ?? gemini, counter, advance: (ms: number) => (t += ms) };
}

function req(body: unknown, opts: { method?: string; pass?: string | null; type?: string; origin?: string; raw?: string } = {}) {
  const headers: Record<string, string> = { 'Content-Type': opts.type ?? 'application/json' };
  if (opts.pass !== null) headers['x-coach-passcode'] = opts.pass ?? PASS;
  if (opts.origin) headers.Origin = opts.origin;
  const method = opts.method ?? 'POST';
  return new Request(URL_, { method, headers, body: method === 'GET' ? undefined : opts.raw ?? JSON.stringify(body) });
}
const read = async (r: Response) => ({ status: r.status, body: await r.json() });

describe('coach function: setup and access', () => {
  it('without the environment variables it says not_configured and logs only their names', async () => {
    const { handle, logs } = setup({}, { GEMINI_API_KEY: undefined, COACH_PASSCODE: 'SECRET-PASSCODE-VALUE' });
    expect(await read(await handle(req(payload)))).toEqual({ status: 500, body: { error: 'not_configured' } });
    const all = logs.join('\n');
    expect(all).toContain('GEMINI_API_KEY');
    expect(all).not.toContain('SECRET-PASSCODE-VALUE');
    const other = setup({}, { GEMINI_API_KEY: KEY, COACH_PASSCODE: '' });
    expect((await other.handle(req(payload))).status).toBe(500);
    expect(other.logs.join('\n')).toContain('COACH_PASSCODE');
    expect(other.logs.join('\n')).not.toContain(KEY);
  });

  it('a wrong or missing passcode gives 401 and never reaches Gemini', async () => {
    const { handle, gemini } = setup();
    expect(await read(await handle(req(payload, { pass: 'wrong' })))).toEqual({ status: 401, body: { error: 'unauthorized' } });
    expect((await handle(req(payload, { pass: null }))).status).toBe(401);
    expect((await handle(req(payload, { pass: '' }))).status).toBe(401);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('compares the passcode in constant time', () => {
    expect(passcodeMatches(PASS, PASS)).toBe(true);
    expect(passcodeMatches('correct horse batterz', PASS)).toBe(false);
    expect(passcodeMatches('x', PASS)).toBe(false);
    expect(passcodeMatches(null, PASS)).toBe(false);
    const src = readFileSync(new URL('../netlify/lib/coachHandler.ts', import.meta.url), 'utf8');
    expect(src).toContain('timingSafeEqual');
    expect(src).not.toMatch(/===\s*passcode|passcode\s*===/);
  });

  it('only POST with JSON; anything else is refused', async () => {
    const { handle } = setup();
    const get = await handle(req(null, { method: 'GET' }));
    expect(get.status).toBe(405);
    expect(get.headers.get('Allow')).toBe('POST');
    expect((await handle(req(payload, { method: 'PUT' }))).status).toBe(405);
    expect((await handle(req(payload, { type: 'text/plain' }))).status).toBe(415);
  });

  it('refuses another site, and never sends a CORS header', async () => {
    const { handle } = setup();
    expect((await handle(req(payload, { origin: 'https://evil.example' }))).status).toBe(403);
    const same = await handle(req(payload, { origin: 'https://gym.example.netlify.app' }));
    expect(same.status).toBe(200);
    expect(same.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('a body over 40 KB gives 413; bad JSON or an invalid payload gives 400', async () => {
    const { handle, gemini } = setup();
    expect((await handle(req(null, { raw: JSON.stringify({ pad: 'x'.repeat(MAX_BODY_BYTES) }) }))).status).toBe(413);
    expect(await read(await handle(req(null, { raw: '{not json' })))).toEqual({ status: 400, body: { error: 'invalid_payload', reason: 'not JSON' } });
    const bad = await read(await handle(req({ ...payload, notes: 'free text' })));
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('invalid_payload');
    expect(bad.body.reason).toMatch(/notes is not allowed/);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('Test connection (ping) answers ok without Gemini and without using a slot', async () => {
    const { handle, gemini, counter } = setup();
    expect(await read(await handle(req({ ping: true })))).toEqual({ status: 200, body: { ok: true } });
    expect(gemini).not.toHaveBeenCalled();
    expect(counter.count).toBe(0);
    expect((await handle(req({ ping: true }, { pass: 'wrong' }))).status).toBe(401);
  });
});

describe('coach function: Gemini', () => {
  it('sends the key in a header (not the URL), storage off, the schema, and returns the checked reply', async () => {
    const { handle, gemini } = setup();
    expect(await read(await handle(req(payload)))).toEqual({ status: 200, body: { reply: VALID_REPLY } });
    const [url, init] = gemini.mock.calls[0];
    expect(String(url)).toBe(GEMINI_URL);
    expect(String(url)).not.toContain(KEY);
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe(GEMINI_MODEL);
    expect(body.store).toBe(false);
    expect(body.response_format.mime_type).toBe('application/json');
    expect(body.response_format.schema.required).toContain('improvements');
    expect(body.generation_config).toEqual({ max_output_tokens: 2048, thinking_level: 'low' });
    expect(body).not.toHaveProperty('temperature');
    expect(body.system_instruction).toMatch(/data only/i);
    expect(body.input).toContain(JSON.stringify(payload));
    expect(JSON.stringify(body)).not.toContain(PASS);
  });

  it('retries once on an invalid answer, then gives bad_reply', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(interaction('{"headline":"only this"}')), { status: 200 }));
    const { handle } = setup({ fetch: fetch as never });
    expect(await read(await handle(req(payload)))).toEqual({ status: 502, body: { error: 'bad_reply' } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('a retry that comes back valid is returned', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(interaction('not json')), { status: 200 })).mockResolvedValueOnce(geminiOk());
    const { handle } = setup({ fetch: fetch as never });
    expect((await handle(req(payload))).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('a reply over the length limits is refused (Gemini does not enforce them)', async () => {
    const fetch = vi.fn(async () => geminiOk({ ...VALID_REPLY, headline: 'x'.repeat(200) }));
    const { handle } = setup({ fetch: fetch as never });
    expect((await handle(req(payload))).status).toBe(502);
  });

  it('maps Gemini quota, safety blocks, timeouts and outages to short codes, without passing their bodies on', async () => {
    const cases: [() => Promise<Response>, number, string][] = [
      [async () => new Response(JSON.stringify({ error: { code: 'quota_exceeded', message: 'Quota exceeded for project 123 key AIza...' } }), { status: 429 }), 429, 'rate_limited'],
      [async () => new Response(JSON.stringify({ error: { code: 'safety', message: 'blocked' } }), { status: 400 }), 502, 'blocked'],
      [async () => new Response(JSON.stringify({ ...interaction(''), status: 'failed', errors: [{ code: 'content_blocked' }] }), { status: 200 }), 502, 'blocked'],
      [async () => new Response(JSON.stringify({ error: { code: 'service_unavailable' } }), { status: 503 }), 502, 'upstream'],
      [async () => new Response(JSON.stringify({ error: { code: 'authentication' } }), { status: 401 }), 500, 'not_configured'],
      [async () => { throw new TypeError('network'); }, 502, 'upstream'],
    ];
    for (const [answer, status, code] of cases) {
      const { handle, logs } = setup({ fetch: vi.fn(answer) as never });
      const r = await read(await handle(req(payload)));
      expect(r).toEqual({ status, body: { error: code } });
      expect(JSON.stringify(r.body)).not.toContain('Quota exceeded');
      expect(logs.join('\n')).not.toContain('AIza...');
    }
  });

  it('a Gemini call that hangs is cut off as a timeout', async () => {
    vi.useFakeTimers();
    try {
      const hang = vi.fn((_u: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_r, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))));
      const { handle } = setup({ fetch: hang as never });
      const pending = handle(req(payload));
      await vi.advanceTimersByTimeAsync(20_001);
      expect(await read(await pending)).toEqual({ status: 504, body: { error: 'timeout' } });
      expect(hang).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never logs the payload, the reply or a secret', async () => {
    const { handle, logs } = setup();
    await handle(req(payload));
    await handle(req(payload, { pass: 'wrong-pass-xyz' }));
    const all = logs.join('\n');
    for (const secret of [KEY, PASS, 'wrong-pass-xyz', 'Barbell Bench Press', VALID_REPLY.headline]) expect(all).not.toContain(secret);
    expect(logs).toContain('coach 200 reply attempt 1');
    expect(logs).toContain('coach 401 unauthorized');
  });
});

describe('coach function: daily limit', () => {
  it('after the daily limit it gives 429 daily_limit and does not call Gemini', async () => {
    const { handle, gemini } = setup();
    for (let i = 0; i < DAILY_LIMIT; i++) expect((await handle(req(payload))).status).toBe(200);
    expect(await read(await handle(req(payload)))).toEqual({ status: 429, body: { error: 'daily_limit' } });
    expect(gemini).toHaveBeenCalledTimes(DAILY_LIMIT);
  });

  it('fails closed when the counter store is unavailable', async () => {
    const broken: DailyCounter = { reserve: async () => { throw new Error('blobs down'); }, used: async () => { throw new Error('blobs down'); } };
    const { handle, gemini } = setup({ counter: broken });
    expect(await read(await handle(req(payload)))).toEqual({ status: 503, body: { error: 'limit_unavailable' } });
    expect(await read(await handle(req({ ping: true })))).toEqual({ status: 503, body: { error: 'limit_unavailable' } });
    expect(gemini).not.toHaveBeenCalled();
  });
});

describe('blob counter', () => {
  /** An in-memory stand-in for a Netlify Blobs store with ETags and conditional writes. */
  function fakeStore(opts: { conflicts?: number } = {}) {
    const rows = new Map<string, { data: unknown; etag: string }>();
    let v = 0;
    let conflicts = opts.conflicts ?? 0;
    const store: CounterStore = {
      async getWithMetadata(key) {
        const r = rows.get(key);
        return r ? { data: r.data, etag: r.etag } : null;
      },
      async setJSON(key, data, o) {
        if (conflicts > 0) {
          conflicts--;
          rows.set(key, { data: { count: ((rows.get(key)?.data as { count?: number })?.count ?? 0) + 1 }, etag: `"v${++v}"` });
          return { modified: false };
        }
        const cur = rows.get(key);
        if ('onlyIfNew' in o && cur) return { modified: false };
        if ('onlyIfMatch' in o && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
        const etag = `"v${++v}"`;
        rows.set(key, { data, etag });
        return { modified: true, etag };
      },
    };
    return { store, rows };
  }

  it('counts up to the limit, then says full; each day has its own count', async () => {
    const { store } = fakeStore();
    const c = blobCounter(() => store);
    for (let i = 0; i < 3; i++) expect(await c.reserve('2026-11-18', 3)).toBe('ok');
    expect(await c.reserve('2026-11-18', 3)).toBe('full');
    expect(await c.used('2026-11-18')).toBe(3);
    expect(await c.reserve('2026-11-19', 3)).toBe('ok');
  });

  it('reads again when another request wrote first, so the count stays right', async () => {
    const { store } = fakeStore({ conflicts: 2 });
    const c = blobCounter(() => store);
    expect(await c.reserve('2026-11-18', 10)).toBe('ok');
    expect(await c.used('2026-11-18')).toBe(3); // two writes by "others", then ours
  });

  it('throws (so the handler fails closed) when the store keeps changing or cannot be reached', async () => {
    const { store } = fakeStore({ conflicts: 99 });
    await expect(blobCounter(() => store).reserve('2026-11-18', 1000)).rejects.toThrow();
    await expect(blobCounter(() => { throw new Error('no blobs here'); }).reserve('2026-11-18', 10)).rejects.toThrow();
  });

  it('uses the calendar day in India', () => {
    expect(counterDay(new Date('2026-11-18T19:00:00Z'))).toBe('2026-11-19'); // 00:30 in India
    expect(counterDay(new Date('2026-11-18T18:00:00Z'))).toBe('2026-11-18');
  });
});

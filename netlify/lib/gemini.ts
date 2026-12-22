// One call to Google's Gemini API (Interactions API), with the key in a header and storage turned off.
// Checked against the Gemini docs on 2026-11-18: model gemini-3.8-flash (stable), POST /v1beta/interactions,
// response text in steps[].content[] (type "text"), `store: false` turns off server-side storage of the request.
import { replyJsonSchema, validateReply, type CoachPayload, type CoachReply } from '../../src/domain/coachSchema';
import { coachInstruction, coachUserInput } from '../../src/domain/coachPrompt';

export const GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** Enough for the reply (about 600 tokens) plus low-level thinking. */
export const MAX_OUTPUT_TOKENS = 2048;

export type GeminiError = 'rate_limited' | 'blocked' | 'timeout' | 'upstream' | 'bad_reply' | 'not_configured';
export type GeminiResult = { ok: true; reply: CoachReply } | { ok: false; error: GeminiError; detail: string };

/** Error codes Google uses when it refuses to generate (api-errors page, "generation blocked"). */
const BLOCK_CODES: ReadonlySet<string> = new Set(['safety', 'recitation', 'language', 'prohibited_content', 'spii', 'blocklist', 'content_blocked']);
const isBlockCode = (code: unknown) => typeof code === 'string' && (BLOCK_CODES.has(code) || BLOCK_CODES.has(code.split('/').pop() ?? ''));

/**
 * The request body, in the payload's version: a version 1 payload (a phone that has not updated) gets the version 1 instruction and
 * reply schema, so that phone never receives a reply it would refuse. Temperature is not sent: Gemini 3.6 and later ignore it and Google has said it will become an error. */
export function geminiRequestBody(payload: CoachPayload) {
  return {
    model: GEMINI_MODEL,
    system_instruction: coachInstruction(payload.schemaVersion),
    input: coachUserInput(JSON.stringify(payload)),
    response_format: { type: 'text', mime_type: 'application/json', schema: replyJsonSchema(payload.schemaVersion) },
    generation_config: { max_output_tokens: MAX_OUTPUT_TOKENS, thinking_level: 'low' },
    store: false,
  };
}

interface InteractionLike {
  status?: unknown;
  steps?: { type?: unknown; content?: { type?: unknown; text?: unknown }[] }[];
  errors?: { code?: unknown }[];
}

/** The model's text: every text part of every model_output step, joined. */
export function outputText(body: InteractionLike): string {
  return (body.steps ?? [])
    .filter((s) => s?.type === 'model_output')
    .flatMap((s) => s.content ?? [])
    .filter((c) => c?.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text as string)
    .join('');
}

export async function callGemini(fetchFn: typeof fetch, apiKey: string, payload: CoachPayload, timeoutMs: number): Promise<GeminiResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(geminiRequestBody(payload)),
      signal: ctrl.signal,
    });
  } catch {
    clearTimeout(timer);
    return ctrl.signal.aborted ? { ok: false, error: 'timeout', detail: 'aborted' } : { ok: false, error: 'upstream', detail: 'network' };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    const detail = `http ${res.status}${typeof code === 'string' ? ` ${code.slice(0, 40)}` : ''}`;
    if (res.status === 429) return { ok: false, error: 'rate_limited', detail };
    if (isBlockCode(code)) return { ok: false, error: 'blocked', detail };
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'not_configured', detail };
    if (res.status === 408 || res.status === 504) return { ok: false, error: 'timeout', detail };
    return { ok: false, error: 'upstream', detail };
  }

  const i = (body ?? {}) as InteractionLike;
  if ((i.errors ?? []).some((e) => isBlockCode(e?.code))) return { ok: false, error: 'blocked', detail: 'errors' };
  if (i.status === 'failed' || i.status === 'cancelled') return { ok: false, error: 'upstream', detail: `status ${String(i.status)}` };
  if (i.status !== undefined && i.status !== 'completed') return { ok: false, error: 'bad_reply', detail: `status ${String(i.status).slice(0, 30)}` };
  const text = outputText(i);
  if (!text) return { ok: false, error: 'bad_reply', detail: 'no text' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'bad_reply', detail: 'not json' };
  }
  const check = validateReply(parsed, payload.schemaVersion);
  return check.ok ? { ok: true, reply: check.value } : { ok: false, error: 'bad_reply', detail: 'schema' };
}

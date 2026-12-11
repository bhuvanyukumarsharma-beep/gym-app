// Netlify Function: POST /.netlify/functions/coach. See docs/COACH.md.
// GEMINI_API_KEY and COACH_PASSCODE are read from Netlify's environment variables at request time. They are never in this repo.
import { getStore } from '@netlify/blobs';
import { createCoachHandler } from '../lib/coachHandler';
import { blobCounter, type CounterStore } from '../lib/limit';

const handler = createCoachHandler({
  env: (name) => process.env[name],
  fetch: (...args) => globalThis.fetch(...args),
  counter: blobCounter(() => getStore({ name: 'coach-limits', consistency: 'strong' }) as unknown as CounterStore),
  log: (line) => console.log(line),
  now: () => Date.now(),
});

export default (req: Request) => handler(req);

// Netlify's own rate limit as a first, cheap layer: 5 requests a minute per address. The daily limit is in the handler.
export const config = {
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

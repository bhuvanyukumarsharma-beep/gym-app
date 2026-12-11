// The daily request limit, kept in Netlify Blobs so it survives between calls (memory on a serverless function does not).
// Each day has one counter. A slot is reserved before Gemini is called. Writes are conditional on the version that was read,
// so two requests at once cannot both take the last slot. Anything that goes wrong throws: the caller then refuses (fails closed).

export interface DailyCounter {
  /** Takes one slot for `day`. 'full' when `limit` slots are already taken. Throws when the store cannot be read or written. */
  reserve(day: string, limit: number): Promise<'ok' | 'full'>;
  /** How many slots `day` has used. Throws when the store cannot be read. Used by Test connection. */
  used(day: string): Promise<number>;
}

/** The parts of a Netlify Blobs store the counter uses. */
export interface CounterStore {
  getWithMetadata(key: string, options: { type: 'json'; consistency?: 'strong' | 'eventual' }): Promise<{ data: unknown; etag?: string } | null>;
  setJSON(key: string, data: unknown, options: { onlyIfNew: true } | { onlyIfMatch: string }): Promise<{ modified: boolean; etag?: string }>;
}

const ATTEMPTS = 4;
const keyFor = (day: string) => `day-${day}`;
const countOf = (data: unknown): number => {
  const n = (data as { count?: unknown } | null)?.count;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : 0;
};

export function blobCounter(storeFor: () => CounterStore): DailyCounter {
  return {
    async reserve(day, limit) {
      const store = storeFor();
      const key = keyFor(day);
      for (let i = 0; i < ATTEMPTS; i++) {
        const row = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
        if (!row) {
          const w = await store.setJSON(key, { count: 1 }, { onlyIfNew: true });
          if (w.modified) return 'ok';
          continue; // someone else wrote the first slot: read again
        }
        const count = countOf(row.data);
        if (count >= limit) return 'full';
        if (!row.etag) throw new Error('counter has no version');
        const w = await store.setJSON(key, { count: count + 1 }, { onlyIfMatch: row.etag });
        if (w.modified) return 'ok';
      }
      throw new Error('counter kept changing');
    },
    async used(day) {
      const row = await storeFor().getWithMetadata(keyFor(day), { type: 'json', consistency: 'strong' });
      return row ? countOf(row.data) : 0;
    },
  };
}

/** The counter's day: the calendar day in India, where the app is used. */
export function counterDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

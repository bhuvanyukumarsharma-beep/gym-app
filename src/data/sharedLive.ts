// One live query shared by every component that needs it, so a screen reads the history once rather than once per card, and moving
// from one screen to the next keeps what is already loaded.
import { useSyncExternalStore } from 'react';
import { liveQuery } from 'dexie';

const NOTHING = () => () => {};
/** How long a read is kept after its last user: the next screen may only know it needs it once its own settings have loaded. */
const KEEP_MS = 5000;

export function sharedLive<T>(query: () => Promise<T>): (enabled?: boolean) => T | undefined {
  let value: T | undefined;
  let sub: { unsubscribe(): void } | null = null;
  const listeners = new Set<() => void>();
  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    sub ??= liveQuery(query).subscribe({ next: (v) => { value = v; listeners.forEach((l) => l()); }, error: () => {} });
    return () => {
      listeners.delete(cb);
      if (listeners.size === 0) setTimeout(() => { if (listeners.size === 0) { sub?.unsubscribe(); sub = null; value = undefined; } }, KEEP_MS);
    };
  };
  return (enabled = true) => useSyncExternalStore(enabled ? subscribe : NOTHING, () => (enabled ? value : undefined));
}

// Keep the screen on during a workout, using the browser's Wake Lock API. Fails silently where it is not supported.

interface Sentinel {
  release: () => Promise<void>;
  addEventListener?: (type: 'release', cb: () => void) => void;
}
interface NavigatorLike {
  wakeLock?: { request: (type: 'screen') => Promise<Sentinel> };
}

/** The browser drops the lock when the tab is hidden, so `acquire` is safe to call again when it becomes visible. */
export function createWakeLock(getNavigator: () => NavigatorLike | undefined, isVisible: () => boolean) {
  let sentinel: Sentinel | undefined;
  let pending = false;
  return {
    get held() {
      return sentinel !== undefined;
    },
    async acquire(): Promise<void> {
      const api = getNavigator()?.wakeLock;
      if (!api || sentinel || pending || !isVisible()) return;
      pending = true;
      try {
        const s = await api.request('screen');
        s.addEventListener?.('release', () => {
          if (sentinel === s) sentinel = undefined;
        });
        sentinel = s;
      } catch {
        /* not allowed, battery saver, unsupported: nothing to do */
      } finally {
        pending = false;
      }
    },
    async release(): Promise<void> {
      const s = sentinel;
      sentinel = undefined;
      try {
        await s?.release();
      } catch {
        /* already released */
      }
    },
  };
}

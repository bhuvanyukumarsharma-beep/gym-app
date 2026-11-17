import { describe, expect, it } from 'vitest';
import { createWakeLock } from '@/state/wakeLock';

function fake(opts: { visible?: boolean; fail?: boolean; supported?: boolean } = {}) {
  const log = { requests: 0, releases: 0 };
  let onRelease: (() => void) | undefined;
  const nav = opts.supported === false ? {} : {
    wakeLock: {
      request: async () => {
        log.requests++;
        if (opts.fail) throw new Error('NotAllowedError');
        return {
          release: async () => { log.releases++; },
          addEventListener: (_: string, cb: () => void) => { onRelease = cb; },
        };
      },
    },
  };
  let visible = opts.visible ?? true;
  const lock = createWakeLock(() => nav, () => visible);
  return { lock, log, setVisible: (v: boolean) => { visible = v; }, systemReleases: () => onRelease?.() };
}

describe('wake lock', () => {
  it('asks for the screen lock once while it is held', async () => {
    const { lock, log } = fake();
    await lock.acquire();
    await lock.acquire();
    expect(log.requests).toBe(1);
    expect(lock.held).toBe(true);
  });
  it('asks again after the system releases it (the tab was hidden)', async () => {
    const { lock, log, systemReleases } = fake();
    await lock.acquire();
    systemReleases();
    expect(lock.held).toBe(false);
    await lock.acquire();
    expect(log.requests).toBe(2);
  });
  it('does not ask while the page is hidden', async () => {
    const { lock, log } = fake({ visible: false });
    await lock.acquire();
    expect(log.requests).toBe(0);
  });
  it('releases when you leave', async () => {
    const { lock, log } = fake();
    await lock.acquire();
    await lock.release();
    expect(log.releases).toBe(1);
    expect(lock.held).toBe(false);
  });
  it('fails silently when the browser says no or has no wake lock', async () => {
    await expect(fake({ fail: true }).lock.acquire()).resolves.toBeUndefined();
    const none = fake({ supported: false });
    await expect(none.lock.acquire()).resolves.toBeUndefined();
    expect(none.lock.held).toBe(false);
    await expect(none.lock.release()).resolves.toBeUndefined();
  });
});

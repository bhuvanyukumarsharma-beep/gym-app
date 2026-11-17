import { create } from 'zustand';
import { registerSW } from 'virtual:pwa-register';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  /** A new version of the app is downloaded and waiting. */
  needRefresh: boolean;
  /** Applies the waiting version and reloads. Null until the service worker has registered. */
  reload: (() => Promise<void>) | null;
  /** The browser's install prompt, kept until you use it. */
  installEvent: InstallEvent | null;
  installed: boolean;
}

export const usePwa = create<PwaState>(() => ({ needRefresh: false, reload: null, installEvent: null, installed: false }));

let started = false;

/** Called once at start-up: watches for a new version (shown as a card, never applied by itself) and for the install prompt. */
export function startPwa(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  try {
    const update = registerSW({
      immediate: true,
      onNeedRefresh: () => usePwa.setState({ needRefresh: true }),
    });
    usePwa.setState({ reload: () => update(true) });
  } catch {
    // no service worker here (private window, old browser): the app still works
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    usePwa.setState({ installEvent: e as InstallEvent });
  });
  window.addEventListener('appinstalled', () => usePwa.setState({ installEvent: null, installed: true }));
}

export const isStandalone = (): boolean =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true);

// Small pure decisions for the install card and the update prompt, so they can be tested without a browser.

export type InstallCardMode = 'prompt' | 'ios' | null;

/**
 * Which install card to show on Home. `prompt` is the browser's own install button (Chrome, Edge, Android); `ios` is the
 * Share → Add to Home Screen hint, since iOS has no install event. Never once installed or dismissed.
 */
export function installCardMode(p: { hasPrompt: boolean; ios: boolean; standalone: boolean; dismissed: boolean }): InstallCardMode {
  if (p.standalone || p.dismissed) return null;
  if (p.hasPrompt) return 'prompt';
  return p.ios ? 'ios' : null;
}

export const isIosUserAgent = (ua: string, maxTouchPoints = 0): boolean => /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);

export type UpdateAction = 'hidden' | 'reload' | 'finish-first';

/** The update card: hidden until a new version is ready; never offers a reload while a workout is open. */
export function updateAction(p: { needRefresh: boolean; workoutOpen: boolean }): UpdateAction {
  if (!p.needRefresh) return 'hidden';
  return p.workoutOpen ? 'finish-first' : 'reload';
}

/** The rest timer length you can choose (seconds). */
export const REST_DEFAULT_SECONDS = 120;
export const REST_MIN_SECONDS = 60;
export const REST_MAX_SECONDS = 300;
export const REST_STEP_SECONDS = 15;

export const clampRest = (s: number): number => Math.min(REST_MAX_SECONDS, Math.max(REST_MIN_SECONDS, Math.round(s)));

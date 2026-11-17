import { useState } from 'react';
import { useActiveSession, useSettings } from '@/data/hooks';
import { repo } from '@/data/repo';
import { installCardMode, isIosUserAgent, updateAction } from '@/domain/pwa';
import { isoDateTimeLocal } from '@/domain/time';
import { isStandalone, usePwa } from '@/state/pwa';

/** "New version ready — Reload". Never applied by itself, and never offered while a workout is open. */
export function UpdateCard() {
  const needRefresh = usePwa((s) => s.needRefresh);
  const reload = usePwa((s) => s.reload);
  const { session } = useActiveSession();
  const action = updateAction({ needRefresh, workoutOpen: !!session });
  if (action === 'hidden') return null;
  return (
    <div data-testid="update-card" className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-ink p-3 pl-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">New version ready</p>
        <p className="text-[13px] text-muted">{action === 'reload' ? 'Reload to use it. Your workouts stay as they are.' : 'Finish your workout first, then reload.'}</p>
      </div>
      {action === 'reload' && reload && <button onClick={() => void reload()} className="h-12 shrink-0 rounded-xl bg-btn px-5 font-bold text-on-btn">Reload</button>}
    </div>
  );
}

/** Install the app (Chrome, Edge, Android) or, on an iPhone, the Share → Add to Home Screen hint. Hidden for good once dismissed. */
export function InstallCard() {
  const settings = useSettings();
  const installEvent = usePwa((s) => s.installEvent);
  const [hidden, setHidden] = useState(false);
  const mode = installCardMode({
    hasPrompt: installEvent != null,
    ios: isIosUserAgent(navigator.userAgent, navigator.maxTouchPoints),
    standalone: isStandalone(),
    dismissed: hidden || settings.installDismissedAt != null,
  });
  if (!mode) return null;
  const dismiss = () => {
    setHidden(true);
    void repo.saveSettings({ installDismissedAt: isoDateTimeLocal(new Date()) });
  };
  return (
    <div data-testid="install-card" className="mt-3 flex items-center gap-3 rounded-2xl border border-line p-3 pl-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install Gym App on your phone</p>
        <p className="text-[13px] text-muted">
          {mode === 'ios' ? 'Tap the Share button, then Add to Home Screen. It opens full-screen and the phone is less likely to clear its data.' : 'Full-screen use, and the phone is less likely to clear its data.'}
        </p>
      </div>
      {mode === 'prompt' && (
        <button
          onClick={() => {
            void installEvent?.prompt();
            dismiss();
          }}
          className="h-12 shrink-0 rounded-xl bg-btn px-4 font-bold text-on-btn"
        >
          Install
        </button>
      )}
      <button onClick={dismiss} aria-label="Hide the install card" className="grid size-12 shrink-0 place-items-center rounded-full text-[20px] text-muted"><span aria-hidden>✕</span></button>
    </div>
  );
}

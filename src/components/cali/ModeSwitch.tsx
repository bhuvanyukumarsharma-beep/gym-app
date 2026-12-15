import { repo } from '@/data/repo';

/** Gym · Calisthenics at the top of Home when the training mode is Both (spec 2.1). The choice is remembered. */
export function ModeSwitch({ current }: { current: 'gym' | 'cali' }) {
  const opt = (mode: 'gym' | 'cali', label: string) => (
    <button
      role="radio"
      aria-checked={current === mode}
      onClick={() => current !== mode && void repo.saveSettings({ homeMode: mode })}
      className={`h-11 flex-1 rounded-full text-[15px] font-semibold ${current === mode ? 'bg-btn text-on-btn' : 'text-muted'}`}
    >
      {label}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Home shows" data-testid="mode-switch" className="mt-3 flex gap-1 rounded-full border border-line bg-surface p-1">
      {opt('gym', 'Gym')}
      {opt('cali', 'Calisthenics')}
    </div>
  );
}

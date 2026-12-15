import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { IconChevron } from '@/components/ui/Icons';
import { useSettings } from '@/data/hooks';
import { repo } from '@/data/repo';
import { trainingModePatch } from '@/domain/cali/mode';
import type { TrainingMode } from '@/types';

const MODES: { id: TrainingMode; label: string; what: string }[] = [
  { id: 'gym', label: 'Gym', what: 'Home shows your gym days.' },
  { id: 'both', label: 'Both', what: 'Home has a Gym · Calisthenics switch at the top.' },
  { id: 'cali', label: 'Calisthenics', what: 'Home shows calisthenics.' },
];

/** Settings → Training mode (spec 17.1), and the calisthenics settings once calisthenics is on. Changing it never changes data. */
export function TrainingModeSection() {
  const settings = useSettings();
  const mode = settings.trainingMode;
  const ref = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#training-mode') ref.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <section id="training-mode" ref={ref} className="scroll-mt-20">
      <h2 className="mb-2 font-display text-[20px] font-bold">Training mode</h2>
      <div role="radiogroup" aria-label="Training mode" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => mode !== m.id && void repo.saveSettings(trainingModePatch(m.id))}
            className={`h-11 rounded-xl text-[14px] font-semibold ${mode === m.id ? 'bg-btn text-on-btn' : ''}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[13px] text-muted">
        {mode ? MODES.find((m) => m.id === mode)!.what : 'Choose what Home shows.'} Your workouts and history stay the same whichever you choose.
      </p>
      {(mode === 'cali' || mode === 'both') && (
        <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface">
          <Link to="/settings/kit" className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
            <span>
              <span className="block font-semibold">My equipment</span>
              <span className="block text-[13px] text-muted">What you can train with: bars, rings, bands, weight</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
          <Link to="/settings/calisthenics" className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
            <span>
              <span className="block font-semibold">Calisthenics settings</span>
              <span className="block text-[13px] text-muted">Hold timer, sounds, advanced skills, glossary</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
        </div>
      )}
    </section>
  );
}

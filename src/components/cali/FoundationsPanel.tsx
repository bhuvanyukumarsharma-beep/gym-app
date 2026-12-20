import { useState } from 'react';
import { useSettings } from '@/data/hooks';
import { repo } from '@/data/repo';
import { TEST_BY_ID } from '@/data/caliSeed';
import { exercisePhrase } from '@/domain/cali/format';
import { foundationHow, type PrereqStatus } from '@/domain/cali/safety';
import type { Exercise, Ladder, PrereqOverrides } from '@/types';

interface Props {
  ladder: Ladder;
  prereqs: PrereqStatus[];
  /** Some step is locked because a foundation is missing. */
  locked: boolean;
  overrides: PrereqOverrides;
  exercises: ReadonlyMap<string, Exercise>;
}

/** "Before you start" on a ladder page (LOGIC 4.8, 12.4): what to manage first, how to get there, and a way to open it anyway. */
export function FoundationsPanel({ ladder, prereqs, locked, overrides, exercises }: Props) {
  const [busy, setBusy] = useState(false);
  const showAdvanced = useSettings().cali?.showAdvanced ?? false;
  const missing = prereqs.some((p) => !p.met);
  const phrase = (id: string) => exercisePhrase(exercises.get(id) ?? ({ name: id, measure: 'reps' } as Exercise));
  const partly = prereqs.some((p) => p.prerequisite.fromStep);
  const open = async () => {
    setBusy(true);
    await repo.cali.setPrereqOverride(ladder.id);
    setBusy(false);
  };
  return (
    <section className="mt-6 px-4" data-testid="prereqs" data-locked={locked}>
      <h2 className="mb-2 font-display text-[22px] font-bold">Before you start</h2>
      <div className="rounded-2xl bg-surface p-3">
        <ul className="space-y-3 text-[15px]">
          {prereqs.map((p) => (
            <li key={p.prerequisite.label} className="flex items-baseline gap-2">
              <span aria-hidden className={p.met ? 'text-ok' : 'text-muted'}>{p.met ? '✓' : '○'}</span>
              <span className="min-w-0">
                {p.prerequisite.label}{p.prerequisite.fromStep ? ` (from ${phrase(p.prerequisite.fromStep)})` : ''}<span className="text-muted"> · {p.met ? 'met' : 'not yet'}</span>
                {!p.met && <span className="block text-[13px] text-muted">{foundationHow(p.prerequisite, TEST_BY_ID, phrase)}</span>}
              </span>
            </li>
          ))}
        </ul>
        {missing && ladder.advanced && <p className="mt-3 text-[14px]">These skills load the elbows, wrists and shoulders hard, and tendons adapt slower than muscles. The base makes them safer.</p>}
        {locked && (
          <>
            <p className="mt-3 text-[14px] text-muted">{partly ? 'The harder steps open by themselves once you meet this.' : 'The ladder opens by itself once you meet these.'}</p>
            <button onClick={() => void open()} disabled={busy} className="mt-3 h-12 w-full rounded-xl border border-line text-[15px] font-semibold">I understand, show it anyway</button>
          </>
        )}
        {missing && !locked && (overrides[ladder.id] || showAdvanced) && (
          <p className="mt-3 text-[14px] text-muted">{overrides[ladder.id] ? 'You chose to see this ladder anyway.' : 'It shows because Show advanced skills is on. Your plan still builds the base first.'}</p>
        )}
      </div>
    </section>
  );
}

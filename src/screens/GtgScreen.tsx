// Greasing the groove setup `/cali/gtg` (calisthenics spec 15.1): which exercise, how many reps a set and how many sets a day.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { PageHeader } from '@/components/PageHeader';
import { IconCheck } from '@/components/ui/Icons';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useGtg, useGtgChoices } from '@/data/caliHooks';
import { repo } from '@/data/repo';
import { CALI_GTG_DEFAULT_SETS, CALI_GTG_MAX_SETS, CALI_GTG_MIN_SETS } from '@/domain/cali/constants';
import { MAX_REPS, MAX_SECONDS } from '@/domain/constants';

/** SPEC 15.1, exactly. */
const HOW = 'Do one easy set every hour or so. Stop well before you struggle. The app can\'t remind you while it\'s closed, so pick moments you\'ll remember: after each bathroom break, every time you pass the bar.';

export function GtgScreen() {
  const nav = useNavigate();
  const saved = useGtg();
  const choices = useGtgChoices();
  const [draft, setDraft] = useState<{ exerciseId?: string; setSize?: number; dailySets?: number }>({});
  /** The whole list, until you pick: then only your exercise, so the numbers are in reach. */
  const [listing, setListing] = useState<boolean | null>(null);
  const header = <PageHeader title="Greasing the groove" back="/settings/calisthenics" day="skill" />;
  if (saved === undefined || choices === undefined) return <>{header}<p className="p-6 text-muted">Loading…</p></>;
  if (choices.length === 0) {
    return (
      <>
        {header}
        <p className="p-6 text-[15px]">None of the exercises for this work with your equipment yet. <Link to="/settings/kit" className="font-semibold underline underline-offset-2">Tick your equipment</Link> first.</p>
      </>
    );
  }

  const savedId = choices.some((c) => c.exercise.id === saved?.exerciseId) ? saved?.exerciseId : undefined;
  const chosen = choices.find((c) => c.exercise.id === (draft.exerciseId ?? savedId)) ?? choices[0];
  const ex = chosen.exercise;
  const size = draft.setSize ?? (savedId === ex.id ? saved!.setSize : chosen.size);
  const daily = draft.dailySets ?? saved?.dailySets ?? CALI_GTG_DEFAULT_SETS;
  const hold = ex.measure === 'time_s';
  const open = listing ?? !savedId;
  const save = async () => {
    await repo.cali.saveGtg({ exerciseId: ex.id, setSize: size, dailySets: daily, on: true });
    nav('/');
  };
  const off = async () => {
    if (saved) await repo.cali.saveGtg({ ...saved, on: false });
    nav('/');
  };
  return (
    <div className="pb-32" data-day="skill" data-testid="gtg-setup">
      {header}
      <div className="space-y-6 px-4 pt-4">
        <p className="text-[15px]">{HOW}</p>
        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Exercise</h2>
          <div role="radiogroup" aria-label="Exercise" className="space-y-2">
            {(open ? choices : [chosen]).map(({ exercise }) => {
              const on = exercise.id === ex.id;
              return (
                <button key={exercise.id} role="radio" aria-checked={on} data-exercise={exercise.id} onClick={() => {
                  setListing(false);
                  if (!on) setDraft((d) => ({ dailySets: d.dailySets, exerciseId: exercise.id }));
                }} className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 bg-surface px-3 py-2 text-left ${on ? 'border-day' : 'border-transparent'}`}>
                  <ExerciseThumb exercise={exercise} width={56} />
                  <span className="min-w-0 flex-1 font-semibold">{exercise.name}</span>
                  {on && <IconCheck size={20} className="shrink-0 text-day" />}
                </button>
              );
            })}
          </div>
          {!open && choices.length > 1 && <button onClick={() => setListing(true)} className="mt-2 h-12 w-full rounded-2xl border border-line text-[15px] font-semibold">Choose another exercise</button>}
        </section>
        <section className="space-y-4">
          <div>
            <NumberStepper label={`${hold ? 'Seconds' : 'Reps'} in each set${ex.unilateral ? ', each side' : ''}`} hint={`Suggested: ${chosen.size}${hold ? ' s' : ''}`} value={size} step={1} integer max={hold ? MAX_SECONDS : MAX_REPS} onChange={(setSize) => setDraft((d) => ({ ...d, setSize }))} />
            <p className="mt-1 text-[13px] text-muted">About half your best set, so every set stays easy.</p>
          </div>
          <NumberStepper label="Sets a day" hint={`${CALI_GTG_MIN_SETS} to ${CALI_GTG_MAX_SETS}`} value={daily} step={1} integer max={CALI_GTG_MAX_SETS} onChange={(dailySets) => setDraft((d) => ({ ...d, dailySets }))} />
        </section>
        <p className="text-[14px] text-muted">These sets show in History, but stay out of your targets, records and workout counts.</p>
        {saved?.on && <button onClick={() => void off()} className="h-12 w-full rounded-2xl border border-line text-[15px] font-semibold">Turn off GTG</button>}
      </div>
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          <button onClick={() => void save()} disabled={size < 1 || daily < CALI_GTG_MIN_SETS} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">{saved?.on ? 'Save' : 'Turn on GTG'}</button>
        </div>
      </div>
    </div>
  );
}

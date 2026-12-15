import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BodyMap } from '@/components/bodymap/BodyMap';
import type { BodyView } from '@/components/bodymap/shapes';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { PageHeader } from '@/components/PageHeader';
import { SetsBar, setsText } from '@/components/progress/SetsBar';
import { useExercises, usePainAt, usePersonalWeights, useProgressInputs, useRegions } from '@/data/hooks';
import { repo } from '@/data/repo';
import { MUSCLE_BY_ID } from '@/data/seed';
import { GROUP_LABEL } from '@/domain/constants';
import { formatDateShort } from '@/domain/format';
import { weekWindow, weeklySetsByMuscle } from '@/domain/heat';
import { exercisesForMuscle } from '@/domain/muscle';
import { isoDateLocal } from '@/domain/time';
import type { MuscleId } from '@/types';

const SEVERITY = ['Mild', 'Moderate', 'Sharp'];

/** One muscle: where it is, which exercises train it, and your pain history there (spec 3.7). */
export function MuscleScreen() {
  const { id } = useParams();
  const regions = useRegions();
  const region = id ? regions.find((r) => r.id === id) ?? MUSCLE_BY_ID.get(id) : undefined;
  const { visible, gymVisible } = useExercises();
  const lifts = useLiveQuery(() => repo.liftSummaries(new Date()), []);
  const pain = usePainAt(id);
  const inputs = useProgressInputs();
  const personal = usePersonalWeights(inputs);
  const [view, setView] = useState<BodyView>(region?.view === 'back' ? 'back' : 'front');

  const lastDone = useMemo(() => new Map((lifts ?? []).map((l) => [l.exerciseId, l.lastDate])), [lifts]);
  // The list of exercises is the gym library; weekly sets below count every exercise, calisthenics included.
  const rows = useMemo(() => (region ? exercisesForMuscle(region.id, gymVisible, lastDone) : []), [region, gymVisible, lastDone]);

  const weekly = useMemo(() => {
    if (!inputs || !region) return null;
    const today = isoDateLocal(new Date());
    const by = new Map(visible.map((e) => [e.id, e]));
    const now = weeklySetsByMuscle(inputs.stats, by, weekWindow('this', today), personal)[region.id as MuscleId] ?? 0;
    const prev = weeklySetsByMuscle(inputs.stats, by, weekWindow('last', today), personal)[region.id as MuscleId] ?? 0;
    return { now, prev };
  }, [inputs, region, visible, personal]);

  if (!region) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">That muscle is not in the list.</p>
        <Link to="/progress" className="mt-4 inline-block font-semibold underline">Back to progress</Link>
      </div>
    );
  }
  const primary = rows.filter((r) => r.role === 'primary');
  const secondary = rows.filter((r) => r.role === 'secondary');
  const section = (title: string, list: typeof rows) =>
    list.length > 0 && (
      <section className="mt-6 px-4">
        <h2 className="mb-2 font-display text-[22px] font-bold">{title}</h2>
        <ul className="space-y-2">
          {list.map((r) => (
            <li key={r.exercise.id} data-day={r.exercise.day}>
              <Link to={`/progress/exercise/${r.exercise.id}`} className="flex w-full items-center gap-3 rounded-2xl bg-surface p-3 text-left">
                <ExerciseThumb exercise={r.exercise} width={56} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{r.exercise.name}</p>
                  <p className="text-[13px] text-muted">{r.lastDone ? `Last done ${formatDateShort(r.lastDone)}` : 'Not logged yet'}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="pb-10">
      <PageHeader title={region.label} back="/progress" subtitle={GROUP_LABEL[region.group] ?? region.group} />
      <section className="px-4 pt-4">
        {region.view === 'both' && (
          <div role="tablist" aria-label="View" className="mb-2 flex gap-1 rounded-2xl bg-raised p-1">
            {(['front', 'back'] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`h-12 flex-1 rounded-xl text-[15px] font-semibold ${view === v ? 'bg-btn text-on-btn' : 'text-muted'}`}>{v === 'front' ? 'Front' : 'Back'}</button>
            ))}
          </div>
        )}
        <BodyMap view={region.view === 'both' ? view : region.view} mode="display" expected={{ primary: [region.id as MuscleId], secondary: [] }} />
        {weekly && (
          <div className="mt-3 rounded-2xl bg-surface p-3" data-testid="muscle-week">
            <p className="flex items-baseline justify-between gap-2 text-[15px]">
              <span className="font-semibold">This week</span>
              <span className="text-[13px] text-muted">{setsText(weekly.now, region.targetMin, region.targetMax)}</span>
            </p>
            <div className="mt-1.5"><SetsBar sets={weekly.now} min={region.targetMin} max={region.targetMax} scale={Math.max(24, region.targetMax, weekly.now)} /></div>
            <p className="mt-2 text-[13px] text-muted">
              <span aria-hidden>{weekly.now > weekly.prev ? '↑' : weekly.now < weekly.prev ? '↓' : '→'} </span>
              {weekly.now > weekly.prev ? 'Up' : weekly.now < weekly.prev ? 'Down' : 'Same'} on last week ({Math.round(weekly.prev * 10) / 10} {weekly.prev === 1 ? 'set' : 'sets'}). Weeks run Monday to Sunday, so early in the week this reads low.
            </p>
          </div>
        )}
      </section>

      {section('Main exercises', primary)}
      {section('Also trains it', secondary)}

      <section className="mt-6 px-4">
        <h2 className="mb-2 font-display text-[22px] font-bold">Pain history</h2>
        {pain.length === 0 ? (
          <p className="text-[15px] text-muted">No pain marked here.</p>
        ) : (
          <ul className="space-y-1.5">
            {pain.map((m) => (
              <li key={m.id} className="rounded-xl bg-surface px-3 py-2 text-[15px]">
                <span className="font-semibold">{formatDateShort(m.createdAt.slice(0, 10))}</span> · {SEVERITY[m.severity - 1]}
                {m.side && m.side !== 'both' ? ` · ${m.side === 'l' ? 'left' : 'right'}` : ''}
                {m.note ? ` · ${m.note}` : ''}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[13px] text-muted">Pain marked on a joint (knee, shoulder and so on) is kept with the joint, not the muscle.</p>
      </section>
    </div>
  );
}

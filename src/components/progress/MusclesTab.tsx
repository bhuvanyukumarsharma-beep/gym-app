import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BodyMap } from '@/components/bodymap/BodyMap';
import type { BodyView } from '@/components/bodymap/shapes';
import { SetsBar, setsText } from './SetsBar';
import { useExercises, usePersonalWeights, useProgressInputs, useRegions } from '@/data/hooks';
import { MUSCLE_BY_ID } from '@/data/seed';
import { heatTap, type HeatLevel } from '@/domain/bodymap';
import { GROUP_LABEL } from '@/domain/constants';
import { HEAT_WEEKS, heatLevels, weekWindow, weeklySetsByMuscle, type HeatMode, type HeatWeek } from '@/domain/heat';
import { isoDateLocal } from '@/domain/time';
import type { MuscleId } from '@/types';

const MODES: { key: HeatMode; label: string }[] = [
  { key: 'volume', label: 'Volume' },
  { key: 'felt', label: 'Felt' },
  { key: 'pain', label: 'Pain' },
];

const LEGEND: Record<HeatMode, string[]> = {
  volume: ['No sets', 'Below target', 'In target', 'Above target'],
  felt: ['Never felt', 'Felt in under 25%', 'Felt in 25–60%', 'Felt in over 60%'],
  pain: ['No marks', '1 mark', '2 marks', '3 or more (dashed outline: recurring)'],
};

const NOTE: Record<HeatMode, string> = {
  volume: 'Effective sets: 1 for each set on a main muscle, ½ on a helping muscle.',
  felt: 'How often you marked it felt, over the workouts that trained it in the last 4 weeks.',
  pain: 'Pain marks on this muscle in the last 4 weeks. Joint marks are on the joint, not here.',
};

/** The body in heat map colours with a Volume / Felt / Pain switch and the 23 regions listed under it (spec 4.3). */
export function MusclesTab() {
  const data = useProgressInputs();
  const { byId } = useExercises();
  const nav = useNavigate();
  const regions = useRegions();
  const personal = usePersonalWeights(data);
  const [mode, setMode] = useState<HeatMode>('volume');
  const [week, setWeek] = useState<HeatWeek>('this');
  const [view, setView] = useState<BodyView>('front');
  const [tapped, setTapped] = useState<MuscleId | null>(null);
  const today = isoDateLocal(new Date());

  const levels = useMemo<Partial<Record<MuscleId, HeatLevel>>>(
    () => (data ? heatLevels(mode, { regions, exById: byId, stats: data.stats, felt: data.felt, pain: data.pain, today, week, personal }) : {}),
    [data, byId, mode, week, today, regions, personal],
  );
  const sets = useMemo(() => (data ? weeklySetsByMuscle(data.stats, byId, weekWindow(week, today), personal) : {}), [data, byId, week, today]);
  const scale = useMemo(() => Math.max(24, ...regions.map((r) => Math.max(r.targetMax, sets[r.id] ?? 0))), [sets]);

  const onTap = (id: MuscleId) => {
    if (heatTap(tapped, id) === 'open-muscle') nav(`/muscle/${id}`);
    else setTapped(id);
  };
  const label = tapped ? MUSCLE_BY_ID.get(tapped) : undefined;
  const levelWord = (l: HeatLevel | undefined) => LEGEND[mode][l ?? 0];

  if (!data) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;

  const groups = Object.keys(GROUP_LABEL).map((g) => ({ key: g, rows: regions.filter((r) => r.group === g) }));

  return (
    <div className="pb-6">
      <div className="px-4 pt-3">
        <div role="radiogroup" aria-label="Heat map" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">
          {MODES.map((m) => (
            <button key={m.key} role="radio" aria-checked={mode === m.key} onClick={() => setMode(m.key)} className={`h-12 rounded-xl text-[15px] font-semibold ${mode === m.key ? 'bg-btn text-on-btn' : ''}`}>{m.label}</button>
          ))}
        </div>

        {mode === 'volume' ? (
          <div className="scroll-x mt-2">
            <div role="radiogroup" aria-label="Which week" className="flex gap-2">
              {HEAT_WEEKS.map((w) => (
                <button key={w.key} role="radio" aria-checked={week === w.key} onClick={() => setWeek(w.key)} className={`h-12 shrink-0 rounded-full border px-5 text-[15px] font-semibold ${week === w.key ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>{w.label}</button>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[13px] text-muted">Last 4 weeks.</p>
        )}

        <div role="tablist" aria-label="View" className="mt-2 flex gap-1 rounded-2xl bg-raised p-1">
          {(['front', 'back'] as const).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`h-12 flex-1 rounded-xl text-[15px] font-semibold ${view === v ? 'bg-btn text-on-btn' : 'text-muted'}`}>{v === 'front' ? 'Front' : 'Back'}</button>
          ))}
        </div>

        <BodyMap view={view} mode="heatmap" heat={levels} recurring={mode === 'pain' ? Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, v === 3])) : undefined} highlight={tapped} onMuscleTap={onTap} className="mt-2" />

        <div className="mt-1 min-h-[52px] text-center" role="status">
          {label ? (
            <p className="text-[15px]">
              <strong>{label.label}</strong> · {levelWord(levels[label.id as MuscleId])} · {setsText(sets[label.id as MuscleId] ?? 0, label.targetMin, label.targetMax)}
              <span className="block text-[13px] text-muted">Tap it again to open it.</span>
            </p>
          ) : (
            <p className="text-[13px] text-muted">Tap a muscle to see its numbers.</p>
          )}
        </div>

        <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5" aria-label="Colour key">
          {LEGEND[mode].map((t, i) => (
            <li key={t} className="flex items-center gap-2 text-[13px]">
              <span className="size-4 shrink-0 rounded" style={{ background: `var(--heat-${i})` }} aria-hidden />
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-muted">{NOTE[mode]}</p>
      </div>

      {data.stats.length === 0 && <p className="mx-4 mt-4 rounded-2xl bg-surface p-4 text-[15px] text-muted">No finished workouts yet. Log and finish a workout and your muscles will colour in here.</p>}

      <div className="mt-5 space-y-5 px-4">
        {groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-1.5 font-display text-[20px] font-bold">{GROUP_LABEL[g.key]}</h2>
            <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
              {g.rows.map((r) => (
                <li key={r.id} className="border-b border-line last:border-b-0">
                  <Link to={`/muscle/${r.id}`} className="block min-h-12 px-3 py-2">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-semibold">{r.label}</span>
                      <span className="text-[13px] text-muted">{setsText(sets[r.id] ?? 0, r.targetMin, r.targetMax)}</span>
                    </span>
                    <span className="mt-1.5 block"><SetsBar sets={sets[r.id] ?? 0} min={r.targetMin} max={r.targetMax} scale={scale} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

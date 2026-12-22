import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CaliExerciseSections } from '@/components/progress/CaliExercise';
import { KindChips, kindQuery, useKind } from '@/components/progress/KindChips';
import { ProgressChart, type ChartMode } from '@/components/charts/ProgressChart';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { PageHeader } from '@/components/PageHeader';
import { FeelSection, PainHistorySection, RecentSection, RecordsSection, RepRecordsSection } from '@/components/progress/DetailSections';
import { IconInfo } from '@/components/ui/Icons';
import { SuggestionCard } from '@/components/SuggestionCard';
import { TargetCard } from '@/components/TargetCard';
import { useCaliInProgress, useCaliProgress } from '@/data/caliHooks';
import { useEntrySets, useExerciseProgress, useExercises, useFormNote, useMachineNote, useProgressInputs, useSuggestions, useTarget } from '@/data/hooks';
import { caliEntryIds, recentWork, statsOfKind } from '@/domain/cali/progress';
import { exerciseSuggestions } from '@/domain/rules/engine';
import { DEFAULT_RANGE, RANGES, deloadSpans, inRange, metricFor, records, sessionPoints, type RangeKey } from '@/domain/chart';
import { DAY_LABEL } from '@/domain/constants';
import { isGymExercise } from '@/domain/exercises';
import { personalFelt } from '@/domain/felt';
import { formatDateWeekday, formatSetsCompact } from '@/domain/format';
import { isoDateLocal } from '@/domain/time';

const UNIT = { e1rm: 'kg', reps: 'reps', seconds: 's', metres: 'm' } as const;
const METRIC_TITLE = { e1rm: 'Estimated 1RM', reps: 'Best reps', seconds: 'Best time', metres: 'Best distance' } as const;

/**
 * One exercise: the progress line, records, recent sessions, how it feels, pain and notes (spec 4.2). One you have done in a calisthenics
 * workout shows its ladder, clean bests and records instead (calisthenics spec 16.2); done in both, the chips choose.
 */
export function ExerciseDetailScreen() {
  const { id } = useParams();
  const { byId, ready } = useExercises();
  const exercise = id ? byId.get(id) : undefined;
  const raw = useExerciseProgress(id);
  const on = useCaliInProgress();
  const hasCali = on === true && !!exercise?.cali;
  const inputs = useProgressInputs();
  const caliData = useCaliProgress(on === undefined ? undefined : hasCali);
  const caliEntries = useMemo(() => (hasCali && inputs ? caliEntryIds(inputs) : new Set<string>()), [hasCali, inputs]);
  const { kind, chips, setKind } = useKind(hasCali, raw?.stats.map((s) => ({ day: caliEntries.has(s.entryId) ? 'cali' : 'other' })));
  // Under Gym only the gym workouts count; without the chips the page shows everything, as it always has.
  const data = useMemo(() => {
    if (!raw || kind === 'all') return raw;
    const recent = caliData && id ? recentWork(caliData.ctx.history, id, kind, 10) : raw.recent;
    return { ...raw, stats: statsOfKind(raw.stats, caliEntries, kind), recent };
  }, [raw, kind, caliData, caliEntries, id]);
  const machine = useMachineNote(id);
  const form = useFormNote(id);
  const [range, setRange] = useState<RangeKey>(DEFAULT_RANGE);
  const [mode, setMode] = useState<ChartMode>('strength');
  const [selected, setSelected] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  const selectedSets = useEntrySets(selected);
  const suggestions = useSuggestions();
  const target = useTarget(exercise, { today: isoDateLocal(new Date()) });

  const today = isoDateLocal(new Date());
  const points = useMemo(() => (data && exercise ? sessionPoints(data.stats, new Set(data.deloads)) : []), [data, exercise]);
  const shown = useMemo(() => inRange(points, range, today), [points, range, today]);
  const spans = useMemo(() => deloadSpans(data?.deloads ?? []), [data]);
  const recs = useMemo(() => records(data?.stats ?? []), [data]);

  if (ready && !exercise) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">That exercise is not in the library.</p>
        <Link to="/progress/exercises" className="mt-4 inline-block font-semibold underline">Back to progress</Link>
      </div>
    );
  }
  if (!exercise || !data || on === undefined || (hasCali && !inputs)) return null;
  const asCali = hasCali && kind !== 'gym' && (data.stats.some((s) => caliEntries.has(s.entryId)) || !isGymExercise(exercise));

  const metric = metricFor(exercise, data.stats);
  const picked = selected ? shown.find((p) => p.entryId === selected) : undefined;
  const hasHistory = data.stats.length > 0;

  return (
    <div className="pb-10" data-day={exercise.day}>
      <PageHeader
        title={exercise.name}
        wrap={exercise.discipline === 'cali'}
        back={`/progress/exercises${kindQuery(kind)}`}
        subtitle={`${DAY_LABEL[exercise.day]} day`}
        right={<button onClick={() => setInfo(true)} aria-label={`About ${exercise.name}`} className="grid size-11 place-items-center rounded-full text-muted"><IconInfo /></button>}
      />

      <div className="space-y-6 px-4 pt-4">
        <section className="flex items-center gap-3">
          <ExerciseThumb exercise={exercise} width={72} />
          <p className="min-w-0 flex-1 text-[15px]">{exercise.cue}</p>
        </section>
        {exerciseSuggestions(suggestions, exercise.id, today).map((x) => <SuggestionCard key={x.id} suggestion={x} />)}
        {chips && <KindChips kind={kind} onChange={(k) => { setKind(k); setSelected(null); }} />}
        {asCali && <CaliExerciseSections exercise={exercise} stats={data.stats} caliEntries={caliEntries} deloads={data.deloads} data={caliData ?? null} kind={kind} today={today} />}
        {!asCali && <TargetCard result={target.result} exerciseName={exercise.name} />}

        {!asCali && <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-display text-[22px] font-bold">{mode === 'volume' ? 'Volume per session' : METRIC_TITLE[metric]}</h2>
            <div role="radiogroup" aria-label="Chart" className="flex gap-1 rounded-xl bg-raised p-1">
              {([['strength', metric === 'e1rm' ? 'Strength' : 'Best'], ['volume', 'Volume']] as const).map(([m, label]) => (
                <button key={m} role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setSelected(null); }} className={`h-12 rounded-lg px-3 text-[14px] font-semibold ${mode === m ? 'bg-btn text-on-btn' : 'text-muted'}`}>{label}</button>
              ))}
            </div>
          </div>
          <div className="scroll-x mb-2">
            <div role="radiogroup" aria-label="Range" className="flex gap-2">
              {RANGES.map((r) => (
                <button key={r.key} role="radio" aria-checked={range === r.key} onClick={() => { setRange(r.key); setSelected(null); }} className={`h-12 shrink-0 rounded-full border px-4 text-[14px] font-semibold ${range === r.key ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>{r.label}</button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-surface p-2">
            <ProgressChart points={shown} metric={metric} mode={mode} unit={UNIT[metric]} deloads={spans} selected={selected} onSelect={setSelected} />
          </div>
          {hasHistory && shown.length < 2 && points.length >= 2 && <p className="mt-2 text-[14px] text-muted">Fewer than 2 workouts in this range. Try a longer one.</p>}
          {picked && (
            <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[15px]">
              <span className="font-semibold">{formatDateWeekday(picked.date)}</span> · <span className="num text-[17px]">{formatSetsCompact(selectedSets, exercise)}</span>
              {picked.pr && <span className="ml-2 text-[13px] font-semibold text-ok">New best</span>}
              {picked.deload && <span className="ml-2 text-[13px] text-muted">Deload week</span>}
            </p>
          )}
          {spans.length > 0 && mode === 'strength' && <p className="mt-1 text-[12px] text-muted">Shaded: deload weeks. Star: a new best.</p>}
        </section>}

        {!asCali && <RecordsSection records={recs} exercise={exercise} />}
        {!asCali && <RepRecordsSection stats={data.stats} />}
        {!asCali && <RecentSection recent={data.recent} exercise={exercise} />}
        <FeelSection exercise={exercise} personal={personalFelt(data.felt)} count={data.felt.length} />
        <PainHistorySection marks={data.pain} />

        {(machine || form) && (
          <section>
            <h2 className="mb-2 font-display text-[22px] font-bold">Your notes</h2>
            {machine && <p className="mb-1.5 rounded-xl bg-surface px-3 py-2 text-[15px]"><span className="font-semibold">Machine: </span>{machine}</p>}
            {form && <p className="rounded-xl bg-surface px-3 py-2 text-[15px]"><span className="font-semibold">Form: </span>{form}</p>}
          </section>
        )}
      </div>
      <ExerciseInfoSheet exercise={exercise} open={info} onClose={() => setInfo(false)} />
    </div>
  );
}

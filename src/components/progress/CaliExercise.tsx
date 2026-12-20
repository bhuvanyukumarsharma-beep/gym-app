import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { caliRecordTiles } from './CaliRecords';
import { ladderChart, useChartModule } from '@/components/charts/chartModules';
import { ProgressChart } from '@/components/charts/ProgressChart';
import { useKit } from '@/data/caliHooks';
import type { CaliProgress } from '@/data/caliRepo';
import { LADDERS } from '@/data/caliSeed';
import { useEntrySets } from '@/data/hooks';
import { caliSetsText } from '@/domain/cali/format';
import { placesOf } from '@/domain/cali/ladderView';
import { bandKeyText, caliPoints, caliRecords, gtgPoints, recentWork, type RecentWork } from '@/domain/cali/progress';
import type { HistoryKind } from '@/domain/cali/summary';
import { DEFAULT_RANGE, RANGES, deloadSpans, inRange, type RangeKey } from '@/domain/chart';
import { formatDateShort, formatDateWeekday } from '@/domain/format';
import type { EntryStat, Exercise, IsoDate } from '@/types';

const h2 = 'font-display text-[22px] font-bold';
/** "(1 form broke)" after a workout's sets. */
const brokeText = (n: number) => (n > 0 ? ` (${n} form broke)` : '');

interface Props {
  exercise: Exercise;
  /** The statistics under the chip. */
  stats: EntryStat[];
  caliEntries: ReadonlySet<string>;
  deloads: IsoDate[];
  /** Null while the history loads: the bests and records show first, then the ladder and the recent sessions. */
  data: CaliProgress | null;
  kind: HistoryKind;
  today: IsoDate;
}

/** A calisthenics exercise's page (calisthenics spec 16.2): its ladder first, then clean bests, records and recent workouts. */
export function CaliExerciseSections({ exercise, stats, caliEntries, deloads, data, kind, today }: Props) {
  const [range, setRange] = useState<RangeKey>(DEFAULT_RANGE);
  const hold = exercise.measure === 'time_s';
  const recent = useMemo(() => (data ? recentWork(data.ctx.history, exercise.id, kind, 10) : null), [data, exercise.id, kind]);
  return (
    <>
      <div className="scroll-x">
        <div role="radiogroup" aria-label="Range" className="flex gap-2">
          {RANGES.map((r) => (
            <button key={r.key} role="radio" aria-checked={range === r.key} onClick={() => setRange(r.key)} className={`h-12 shrink-0 rounded-full border px-4 text-[14px] font-semibold ${range === r.key ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>{r.label}</button>
          ))}
        </div>
      </div>
      <LadderSection exercise={exercise} data={data} range={range} today={today} />
      <BestsSection key={kind} {...{ exercise, stats, caliEntries, deloads, data, kind, today }} range={range} hold={hold} />
      <RecordsSections stats={stats} hold={hold} />
      <RecentSection recent={recent} exercise={exercise} />
    </>
  );
}

/** The ladder the exercise is on, as on the ladder's own page. Nothing for an exercise on no ladder. */
function LadderSection({ exercise, data, range, today }: { exercise: Exercise; data: CaliProgress | null; range: RangeKey; today: IsoDate }) {
  const chart = useChartModule(ladderChart);
  const places = placesOf(exercise.id, data?.ladders ?? LADDERS);
  const place = places.find((p) => data?.lines.has(p.ladder.id)) ?? places[0];
  if (!place) return null;
  const { ladder } = place;
  const line = data?.lines.get(ladder.id) ?? [];
  const shown = inRange(line, range, today);
  const st = data?.statuses.get(ladder.id);
  const name = (id: string) => data?.ctx.exercises.get(id)?.name ?? id;
  return (
    <section data-day={ladder.area} data-testid="detail-ladder">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className={h2}>{ladder.name}</h2>
        <Link to={`/cali/ladder/${ladder.id}`} state={{ from: `/progress/exercise/${exercise.id}` }} className="grid h-12 shrink-0 place-items-center rounded-xl border border-line px-4 text-[15px] font-semibold">All steps</Link>
      </div>
      <p className="mb-2 text-[14px] text-muted">
        This is step {place.index + 1} of {ladder.steps.length}.{st?.started ? ` You are on step ${st.workingIdx + 1}, ${Math.round(st.progress * 100)}% of the way to the next.` : ''}
      </p>
      <div className="rounded-2xl bg-surface p-2">
        {chart && data ? <chart.LadderChart points={line.length < 2 ? line : shown} stepNames={ladder.steps.map((s) => name(s.exerciseId))} /> : <div className="h-[240px]" />}
      </div>
      {line.length >= 2 && shown.length < 2 && <p className="mt-2 text-[14px] text-muted">Fewer than 2 workouts in this range. Try a longer one.</p>}
    </section>
  );
}

/** Best clean reps or hold per workout, or the added weight, with greasing the groove as grey dots. */
function BestsSection({ exercise, stats, caliEntries, deloads, data, kind, today, range, hold }: Props & { range: RangeKey; hold: boolean }) {
  const [mode, setMode] = useState<'best' | 'added'>('best');
  const [selected, setSelected] = useState<string | null>(null);
  const sets = useEntrySets(selected);
  const points = useMemo(() => caliPoints(stats, caliEntries, new Set(deloads)), [stats, caliEntries, deloads]);
  const spans = useMemo(() => deloadSpans(deloads), [deloads]);
  const gtg = useMemo(() => (!data || kind === 'gym' ? [] : gtgPoints(data.ctx.history, exercise)), [data, exercise, kind]);
  const hasAdded = points.some((p) => p.addedKg != null);
  const added = mode === 'added' && hasAdded;
  const series = points.flatMap((p) => {
    const value = added ? p.addedKg : p.best;
    return value == null ? [] : [{ entryId: p.entryId, date: p.date, value, topLoadKg: null, volumeKg: 0, pr: p.pr, deload: p.deload }];
  });
  const shown = inRange(series, range, today);
  const dots = added ? [] : inRange(gtg, range, today);
  const picked = selected ? shown.find((p) => p.entryId === selected) : undefined;
  const title = added ? 'Added weight' : hold ? 'Longest clean hold' : 'Best clean reps';
  return (
    <section data-testid="detail-bests">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className={h2}>{title}</h2>
        {hasAdded && (
          <div role="radiogroup" aria-label="Chart" className="flex gap-1 rounded-xl bg-raised p-1">
            {([['best', hold ? 'Hold' : 'Reps'], ['added', 'Weight']] as const).map(([m, label]) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setSelected(null); }} className={`h-12 rounded-lg px-3 text-[14px] font-semibold ${mode === m ? 'bg-btn text-on-btn' : 'text-muted'}`}>{label}</button>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-2xl bg-surface p-2">
        <ProgressChart points={series.length < 2 ? series : shown} metric={hold ? 'seconds' : 'reps'} mode="strength" unit={added ? '+kg' : hold ? 's' : 'reps'} deloads={spans} selected={selected} onSelect={setSelected} practice={dots} />
      </div>
      {series.length >= 2 && shown.length < 2 && <p className="mt-2 text-[14px] text-muted">Fewer than 2 workouts in this range. Try a longer one.</p>}
      {picked && (
        <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[15px]" data-testid="picked-sets">
          <span className="font-semibold">{formatDateWeekday(picked.date)}</span> · <span className="num text-[17px]">{caliSetsText(sets, exercise)}</span>{brokeText(sets.filter((s) => s.type !== 'warmup' && s.formBroke).length)}
          {picked.pr && <span className="ml-2 text-[13px] font-semibold text-ok">New record</span>}
          {picked.deload && <span className="ml-2 text-[13px] text-muted">Deload week</span>}
        </p>
      )}
      {series.length > 0 && (
        <p className="mt-1 text-[12px] text-muted">Sets where the form broke are left out. Star: a new record.{spans.length > 0 ? ' Shaded: deload weeks.' : ''}{dots.length > 0 ? ' Grey dots: greasing the groove.' : ''}</p>
      )}
    </section>
  );
}

/** The bests with their dates, then the best reps with each weight and band. */
function RecordsSections({ stats, hold }: { stats: EntryStat[]; hold: boolean }) {
  const { kit } = useKit();
  const bandLabel = (id: string) => kit.bands.find((b) => b.id === id)?.label ?? id;
  const r = useMemo(() => caliRecords(stats), [stats]);
  return (
    <>
      <section data-testid="detail-records">
        <h2 className={`mb-2 ${h2}`}>Records</h2>
        <div className="grid grid-cols-2 gap-2">
          {caliRecordTiles(r, hold, bandLabel).map((c) => (
            <div key={c.label} className="rounded-xl bg-surface px-3 py-2">
              <p className="text-[12px] text-muted">{c.label}</p>
              <p className="num text-[24px] font-bold leading-tight">{c.value}</p>
              <p className="text-[12px] text-muted">{c.date ? formatDateShort(c.date) : 'Not yet'}</p>
            </div>
          ))}
        </div>
      </section>
      {r.byKey.length > 1 && (
        <section>
          <h2 className={`mb-2 ${h2}`}>Rep records</h2>
          <table className="w-full overflow-hidden rounded-2xl bg-surface text-left text-[15px]">
            <thead>
              <tr className="text-[12px] text-muted"><th className="px-3 py-2 font-semibold">With</th><th className="px-3 py-2 font-semibold">Best reps</th><th className="px-3 py-2 text-right font-semibold">When</th></tr>
            </thead>
            <tbody>
              {r.byKey.map((k) => (
                <tr key={k.key} className="border-t border-line">
                  <td className="px-3 py-2 font-semibold">{bandKeyText(k.key, bandLabel)}</td>
                  <td className="num px-3 py-2 text-[18px] font-bold">{k.value}</td>
                  <td className="px-3 py-2 text-right text-[13px] text-muted">{formatDateShort(k.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

/** The last 10 workouts: "Tue 4 Nov · 10, 9, 8 (1 form broke)". */
function RecentSection({ recent, exercise }: { recent: RecentWork[] | null; exercise: Exercise }) {
  return (
    <section data-testid="detail-recent">
      <h2 className={`mb-2 ${h2}`}>Recent sessions</h2>
      {!recent ? (
        <p className="min-h-40 text-[15px] text-muted">Loading…</p>
      ) : recent.length === 0 ? (
        <p className="text-[15px] text-muted">Nothing logged yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {recent.map((r) => (
            <li key={r.entryId} className="rounded-xl bg-surface px-3 py-2 text-[15px]">
              <span className="font-semibold">{formatDateWeekday(r.date)}</span> · <span className="num text-[17px]">{caliSetsText(r.sets, exercise)}</span>
              {r.formBroke > 0 && <span className="text-[13px] text-muted">{brokeText(r.formBroke)}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

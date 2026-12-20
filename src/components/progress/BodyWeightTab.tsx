import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MeasurementsSheet } from '@/components/MeasurementsSheet';
import { WeighInSheet } from '@/components/WeighInSheet';
import { ChartEmpty } from '@/components/charts/ChartEmpty';
import { useChartModule, weightChart } from '@/components/charts/chartModules';
import { Sparkline } from '@/components/charts/Sparkline';
import { SuggestionCard } from '@/components/SuggestionCard';
import { useExercises, useProfile, useProgressInputs, useSuggestions } from '@/data/hooks';
import { inRange, type RangeKey } from '@/domain/chart';
import { MEASUREMENTS } from '@/domain/constants';
import { addedWeightBests } from '@/domain/cali/progress';
import { measurementSeries, relativeStrength, topCompoundLifts, weightChange, weightRate, weightSeries, type MeasurementKey } from '@/domain/bodytrend';
import { formatPct, goalBand, goalRangeText, GOAL_RATE, rateStatus } from '@/domain/profile';
import { isSnoozed } from '@/domain/rules/engine';
import { formatDateShort, formatKg } from '@/domain/format';
import { isoDateLocal } from '@/domain/time';

const RANGES: { key: RangeKey; label: string }[] = [
  { key: '4w', label: '4 weeks' },
  { key: '12w', label: '12 weeks' },
  { key: '1y', label: '1 year' },
];

const signed = (n: number, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

/** Weigh-ins and the 7-day average, strength relative to body weight, and measurements (spec 4.5). */
export function BodyWeightTab({ cali }: { cali: boolean | undefined }) {
  const data = useProgressInputs();
  const { byId } = useExercises();
  const chart = useChartModule(weightChart);
  const { profile } = useProfile();
  const b1 = useSuggestions().filter((x) => x.ruleId === 'B1' && !isSnoozed(x, isoDateLocal(new Date())));
  const [range, setRange] = useState<RangeKey>('12w');
  const [weighing, setWeighing] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const today = isoDateLocal(new Date());

  const view = useMemo(() => {
    if (!data) return null;
    const series = weightSeries(data.logs);
    const lifts = topCompoundLifts(data.stats, byId).map((id) => ({
      id,
      values: relativeStrength(data.stats.filter((s) => s.exerciseId === id), data.logs),
    }));
    const measures = MEASUREMENTS.map((m) => ({ ...m, series: measurementSeries(data.logs, m.key) }));
    const band = profile ? goalBand(profile, data.logs, today) : null;
    return { series, shown: inRange(series, range, today), change: weightChange(data.logs, today), rate: weightRate(data.logs, today), band, lifts, measures };
  }, [data, byId, range, today, profile]);

  if (!view) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  const { change } = view;
  const added = cali && data ? addedWeightBests(data.stats, byId) : [];
  const last: Partial<Record<MeasurementKey, number>> = Object.fromEntries(view.measures.filter((m) => m.series.length > 0).map((m) => [m.key, m.series[m.series.length - 1].value]));

  return (
    <div className="space-y-7 px-4 pb-8 pt-4">
      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-muted">7-day average</p>
            <p className="num text-[44px] font-bold leading-none">{change ? `${formatKg(Math.round(change.avg * 10) / 10)} kg` : view.series.length > 0 ? `${formatKg(Math.round(view.series[view.series.length - 1].avg * 10) / 10)} kg` : '—'}</p>
          </div>
          <button onClick={() => setWeighing(true)} className="h-14 rounded-2xl bg-btn px-5 text-[16px] font-bold text-on-btn">+ Weigh-in</button>
        </div>
        <p className="mt-1.5 text-[14px] text-muted" data-testid="weight-change">
          {change ? `${signed(change.kg)} kg (${signed(change.pct)}%) since last week` : view.series.length > 0 ? 'Weigh in on two different weeks to see the change.' : 'Weigh in a few times a week and the average appears here.'}
        </p>

        <div role="radiogroup" aria-label="Range" className="scroll-x mt-3 flex gap-2">
          {RANGES.map((r) => (
            <button key={r.key} role="radio" aria-checked={range === r.key} onClick={() => setRange(r.key)} className={`h-12 shrink-0 rounded-full border px-5 text-[15px] font-semibold ${range === r.key ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>{r.label}</button>
          ))}
        </div>
        <div className="mt-2">
          {chart ? <chart.WeightChart points={view.shown} band={view.band} /> : <ChartEmpty message="Loading chart…" height={230} />}
        </div>
        <p className="mt-1 text-[13px] text-muted">Dots are single weigh-ins; the line is the 7-day average. Weigh in the morning, before eating.</p>
        {view.band && <p className="mt-1 text-[13px] text-muted">Green band: where your weight should be for your goal, from {formatDateShort(profile!.goalSetOn)}.</p>}
        <p className="mt-2 text-[14px]" data-testid="weight-rate">
          {profile && view.rate ? (
            <>
              {formatPct(view.rate.ratePct)} a week, goal {goalRangeText(profile.goal)}{' '}
              {rateStatus(profile.goal, view.rate.ratePct) === 'in' ? <strong className="text-ok">✓ on track</strong> : <strong>({rateStatus(profile.goal, view.rate.ratePct) === 'below' ? 'below' : 'above'} the range)</strong>}
              <span className="block text-[13px] text-muted">Over the last 2 weeks, for {GOAL_RATE[profile.goal].short}.</span>
            </>
          ) : profile ? (
            <span className="text-muted">The rate needs 3 weigh-ins in each of the last 2 weeks.</span>
          ) : (
            <span className="text-muted"><Link to="/settings/profile" className="font-semibold underline">Set a goal</Link> to see a band and your weekly rate against it.</span>
          )}
        </p>
        {b1.length > 0 && <div className="mt-3 space-y-2">{b1.map((x) => <SuggestionCard key={x.id} suggestion={x} compact />)}</div>}
      </section>

      <section>
        <h2 className="font-display text-[22px] font-bold">Strength for your weight</h2>
        <p className="mb-2 text-[13px] text-muted">Estimated 1RM divided by your body weight, for the compound lifts you log most.</p>
        {view.lifts.length === 0 || view.lifts.every((l) => l.values.length === 0) ? (
          <ChartEmpty message="Log a compound lift and a weigh-in and this fills in." height={110} />
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {view.lifts.filter((l) => l.values.length > 0).map((l) => {
              const ex = byId.get(l.id);
              const now = l.values[l.values.length - 1].value;
              return (
                <li key={l.id} data-day={ex?.day} className="border-b border-line last:border-b-0">
                  <Link to={`/progress/exercise/${l.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{ex?.name ?? l.id}</span>
                      <span className="text-[13px] text-muted">{now.toFixed(2)} × body weight</span>
                    </span>
                    <Sparkline values={l.values.slice(-8).map((v) => v.value)} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {added.length > 0 && (
        <section data-testid="added-weight">
          <h2 className="font-display text-[22px] font-bold">Added weight</h2>
          <p className="mb-2 text-[13px] text-muted">Your heaviest clean set on top of your body weight.</p>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {added.map((a) => (
              <li key={a.exerciseId} className="border-b border-line last:border-b-0">
                <Link to={`/progress/exercise/${a.exerciseId}`} className="flex min-h-14 items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{byId.get(a.exerciseId)?.name ?? a.exerciseId}</span>
                    <span className="text-[13px] text-muted">{formatDateShort(a.date)}</span>
                  </span>
                  <span className="num text-[20px] font-bold">+{formatKg(a.kg)} kg × {a.reps}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-display text-[22px] font-bold">Measurements</h2>
          <button onClick={() => setMeasuring(true)} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold">+ Add</button>
        </div>
        <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
          {view.measures.map((m) => {
            const lastPoint = m.series[m.series.length - 1];
            return (
              <li key={m.key} data-day="core" className="flex min-h-14 items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{m.label}</span>
                  <span className="text-[13px] text-muted">{lastPoint ? `${formatKg(lastPoint.value)} cm · ${formatDateShort(lastPoint.date)}` : 'Not measured yet'}</span>
                </span>
                <Sparkline values={m.series.slice(-8).map((p) => p.value)} />
              </li>
            );
          })}
        </ul>
        <p className="mt-1.5 text-[13px] text-muted">A rising weight with a steady waist suggests the gain is mostly muscle.</p>
      </section>

      <WeighInSheet open={weighing} onClose={() => setWeighing(false)} />
      <MeasurementsSheet open={measuring} onClose={() => setMeasuring(false)} last={last} />
    </div>
  );
}

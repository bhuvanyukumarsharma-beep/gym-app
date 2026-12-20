import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { KindChips, useKind } from './KindChips';
import { SetsBar, setsText } from './SetsBar';
import { ChartEmpty } from '@/components/charts/ChartEmpty';
import { balanceCharts, useChartModule } from '@/components/charts/chartModules';
import { SuggestionCard } from '@/components/SuggestionCard';
import { useExercises, usePersonalWeights, useProgressInputs, useRegions, useSuggestions } from '@/data/hooks';
import { isSnoozed } from '@/domain/rules/engine';
import { workoutsByColour } from '@/domain/cali/progress';
import { pullPushRatio, pushPullPerWeek, sessionsPerWeek } from '@/domain/balance';
import { GROUP_LABEL } from '@/domain/constants';
import { weekWindow, weeklySetsByMuscle } from '@/domain/heat';
import { isoDateLocal } from '@/domain/time';

const fallback = <ChartEmpty message="Loading chart…" height={210} />;

const KEY = [
  { label: 'Push', colour: 'var(--push)' },
  { label: 'Pull', colour: 'var(--pull)' },
  { label: 'Legs', colour: 'var(--legs)' },
  { label: 'Other', colour: 'var(--core)' },
];

/** With calisthenics on, a gym push day and a calisthenics push workout share a colour. */
const colourKey = (gymToo: boolean) => [
  ...KEY.slice(0, 3),
  { label: gymToo ? 'Core, other' : 'Core', colour: 'var(--core)' },
  { label: 'Full body, conditioning', colour: 'var(--full)' },
  { label: 'Skills, tests', colour: 'var(--skill)' },
];

/** Is your training balanced? Workouts per week, sets per muscle against target, and push against pull (spec 4.4). */
export function BalanceTab({ cali }: { cali: boolean | undefined }) {
  const data = useProgressInputs();
  const { byId } = useExercises();
  const charts = useChartModule(balanceCharts);
  const { kind, chips, setKind } = useKind(cali, data?.sessions);
  const byColour = cali === true && kind !== 'gym';
  const regions = useRegions();
  const personal = usePersonalWeights(data);
  const w3 = useSuggestions().filter((x) => x.ruleId === 'W3' && !isSnoozed(x, isoDateLocal(new Date())));
  const today = isoDateLocal(new Date());

  const view = useMemo(() => {
    if (!data || cali === undefined) return null;
    const sets = weeklySetsByMuscle(data.stats, byId, weekWindow('this', today), personal);
    return {
      weeks: byColour ? workoutsByColour(data.sessions, today, kind) : sessionsPerWeek(data.sessions, today),
      pushPull: pushPullPerWeek(data.stats, byId, today),
      sets,
      scale: Math.max(24, ...regions.map((r) => Math.max(r.targetMax, sets[r.id] ?? 0))),
    };
  }, [data, cali, byColour, kind, byId, today, regions, personal]);

  if (!view) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  const last = view.pushPull[view.pushPull.length - 1];
  const ratio = pullPushRatio(last);

  return (
    <div className="space-y-7 px-4 pb-8 pt-4">
      <section>
        <h2 className="font-display text-[22px] font-bold">Workouts per week</h2>
        <p className="mb-2 text-[13px] text-muted">The last 8 weeks, by {byColour ? 'kind of workout' : 'day type'}.</p>
        {chips && <KindChips kind={kind} onChange={setKind} className="mb-2" />}
        {charts ? <charts.SessionsChart weeks={view.weeks} /> : fallback}
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1" aria-label="Colour key">
          {(byColour ? colourKey(kind === 'all' && chips) : KEY).map((k) => (
            <li key={k.label} className="flex items-center gap-1.5 text-[13px]"><span className="size-3 rounded-sm" style={{ background: k.colour }} aria-hidden />{k.label}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="font-display text-[22px] font-bold">Sets per muscle this week</h2>
        <p className="mb-3 text-[13px] text-muted">The shaded band is the target range. Main muscle sets count 1, helping muscles ½.</p>
        {data && data.stats.length === 0 ? (
          <ChartEmpty message="Finish a workout and this week’s sets will fill in here." />
        ) : (
          <div className="space-y-4">
            {Object.keys(GROUP_LABEL).map((g) => (
              <div key={g}>
                <h3 className="mb-1 text-sm font-semibold text-muted">{GROUP_LABEL[g]}</h3>
                <ul className="space-y-2">
                  {regions.filter((r) => r.group === g).map((r) => (
                    <li key={r.id}>
                      <Link to={`/muscle/${r.id}`} className="block min-h-12 rounded-xl py-1">
                        <span className="flex items-baseline justify-between gap-2 text-[14px]">
                          <span className="font-semibold">{r.label}</span>
                          <span className="text-[13px] text-muted">{setsText(view.sets[r.id] ?? 0, r.targetMin, r.targetMax)}</span>
                        </span>
                        <span className="mt-1 block"><SetsBar sets={view.sets[r.id] ?? 0} min={r.targetMin} max={r.targetMax} scale={view.scale} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="font-display text-[22px] font-bold">Push vs pull</h2>
        <p className="mb-2 text-[13px] text-muted">
          {ratio == null ? 'No push sets this week yet.' : `This week: ${Math.round(last.push * 10) / 10} push sets, ${Math.round(last.pull * 10) / 10} pull sets. Pull is ${ratio}× push.`}
        </p>
        {charts ? <charts.PushPullChart weeks={view.pushPull} /> : fallback}
        <ul className="mt-1 flex gap-4" aria-label="Colour key">
          <li className="flex items-center gap-1.5 text-[13px]"><span className="size-3 rounded-sm bg-push" aria-hidden />Push: chest, front delts, triceps</li>
        </ul>
        <ul className="flex gap-4" aria-label="Colour key, pull">
          <li className="flex items-center gap-1.5 text-[13px]"><span className="size-3 rounded-sm bg-pull" aria-hidden />Pull: lats, mid back, rear delts, biceps</li>
        </ul>
        {w3.length > 0 && <div className="mt-3 space-y-2" data-testid="balance-findings">{w3.map((x) => <SuggestionCard key={x.id} suggestion={x} compact />)}</div>}
      </section>
    </div>
  );
}

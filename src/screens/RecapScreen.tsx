import { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { useCaliInProgress, useLaddersAndTests } from '@/data/caliHooks';
import { TEST_BY_ID } from '@/data/caliSeed';
import { useExercises, usePersonalWeights, useProgressInputs } from '@/data/hooks';
import { muscleLabel } from '@/data/seed';
import { focusName } from '@/domain/cali/focus';
import { caliEntryIds, caliMonth } from '@/domain/cali/progress';
import { formatDateShort, formatKg, formatVolume, pluralize } from '@/domain/format';
import { buildMonthlyRecap, isMonthKey, monthLabel, monthOf, shiftMonth, type MonthTotals } from '@/domain/recap';
import { isoDateLocal } from '@/domain/time';

/** "▲ 3 more than September" / "▼ 2 fewer than September" / "same as September". Only for months that are comparable. */
function versus(now: number, before: number, prevName: string, unit: (n: number) => string): string | null {
  if (before === 0 && now === 0) return null;
  const diff = now - before;
  if (diff === 0) return `same as ${prevName}`;
  return `${diff > 0 ? '▲' : '▼'} ${unit(Math.abs(diff))} ${diff > 0 ? 'more' : 'fewer'} than ${prevName}`;
}

function Stat({ label, value, note, big = false }: { label: string; value: string; note?: string | null; big?: boolean }) {
  return (
    <div>
      <p className="text-[12px] font-bold uppercase tracking-[0.12em] opacity-70">{label}</p>
      <p className={`num font-bold leading-none ${big ? 'text-[84px]' : 'text-[44px]'}`}>{value}</p>
      {note && <p className="mt-1 text-[13px] font-semibold opacity-80">{note}</p>}
    </div>
  );
}

/** One month as a single bold card (spec 7.6). No photos are ever drawn here. */
export function RecapScreen() {
  const { month } = useParams();
  const data = useProgressInputs();
  const { byId } = useExercises();
  const personal = usePersonalWeights(data);
  const today = isoDateLocal(new Date());
  const valid = month != null && isMonthKey(month);
  const cali = useCaliInProgress();
  const caliData = useLaddersAndTests(cali);
  const recap = useMemo(
    () => (data && valid && cali !== undefined ? buildMonthlyRecap({ stats: data.stats, sessions: data.sessions, exById: byId, personal, caliEntries: cali ? caliEntryIds(data) : undefined }, month as string) : null),
    [data, byId, personal, valid, month, cali],
  );
  // Steps, the longest hold and the best test change of the month (calisthenics spec 16.4).
  const mine = useMemo(
    () => (data && caliData && valid ? caliMonth({ sessions: data.sessions, stats: data.stats, tests: caliData.tests, testById: TEST_BY_ID, ladders: caliData.ladders, exercises: byId }, month as string) : null),
    [data, caliData, valid, byId, month],
  );

  if (!valid) return <Navigate to="/progress/recaps" replace />;
  if (!recap || (cali && !mine)) return <p className="p-8 text-center text-muted">Loading…</p>;

  const prevName = monthLabel(shiftMonth(recap.month, -1)).split(' ')[0];
  const t = recap.totals;
  const p: MonthTotals = recap.previous;
  // Compare only when there are 4 or more workouts and the month before had some: "3 more than October" means nothing against an empty month.
  const cmp = recap.comparable && p.workouts > 0;
  const gymDays = recap.byDay.push + recap.byDay.pull + recap.byDay.legs + recap.byDay.other;
  const caliDays = mine?.workouts ?? 0;
  const dayTotal = gymDays + caliDays;
  const isCurrent = recap.month === monthOf(today);
  const next = shiftMonth(recap.month, 1) <= monthOf(today) ? shiftMonth(recap.month, 1) : null;
  const gain = recap.biggestGain;

  return (
    <div className="pb-10">
      <PageHeader title="Recap" back="/progress/recaps" subtitle={monthLabel(recap.month)} />
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <Link to={`/recap/${shiftMonth(recap.month, -1)}`} aria-label="Previous month" className="grid h-12 place-items-center rounded-xl border border-line px-4 font-semibold">← Earlier</Link>
        {next ? <Link to={`/recap/${next}`} aria-label="Next month" className="grid h-12 place-items-center rounded-xl border border-line px-4 font-semibold">Later →</Link> : <span />}
      </div>

      <article data-testid="recap-poster" className="mx-4 mt-4 overflow-hidden rounded-[28px] bg-ink p-5 text-bg">
        <p className="text-[12px] font-bold uppercase tracking-[0.2em] opacity-70">{isCurrent ? 'So far' : 'Month in review'}</p>
        <h2 className="font-display text-[56px] font-bold uppercase leading-[0.95]">{monthLabel(recap.month).replace(' ', '\n')}</h2>

        {t.workouts === 0 ? (
          <p className="mt-6 text-[18px] font-semibold" data-testid="recap-empty">No workouts this month.</p>
        ) : (
          <div className="mt-5 space-y-5">
            <Stat big label="Workouts" value={String(t.workouts)} note={cmp ? versus(t.workouts, p.workouts, prevName, (n) => String(n)) : null} />
            <div className="grid grid-cols-2 gap-4">
              <Stat label="Sets" value={String(t.sets)} note={cmp ? versus(t.sets, p.sets, prevName, (n) => String(n)) : null} />
              <Stat label="Volume" value={formatVolume(t.volumeKg).replace(' kg', '')} note={cmp ? versus(Math.round(t.volumeKg), Math.round(p.volumeKg), prevName, (n) => formatVolume(n)) : 'kg lifted'} />
            </div>

            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] opacity-70">Workouts by day</p>
              <div className="mt-1.5 flex h-5 overflow-hidden rounded-full bg-bg/20" role="img" aria-label={`Push ${recap.byDay.push}, Pull ${recap.byDay.pull}, Legs ${recap.byDay.legs}, Other ${recap.byDay.other}${caliDays > 0 ? `, Calisthenics ${caliDays}` : ''}`}>
                {([['push', 'bg-push'], ['pull', 'bg-pull'], ['legs', 'bg-legs'], ['other', 'bg-core']] as const).map(([k, cls]) => recap.byDay[k] > 0 && <span key={k} className={cls} style={{ width: `${(recap.byDay[k] / dayTotal) * 100}%` }} />)}
                {caliDays > 0 && <span className="bg-full" style={{ width: `${(caliDays / dayTotal) * 100}%` }} />}
              </div>
              {(gymDays > 0 || caliDays === 0) && <p className="mt-1 text-[14px] font-semibold">Push {recap.byDay.push} · Pull {recap.byDay.pull} · Legs {recap.byDay.legs}{recap.byDay.other > 0 ? ` · Other ${recap.byDay.other}` : ''}</p>}
              {mine && caliDays > 0 && (
                <p className="mt-1 text-[14px] font-semibold" data-testid="recap-cali-days">Calisthenics {caliDays}: {mine.focuses.map((f) => `${focusName(f.focus).toLowerCase()} ${f.count}`).join(', ')}</p>
              )}
            </div>

            <div className="space-y-3 border-t border-bg/25 pt-4">
              <p className="text-[18px] font-bold" data-testid="recap-records">★ {recap.newRecords === 0 ? 'No new records' : pluralize(recap.newRecords, 'new record')}</p>
              {mine && mine.steps.length > 0 && (
                <p className="text-[16px]" data-testid="recap-steps"><span className="font-bold">{pluralize(mine.steps.length, 'step')} gained:</span> {mine.steps.map((s) => s.name).join(', ')}</p>
              )}
              {mine?.longestHold && (
                <p className="text-[16px]" data-testid="recap-hold">
                  <span className="font-bold">Longest hold:</span>{' '}
                  <Link to={`/progress/exercise/${mine.longestHold.exerciseId}`} className="font-semibold underline">{byId.get(mine.longestHold.exerciseId)?.name ?? mine.longestHold.exerciseId}</Link>, {mine.longestHold.seconds} s
                </p>
              )}
              {mine?.testChange && <p className="text-[16px]" data-testid="recap-test"><span className="font-bold">Best test change:</span> {mine.testChange.name} {mine.testChange.text}</p>}
              {gain && (
                <p className="text-[16px]" data-testid="recap-gain">
                  <span className="font-bold">Biggest gain:</span>{' '}
                  <Link to={`/progress/exercise/${gain.exerciseId}`} className="font-semibold underline">{byId.get(gain.exerciseId)?.name ?? gain.exerciseId}</Link>{' '}
                  +{formatKg(gain.gainKg)} kg est. 1RM, now {formatKg(gain.e1rmKg)} kg
                </p>
              )}
              {recap.topMuscle && <p className="text-[16px]" data-testid="recap-muscle"><span className="font-bold">Most trained:</span> {muscleLabel(recap.topMuscle.muscleId)} · {formatKg(recap.topMuscle.sets)} sets</p>}
              {recap.longestGap && <p className="text-[16px]" data-testid="recap-gap"><span className="font-bold">Longest gap:</span> {pluralize(recap.longestGap.days, 'day')}, {formatDateShort(recap.longestGap.from)} to {formatDateShort(recap.longestGap.to)}</p>}
            </div>
            {!recap.comparable && <p className="text-[12px] opacity-70" data-testid="recap-not-comparable">Fewer than 4 workouts this month, so no comparison with {prevName}.</p>}
          </div>
        )}
      </article>
    </div>
  );
}

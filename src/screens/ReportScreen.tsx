import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { BodyMap } from '@/components/bodymap/BodyMap';
import { PageHeader } from '@/components/PageHeader';
import { FocusTiles, LaddersThisWeek } from '@/components/progress/CaliReport';
import { SetsBar, setsText } from '@/components/progress/SetsBar';
import { SuggestionCard } from '@/components/SuggestionCard';
import { useCaliInProgress, useCaliProgress } from '@/data/caliHooks';
import { useExercises, usePersonalWeights, useProfile, useProgressInputs, useRegions, useSuggestions } from '@/data/hooks';
import { muscleLabel } from '@/data/seed';
import { caliEntryIds, caliWeek, weekFocuses } from '@/domain/cali/progress';
import { weekStartMonday } from '@/domain/chart';
import { GROUP_LABEL } from '@/domain/constants';
import { formatDateShort, formatKg, pluralize } from '@/domain/format';
import { jointLabel } from '@/domain/pain';
import { formatPct, GOAL_RATE, goalRangeText } from '@/domain/profile';
import { isoDateLocal } from '@/domain/time';
import { buildWeeklyReport, isWeekStart, neighbourWeek, reportWeeks } from '@/domain/weekly';
import type { JointId, MuscleId } from '@/types';

const PR_WORD = { e1rm: 'est. 1RM', weight: 'heaviest set', reps: 'most reps', volume: 'most volume' } as const;

/** One week at a glance: workouts, sets per muscle, what improved, what stalled, records, pain, body weight and the week's findings. */
export function ReportScreen() {
  const { weekStart } = useParams();
  const today = isoDateLocal(new Date());
  const data = useProgressInputs();
  const { byId } = useExercises();
  const suggestions = useSuggestions();
  const { profile } = useProfile();
  const regions = useRegions();
  const personal = usePersonalWeights(data);
  const [view, setView] = useState<'front' | 'back'>('front');
  // Once calisthenics is on: its workouts by focus, its records and the ladders you trained (calisthenics spec 16.4).
  const cali = useCaliInProgress();
  const caliData = useCaliProgress(cali);

  const valid = weekStart != null && /^\d{4}-\d{2}-\d{2}$/.test(weekStart) && isWeekStart(weekStart) && weekStart <= weekStartMonday(today);
  const report = useMemo(
    () => (data && valid && cali !== undefined ? buildWeeklyReport({ stats: data.stats, sessions: data.sessions, pain: data.pain, logs: data.logs, exById: byId, regions, profile, suggestions, today, personal, caliEntries: cali ? caliEntryIds(data) : undefined }, weekStart as string) : null),
    [cali, data, byId, profile, suggestions, today, valid, weekStart, regions, personal],
  );
  const mine = useMemo(
    () => (data && caliData && valid ? caliWeek({ sessions: data.sessions, stats: data.stats, ladders: caliData.ladders, statuses: caliData.statuses, lines: caliData.lines, exercises: byId, today }, weekStart as string) : null),
    [data, caliData, valid, byId, today, weekStart],
  );
  const weeks = useMemo(() => reportWeeks(data?.sessions ?? [], today), [data, today]);

  if (!valid) return <Navigate to={`/report/${weekStartMonday(today)}`} replace />;
  if (!report || !data) return <p className="p-8 text-center text-muted">Loading…</p>;

  const prev = neighbourWeek(report.weekStart, -1, today);
  const next = neighbourWeek(report.weekStart, 1, today);
  const nameOf = (id: string) => byId.get(id)?.name ?? 'an exercise';
  const title = report.isCurrent ? 'This week' : `Week of ${formatDateShort(report.weekStart)}`;
  const w = report.weight;
  const groups = Object.keys(GROUP_LABEL).map((g) => ({ key: g, rows: report.regions.filter((r) => r.group === g) }));
  // The Push, Pull, Legs and Other tiles stay unless every workout of the week was calisthenics.
  const focuses = cali ? weekFocuses(data.sessions, report.weekStart) : [];
  const gymTiles = report.sessions.push + report.sessions.pull + report.sessions.legs + report.sessions.other > 0 || focuses.length === 0;
  const scale = Math.max(24, ...report.regions.map((r) => Math.max(r.max, r.sets)));

  return (
    <div className="pb-10">
      <PageHeader title={title} back="/" subtitle={`${formatDateShort(report.weekStart)} to ${formatDateShort(report.weekEnd)}${report.isCurrent ? ' · so far' : ''}`} />
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        {prev ? <Link to={`/report/${prev}`} aria-label="Previous week" className="grid h-12 place-items-center rounded-xl border border-line px-4 font-semibold">← Earlier</Link> : <span />}
        {next ? <Link to={`/report/${next}`} aria-label="Next week" className="grid h-12 place-items-center rounded-xl border border-line px-4 font-semibold">Later →</Link> : <span />}
      </div>

      <div className="space-y-7 px-4 pt-4">
        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">Workouts</h2>
          <div className={gymTiles ? 'grid grid-cols-4 gap-2' : 'hidden'} data-testid="report-sessions">
            {([['push', 'Push'], ['pull', 'Pull'], ['legs', 'Legs'], ['other', 'Other']] as const).map(([k, label]) => (
              <div key={k} data-day={k === 'other' ? 'core' : k} className="rounded-2xl bg-surface p-3 text-center">
                <p className="num text-[32px] font-bold leading-none">{report.sessions[k]}</p>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-[13px] text-muted"><span aria-hidden className="size-2.5 rounded-full bg-day" />{label}</p>
              </div>
            ))}
          </div>
          <FocusTiles focuses={focuses} />
          <p className="mt-1.5 text-[13px] text-muted">{pluralize(report.sessions.total, 'workout')}{report.sessions.deload > 0 ? ` · ${report.sessions.deload} in a deload week` : ''}</p>
        </section>

        {cali && <LaddersThisWeek week={mine} ladders={caliData?.ladders ?? []} from={`/report/${report.weekStart}`} />}

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">Sets per muscle</h2>
          <div role="tablist" aria-label="View" className="mb-2 flex gap-1 rounded-2xl bg-raised p-1">
            {(['front', 'back'] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`h-12 flex-1 rounded-xl text-[15px] font-semibold ${view === v ? 'bg-btn text-on-btn' : 'text-muted'}`}>{v === 'front' ? 'Front' : 'Back'}</button>
            ))}
          </div>
          <BodyMap view={view} mode="heatmap" heat={report.levels} readOnly />
          <p className="mt-1 text-[13px] text-muted">Grey: none. Pale: below target. Medium: in target. Dark: above target.</p>
          <div className="mt-3 space-y-4">
            {groups.map((g) => (
              <div key={g.key}>
                <h3 className="mb-1 text-sm font-semibold text-muted">{GROUP_LABEL[g.key]}</h3>
                <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
                  {g.rows.map((r) => (
                    <li key={r.id} className="border-b border-line last:border-b-0">
                      <Link to={`/muscle/${r.id}`} className="block min-h-12 px-3 py-2">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="text-[15px] font-semibold">{r.label}</span>
                          <span className="text-[13px] text-muted">{setsText(r.sets, r.min, r.max)}</span>
                        </span>
                        <span className="mt-1.5 block"><SetsBar sets={r.sets} min={r.min} max={r.max} scale={scale} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">Getting stronger</h2>
          {report.fastest.length === 0 ? (
            <p className="text-[15px] text-muted">Nothing climbing yet. An exercise needs 3 workouts for a trend.</p>
          ) : (
            <ol className="space-y-1.5">
              {report.fastest.map((f, i) => (
                <li key={f.exerciseId}>
                  <Link to={`/progress/exercise/${f.exerciseId}`} className="flex min-h-12 items-center gap-3 rounded-xl bg-surface px-3 py-2">
                    <span className="num text-[20px] font-bold text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 font-semibold">{nameOf(f.exerciseId)}</span>
                    <span className="text-[14px] font-semibold text-ok">{formatPct(f.pctPerWeek, 1)} a week</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {report.stalled.length > 0 && (
            <div className="mt-3">
              <h3 className="mb-1 text-sm font-semibold text-muted">Stalled</h3>
              <ul className="space-y-1.5">
                {report.stalled.map((id) => (
                  <li key={id}><Link to={`/progress/exercise/${id}`} className="flex min-h-12 items-center rounded-xl bg-surface px-3 py-2 font-semibold"><span aria-hidden className="mr-2 size-2.5 rounded-full bg-amber" />{nameOf(id)}</Link></li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">New records</h2>
          {report.prs.length === 0 ? (
            <p className="text-[15px] text-muted">No new records this week.</p>
          ) : (
            <ul className="space-y-1.5">
              {report.prs.map((p) => (
                <li key={`${p.exerciseId}${p.date}`}>
                  <Link to={`/progress/exercise/${p.exerciseId}`} className="flex min-h-12 items-center gap-2 rounded-xl bg-surface px-3 py-2">
                    <span className="min-w-0 flex-1 font-semibold">{nameOf(p.exerciseId)}</span>
                    <span className="rounded-full bg-ok px-2.5 py-0.5 text-[12px] font-bold text-on-ok">{p.badge ?? PR_WORD[p.flags[0]]}</span>
                    <span className="text-[12px] text-muted">{formatDateShort(p.date)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">Pain</h2>
          {report.pain.length === 0 ? (
            <p className="text-[15px] text-muted">No pain marked this week.</p>
          ) : (
            <ul className="space-y-1.5">
              {report.pain.map((m) => (
                <li key={m.id} className="rounded-xl bg-surface px-3 py-2 text-[15px]">
                  <span className="font-semibold">{m.kind === 'joint' ? jointLabel(m.locationId as JointId, m.side) : `${muscleLabel(m.locationId as MuscleId)}${m.side && m.side !== 'both' ? `, ${m.side === 'l' ? 'left' : 'right'}` : ''}`}</span>
                  {' · '}{['Mild', 'Moderate', 'Sharp'][m.severity - 1]} · {formatDateShort(m.createdAt.slice(0, 10))}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">Body weight</h2>
          {w.avg == null ? (
            <p className="text-[15px] text-muted">No weigh-ins in the 7 days up to then.</p>
          ) : (
            <div className="rounded-2xl bg-surface p-3" data-testid="report-weight">
              <p><span className="num text-[28px] font-bold">{formatKg(Math.round(w.avg * 10) / 10)} kg</span> <span className="text-[13px] text-muted">7-day average</span></p>
              {w.change && <p className="text-[14px] text-muted">{w.change.kg >= 0 ? '+' : '−'}{Math.abs(Math.round(w.change.kg * 10) / 10)} kg on the week before</p>}
              {w.rate && w.goal ? (
                <p className="mt-1 text-[14px]">
                  {formatPct(w.rate.ratePct)} a week over 2 weeks. Goal ({GOAL_RATE[w.goal].short}): {goalRangeText(w.goal)}.{' '}
                  <strong>{w.status === 'in' ? 'On track ✓' : w.status === 'below' ? 'Below the range' : 'Above the range'}</strong>
                </p>
              ) : (
                !profile && <p className="mt-1 text-[14px] text-muted"><Link to="/settings/profile" className="font-semibold underline">Set a goal</Link> to see how your rate compares.</p>
              )}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">This week's findings</h2>
          {report.findings.length === 0 ? (
            <p className="text-[15px] text-muted" data-testid="report-no-findings">Nothing to add. Volume, balance and body weight look fine, or the weekly check has not run yet.</p>
          ) : (
            <div className="space-y-2" data-testid="report-findings">{report.findings.map((f) => <SuggestionCard key={f.id} suggestion={f} compact />)}</div>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-display text-[22px] font-bold">Other weeks</h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {weeks.slice(0, 26).map((x) => (
              <li key={x.weekStart} className="border-b border-line last:border-b-0">
                <Link to={`/report/${x.weekStart}`} aria-current={x.weekStart === report.weekStart ? 'page' : undefined} className={`flex min-h-12 items-center justify-between px-3 py-2 ${x.weekStart === report.weekStart ? 'font-bold' : ''}`}>
                  <span>{x.weekStart === weekStartMonday(today) ? 'This week' : `Week of ${formatDateShort(x.weekStart)}`}</span>
                  <span className="text-[13px] text-muted">{pluralize(x.sessions, 'workout')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

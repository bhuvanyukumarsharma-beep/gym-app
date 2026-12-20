import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { PageHeader } from '@/components/PageHeader';
import { ladderChart, useChartModule } from '@/components/charts/chartModules';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Sheet } from '@/components/ui/Sheet';
import { IconCheck, IconLock } from '@/components/ui/Icons';
import { useLadderEdits, useLadderStatuses } from '@/data/caliHooks';
import { repo } from '@/data/repo';
import { DEFAULT_RANGE, RANGES, inRange, type RangeKey } from '@/domain/chart';
import { AREA_LABEL, NODE_LABEL, levelLine, nodeState, prereqStatuses, rangeWords, recentStepSessions, standardShort } from '@/domain/cali/ladderView';
import { exercisePhrase } from '@/domain/cali/format';
import { formatDateShort } from '@/domain/format';
import type { Exercise } from '@/types';

/** Ladder detail `/cali/ladder/:id` (calisthenics spec 12.2): where you are, the chart, every step, prerequisites, note, Set my step and your edits. */
export function LadderScreen() {
  const { id } = useParams();
  const back = (useLocation().state as { from?: string } | null)?.from ?? '/cali/skills';
  const data = useLadderStatuses();
  const edits = useLadderEdits();
  const [range, setRange] = useState<RangeKey>(DEFAULT_RANGE);
  const [info, setInfo] = useState<Exercise | undefined>();
  const [choosing, setChoosing] = useState(false);
  const [confirmStep, setConfirmStep] = useState<Exercise | undefined>();
  const [removing, setRemoving] = useState<Exercise | undefined>();
  const chart = useChartModule(ladderChart);

  const ladder = data?.ladders.find((l) => l.id === id);
  const status = ladder ? data?.statuses.get(ladder.id) : undefined;
  const line = useMemo(() => (ladder && data ? levelLine(ladder, data.ctx) : []), [ladder, data]);
  const shown = useMemo(() => (data ? inRange(line, range, data.ctx.today) : []), [line, range, data]);

  if (!data) return <div><PageHeader title="Ladder" back="/cali/skills" /><p className="p-6 text-muted">Loading…</p></div>;
  if (!ladder || !status) return <div><PageHeader title="Ladder" back="/cali/skills" /><p className="p-6 text-muted">There is no ladder here.</p></div>;

  const ex = (exerciseId: string) => data.ctx.exercises.get(exerciseId);
  const name = (exerciseId: string) => ex(exerciseId)?.name ?? exerciseId;
  const pct = Math.round(status.progress * 100);
  const prereqs = prereqStatuses(ladder, data.ladders, data.ctx, data.ctx.history.tests);
  const mine = edits[ladder.id]?.insert ?? [];

  return (
    <div className="pb-10" data-day={ladder.area}>
      <PageHeader title={ladder.name} back={back} subtitle={`${AREA_LABEL[ladder.area]}${ladder.advanced ? ' · Advanced' : ''}`} day={ladder.area} />

      <section className="space-y-3 px-4 pt-4">
        <p className="text-[15px]">{ladder.goal}</p>
        <div className="rounded-2xl bg-surface p-4" data-testid="ladder-level">
          {status.started ? (
            <>
              <p className="font-display text-[26px] font-bold leading-none">Step {status.workingIdx + 1} of {ladder.steps.length} · {pct}%</p>
              <p className="mt-1 text-[15px] font-semibold">{name(status.workingExerciseId)}</p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-raised" aria-hidden><div className="h-full rounded-full bg-day" style={{ width: `${pct}%` }} /></div>
              <p className="mt-1.5 text-[13px] text-muted">{status.readyToMoveUp ? 'Ready to move up' : `${pct}% of the way to the next step`}</p>
            </>
          ) : (
            <p className="text-[15px] text-muted">Not started. Log a step, or use Set my step below.</p>
          )}
        </div>
      </section>

      <section className="mt-6 px-4" aria-label="Chart">
        <h2 className="mb-2 font-display text-[22px] font-bold">Your line</h2>
        {line.length >= 2 && (
          <div role="radiogroup" aria-label="Range" className="scroll-x mb-2 flex gap-2">
            {RANGES.filter((r) => r.key !== '4w').map((r) => (
              <button key={r.key} role="radio" aria-checked={range === r.key} onClick={() => setRange(r.key)} className={`h-12 shrink-0 rounded-full border px-4 text-[14px] font-semibold ${range === r.key ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>{r.label}</button>
            ))}
          </div>
        )}
        <div className="rounded-2xl bg-surface p-2" data-testid="ladder-chart">
          {chart ? <chart.LadderChart points={line.length < 2 ? line : shown} stepNames={ladder.steps.map((s) => name(s.exerciseId))} /> : <div className="h-[240px]" />}
        </div>
        {line.length >= 2 && shown.length < 2 && <p className="mt-2 text-[14px] text-muted">Fewer than 2 workouts in this range. Try a longer one.</p>}
      </section>

      <section className="mt-6 px-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-display text-[22px] font-bold">Steps</h2>
          <button onClick={() => setChoosing(true)} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold">Set my step</button>
        </div>
        <ol className="space-y-2" data-testid="ladder-steps">
          {ladder.steps.map((step, i) => {
            const st = nodeState(status, i);
            const when = status.graduated[i];
            const e = ex(step.exerciseId);
            const recent = st === 'current' ? recentStepSessions(step, data.ctx) : [];
            return (
              <li key={`${step.exerciseId}-${i}`} data-state={st} className={`rounded-2xl p-3 ${st === 'current' ? 'border-2 border-day bg-surface' : 'bg-surface'}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold ${st === 'done' ? 'bg-day text-on-day' : st === 'locked' ? 'bg-raised text-muted' : 'border-2 border-day'}`} aria-hidden>
                    {st === 'done' ? <IconCheck size={16} /> : st === 'locked' ? <IconLock size={15} /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <button onClick={() => e && setInfo(e)} className="text-left font-semibold leading-snug underline-offset-2 hover:underline">{name(step.exerciseId)}</button>
                    <p className="text-[13px] text-muted">Step {i + 1} · {step.stage} · {rangeWords(step)} · move up at {standardShort(step)}</p>
                    <p className={`text-[13px] font-semibold ${st === 'locked' ? 'text-muted' : st === 'not_started' ? 'text-muted' : 'text-day'}`}>
                      {st === 'done' && when ? `Done · ${formatDateShort(when)}` : st === 'current' ? `${NODE_LABEL.current} · ${pct}%${status.readyToMoveUp ? ' · Ready to move up' : ''}` : st === 'locked' ? status.lockedReasons[i] ?? NODE_LABEL.locked : st === 'next' ? NODE_LABEL.next : ''}
                    </p>
                    {recent.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-[13px]" data-testid="current-recent">
                        {recent.map((r) => <li key={r.date} className="num">{formatDateShort(r.date)} · {r.values.join(', ')}</li>)}
                      </ul>
                    )}
                    {(step.alts ?? []).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {step.alts!.map((a) => (
                          <button key={a} onClick={() => { const x = ex(a); if (x) setInfo(x); }} className="h-9 rounded-full border border-line px-3 text-[13px] font-semibold">or {name(a)}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {prereqs.length > 0 && (
        <section className="mt-6 px-4" data-testid="prereqs">
          <h2 className="mb-2 font-display text-[22px] font-bold">Before you start</h2>
          <ul className="space-y-2 rounded-2xl bg-surface p-3 text-[15px]">
            {prereqs.map((p) => (
              <li key={p.prerequisite.label} className="flex items-baseline gap-2">
                <span aria-hidden className={p.met ? 'text-ok' : 'text-muted'}>{p.met ? '✓' : '○'}</span>
                <span>{p.prerequisite.label}{p.prerequisite.fromStep ? ` (from ${exercisePhrase(ex(p.prerequisite.fromStep) ?? ({ name: p.prerequisite.fromStep } as Exercise))})` : ''}<span className="text-muted"> · {p.met ? 'met' : 'not yet'}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ladder.note && <p className="mx-4 mt-6 rounded-2xl bg-raised p-3 text-[15px]" data-testid="ladder-note">{ladder.note}</p>}

      {mine.length > 0 && (
        <section className="mt-6 px-4" data-testid="your-edits">
          <h2 className="mb-2 font-display text-[22px] font-bold">Your steps</h2>
          <ul className="space-y-2">
            {mine.map((m) => {
              const e = ex(m.exerciseId);
              if (!e) return null;
              const after = m.afterStep === ladder.id ? 'first' : `after ${name(m.afterStep)}`;
              return (
                <li key={m.exerciseId} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{e.name}</p>
                    <p className="text-[13px] text-muted">Your exercise, {after}</p>
                  </div>
                  <button onClick={() => setRemoving(e)} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold">Remove</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="mx-4 mt-6 text-center text-[14px]"><Link to="/cali/skills" className="font-semibold underline underline-offset-2">All ladders</Link></p>

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Set my step" subtitle={ladder.name}>
        <p className="mb-3 text-[14px] text-muted">Pick the step you are training now. Your targets start from it.</p>
        <ul className="space-y-2" data-testid="set-step-list">
          {ladder.steps.map((s, i) => {
            const e = ex(s.exerciseId);
            if (!e) return null;
            return (
              <li key={`${s.exerciseId}-${i}`}>
                <button onClick={() => { setChoosing(false); setConfirmStep(e); }} className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 text-left ${i === status.workingIdx && status.started ? 'border-day' : 'border-line'}`}>
                  <span className="num w-6 text-[13px] font-bold text-muted">{i + 1}</span>
                  <span className="flex-1 font-semibold">{e.name}</span>
                  {!status.available[i] && <IconLock size={16} className="text-muted" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <ConfirmDialog
        open={!!confirmStep}
        title={`Start from ${confirmStep ? exercisePhrase(confirmStep) : ''}?`}
        confirmLabel="Set my step"
        onCancel={() => setConfirmStep(undefined)}
        onConfirm={async () => {
          if (confirmStep) await repo.cali.setStepOverride(ladder.id, confirmStep.id);
          setConfirmStep(undefined);
        }}
      >
        Your targets will start at the bottom of its range.
      </ConfirmDialog>

      <ConfirmDialog
        open={!!removing}
        title={`Take ${removing?.name ?? ''} off this ladder?`}
        confirmLabel="Remove"
        onCancel={() => setRemoving(undefined)}
        onConfirm={async () => {
          if (removing) await repo.cali.takeOffLadder(removing.id);
          setRemoving(undefined);
        }}
      >
        The exercise and its logged sets stay. Only its place on the ladder goes.
      </ConfirmDialog>

      <ExerciseInfoSheet exercise={info} open={!!info} onClose={() => setInfo(undefined)} />
    </div>
  );
}

// The interval timer `/session/:sessionId/timer` (calisthenics spec 9) for circuit, EMOM, AMRAP and Tabata workouts. It logs a set
// only when you confirm it; your place is kept in kv `cali.timerRun`, so leaving or a reload pauses it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { FewerSheet, type AskedSet } from '@/components/cali/timer/FewerSheet';
import { PhaseClock } from '@/components/cali/timer/PhaseClock';
import { TimerReady } from '@/components/cali/timer/TimerReady';
import { AmrapResult, OpenSetsList, TabataResult } from '@/components/cali/timer/TimerResults';
import { useIntervalRun } from '@/components/cali/timer/useIntervalRun';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconCheck } from '@/components/ui/Icons';
import { useTimerRun } from '@/data/caliHooks';
import type { TimerRun } from '@/data/caliRepo';
import { useExercises, useSession, useSessionEntries } from '@/data/hooks';
import { repo, type EntryWithSets } from '@/data/repo';
import { dayScope, workoutPath } from '@/domain/cali/focus';
import { exercisePhrase } from '@/domain/cali/format';
import { formatLine, formatPlanOf, formatTargetText, setLabel, timerSlots } from '@/domain/cali/formats';
import { TIMER_READY, openSets, placeText, resumeAfterReload } from '@/domain/cali/intervalTimer';
import { intervalSchedule, isTimed, scheduleSeconds, type Phase, type TimedFormat } from '@/domain/cali/schedule';
import { workSeconds } from '@/domain/cali/planSession';
import type { Exercise, Session } from '@/types';

export function IntervalTimerScreen() {
  const { sessionId } = useParams();
  const { session, ready } = useSession(sessionId);
  const { entries, ready: entriesReady } = useSessionEntries(sessionId);
  const { byId, ready: exercisesReady } = useExercises();
  const live = useTimerRun(sessionId);
  // The saved place is read once: from then on this screen writes it.
  const saved = useRef<TimerRun | null | undefined>(undefined);
  if (saved.current === undefined && live !== undefined) saved.current = live;

  if (ready && !session) return <Navigate to="/" replace />;
  if (!session || !entriesReady || !exercisesReady || saved.current === undefined) return <p className="p-6 text-center text-muted">Loading…</p>;
  if (!isTimed(session.format) || session.status !== 'active' || entries.length === 0) return <Navigate to={workoutPath(session)} replace />;
  return <Runner key={session.id} session={session} format={session.format} entries={entries} byId={byId} saved={saved.current} />;
}

const sameOrder = (a: readonly Phase[], b: readonly Phase[]) => a.length === b.length && a.every((p, i) => p.kind === b[i].kind && p.slotKey === b[i].slotKey && p.seconds === b[i].seconds);

interface RunnerProps {
  session: Session;
  format: TimedFormat;
  entries: EntryWithSets[];
  byId: ReadonlyMap<string, Exercise>;
  saved: TimerRun | null;
}

function Runner({ session, format, entries, byId, saved }: RunnerProps) {
  const nav = useNavigate();
  const plan = formatPlanOf(session);
  const [phases] = useState(() => intervalSchedule(format, { ...plan, slots: timerSlots(entries, byId, format) }));
  // Your place only counts while the workout is still the same.
  const [initial] = useState(() => (saved && sameOrder(saved.phases, phases) ? resumeAfterReload(saved.state, saved.savedAt, phases) : TIMER_READY));
  const { state, view, send } = useIntervalRun(phases, initial);
  const [fewer, setFewer] = useState<AskedSet | null>(null);
  const [ending, setEnding] = useState(false);
  const closed = useRef(false);
  const working = useRef(false);
  // Sets are written one after the other, also when you confirm several at once.
  const writes = useRef<Promise<void>>(Promise.resolve());

  // Saved on every change and once a second while it runs, so a reload loses nothing.
  const latest = useRef(state);
  latest.current = state;
  const persist = () => {
    if (!closed.current && latest.current.status !== 'ready') void repo.cali.saveTimerRun({ sessionId: session.id, phases, state: latest.current, savedAt: Date.now() });
  };
  useEffect(persist, [state, view.elapsedS]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => persist, []); // eslint-disable-line react-hooks/exhaustive-deps

  const entryOf = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const askedAt = (index: number): AskedSet | null => {
    const p = phases[index];
    const entry = p?.slotKey ? entryOf.get(p.slotKey) : undefined;
    const ex = entry && byId.get(entry.exerciseId);
    if (!p || !entry || !ex || p.kind !== 'work') return null;
    const rx = entry.prescription;
    const round = format === 'circuit' ? (p.round ?? 1) - 1 : 0;
    const target = rx?.targets[Math.min(round, rx.targets.length - 1)] ?? ex.repMin;
    return { index, entryId: entry.id, name: ex.name, target, unit: rx?.unit ?? (ex.measure === 'time_s' ? 's' : 'reps'), perSide: ex.unilateral };
  };
  const labelOf = (index: number): string => {
    const a = format === 'tabata' ? null : askedAt(index);
    const ex = a && byId.get(entryOf.get(a.entryId)!.exerciseId);
    return a && ex ? setLabel(ex, a.target, a.unit) : phases[index]?.label ?? '';
  };

  const close = async () => {
    if (working.current) return;
    working.current = true;
    closed.current = true;
    await writes.current;
    await repo.cali.endTimerRun();
    nav(`/session/${session.id}`, { replace: true });
  };
  /** Log what you confirmed; a circuit then goes on to your rest. */
  const answer = (set: AskedSet, amount: number | null) => {
    setFewer(null);
    if (state.answered.includes(set.index)) return;
    send({ type: 'answer', index: set.index });
    if (amount != null) writes.current = writes.current.then(() => repo.cali.logTimed(set.entryId, [{ amount, unit: set.unit }])).catch((e) => console.error('timer: could not log a set', e));
    if (format === 'circuit' && set.index === state.index && state.status !== 'ended') send({ type: 'next' });
  };

  const title = formatLine(format, plan)?.split(' · ')[0] ?? '';
  const scope = dayScope('cali', session.caliFocus);
  const fewerSheet = <FewerSheet asked={fewer} onClose={() => setFewer(null)} onLog={answer} />;
  const slots = entries.flatMap((e) => {
    const ex = byId.get(e.exerciseId);
    return ex ? [{ entry: e, ex, target: e.prescription?.targets[0] ?? 0, unit: e.prescription?.unit ?? ('reps' as const) }] : [];
  });

  if (state.status === 'ready') {
    const workS = scheduleSeconds(format, { ...plan, slots: slots.map(({ entry }) => ({ key: entry.id, label: '', restS: entry.prescription?.restS, workS: entry.prescription ? workSeconds({ ...entry.prescription, perSide: byId.get(entry.exerciseId)?.unilateral ?? false }) : 0 })) });
    return (
      <div className="flex min-h-dvh flex-col" data-day={scope}>
        <PageHeader title={title} subtitle={formatLine(format, plan)?.split(' · ')[1]} back={`/session/${session.id}`} />
        <TimerReady
          format={format} minutes={Math.max(1, Math.round(workS / 60))} onStart={() => send({ type: 'start' })}
          rows={slots.map(({ entry, ex }) => ({ id: entry.id, name: ex.name, target: entry.prescription ? formatTargetText(format, { ...entry.prescription, perSide: ex.unilateral }) : '' }))}
        />
      </div>
    );
  }

  if (state.status === 'ended') {
    const open = openSets(state, phases);
    return (
      <div className="min-h-dvh pb-10" data-day={scope}>
        <PageHeader title="Timer finished" subtitle={formatLine(format, plan) ?? undefined} />
        <div className="px-4 pt-5">
          {format === 'amrap' ? (
            <AmrapResult
              counted={state.rounds} onSkip={() => void close()}
              slots={slots.filter((s) => s.entry.prescription).map((s) => ({ name: exercisePhrase(s.ex), target: s.target, unit: s.unit }))}
              onSave={(rounds, extra) => { if (!closed.current) { closed.current = true; void repo.cali.saveAmrap(session.id, rounds, extra).then(close); } }}
            />
          ) : format === 'tabata' ? (
            <TabataResult
              onSkip={() => void close()}
              rows={slots.map((s) => ({ entryId: s.entry.id, name: s.ex.name, unit: s.ex.measure === 'time_s' ? 's' : 'reps', done: phases.filter((p, i) => p.kind === 'work' && p.slotKey === s.entry.id && i < state.index).length }))}
              onSave={(rows) => {
                if (closed.current) return;
                closed.current = true;
                void (async () => {
                  for (const r of rows) await repo.cali.logTimed(r.entryId, r.values);
                  await close();
                })();
              }}
            />
          ) : (
            <OpenSetsList
              logged={entries.reduce((n, e) => n + e.sets.filter((s) => s.type !== 'warmup' && s.side !== 'r').length, 0)}
              sets={open.flatMap((i) => { const a = askedAt(i); return a ? [{ ...a, place: placeText(format, phases[i]), label: labelOf(i) }] : []; })}
              onDone={(s) => answer(s, s.target)} onFewer={setFewer} onSkip={(s) => answer(s, null)} onClose={() => void close()}
            />
          )}
        </div>
        {fewerSheet}
      </div>
    );
  }

  // Running or paused.
  const phase = view.phase!;
  const paused = state.status === 'paused';
  const asked = format === 'circuit' || format === 'emom' ? askedAt(view.index) : null;
  const answered = state.answered.includes(view.index);
  // After an EMOM set, the rest of the minute is your rest.
  const resting = phase.kind === 'rest' || (format === 'emom' && answered);
  const nextIndex = phases.findIndex((p, i) => i > view.index && p.kind === 'work');
  const nextLabel = nextIndex > 0 ? labelOf(nextIndex) : null;
  const work = phase.kind === 'work' && !resting;
  const line = 'h-16 rounded-2xl border-2 border-current text-[18px] font-bold';
  return (
    <div className={`flex min-h-dvh flex-col ${work && !paused ? 'bg-day text-on-day' : 'bg-bg'}`} data-day={scope} data-testid="interval-timer" data-phase={resting ? 'rest' : phase.kind} data-paused={paused}>
      <header className="safe-top flex min-h-[64px] items-center gap-2 px-4">
        <p className="min-w-0 flex-1 text-[19px] font-bold" data-testid="timer-place">{placeText(format, phase) || title}</p>
        <button onClick={() => setEnding(true)} className="h-12 rounded-full border-2 border-current px-5 text-[16px] font-bold">End</button>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4">
        <h1 aria-live="assertive" data-testid="timer-phase" className="text-center font-display text-[36px] font-bold leading-tight">
          {paused ? 'Paused' : resting ? 'Rest' : phase.kind === 'countdown' ? 'Get ready' : labelOf(view.index)}
        </h1>
        <PhaseClock view={view} idle={phase.seconds == null ? 'Take the time you need, then tap Done.' : undefined} />
        {format === 'amrap' && phase.kind === 'work' && <p className="text-center text-[17px] font-semibold">{slots.map((s) => setLabel(s.ex, s.target, s.unit)).join(' · ')}</p>}
        {nextLabel && <p className="text-center text-[17px] font-semibold" data-testid="timer-next">Next: {nextLabel}</p>}
      </div>
      <div className="safe-bottom"><div className="space-y-3 p-4">
        {asked && phase.kind === 'work' && !answered && (
          <>
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <button onClick={() => setFewer(asked)} className={line}>Fewer…</button>
              <button onClick={() => answer(asked, asked.target)} className={`flex items-center justify-center gap-2 rounded-2xl text-[22px] font-bold ${work && !paused ? 'bg-on-day text-day' : 'bg-btn text-on-btn'}`}><IconCheck size={26} /> Done</button>
            </div>
            <button onClick={() => answer(asked, null)} className="h-12 w-full text-[16px] font-semibold underline underline-offset-4">Skip this set</button>
          </>
        )}
        {format === 'amrap' && phase.kind === 'work' && (
          <div className="grid grid-cols-[2fr_1fr] gap-2">
            <button onClick={() => send({ type: 'round', by: 1 })} className={`h-20 rounded-2xl text-[20px] font-bold ${work && !paused ? 'bg-on-day text-day' : 'bg-btn text-on-btn'}`} data-testid="round-done">Round done · {state.rounds}</button>
            <button onClick={() => send({ type: 'round', by: -1 })} disabled={state.rounds === 0} className="rounded-2xl border-2 border-current text-[16px] font-bold disabled:opacity-50">Undo</button>
          </div>
        )}
        {format === 'circuit' && phase.kind === 'rest' && !paused && <button onClick={() => send({ type: 'next' })} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Skip rest</button>}
        <button onClick={() => send({ type: paused ? 'resume' : 'pause' })} className={`${line} w-full`}>{paused ? 'Resume' : 'Pause'}</button>
      </div></div>
      <ConfirmDialog open={ending} title="End the timer?" confirmLabel="End timer" cancelLabel="Keep going" onCancel={() => setEnding(false)} onConfirm={() => { setEnding(false); send({ type: 'end' }); }}>
        {format === 'circuit' || format === 'emom' ? 'The sets you logged are kept.' : 'You can still save what you did.'}
      </ConfirmDialog>
      {fewerSheet}
    </div>
  );
}

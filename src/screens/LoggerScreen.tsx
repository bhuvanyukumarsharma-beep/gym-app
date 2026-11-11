import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EquipmentGraphic } from '@/components/equipment/EquipmentGraphic';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { HowToLink } from '@/components/HowToLink';
import { PageHeader } from '@/components/PageHeader';
import { SetEditSheet } from '@/components/SetEditSheet';
import { SwapSheet } from '@/components/SwapSheet';
import { IconCheck, IconChevron, IconSwap } from '@/components/ui/Icons';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useExercises, useFormNote, useNow, usePreviousPerformance, useSession, useSessionEntries } from '@/data/hooks';
import { repo } from '@/data/repo';
import { getApparatus } from '@/data/apparatus';
import { muscleLabel } from '@/data/seed';
import { bestE1rm } from '@/domain/e1rm';
import { formatDateShort, formatDuration, formatKg, formatSet } from '@/domain/format';
import { loadLabels, repsLabel, repsStep, weightStep } from '@/domain/inputs';
import { draftFor } from '@/domain/prefill';
import type { SetRow } from '@/types';

/** Log the sets for one exercise. The numbers are pre-filled, so a repeat set is a single tap on Log set. */
export function LoggerScreen() {
  const { sessionId, entryId } = useParams();
  const nav = useNavigate();
  const { session } = useSession(sessionId);
  const { entries, ready: entriesReady } = useSessionEntries(sessionId);
  const { byId, ready: exReady } = useExercises();
  const entry = entries.find((e) => e.id === entryId);
  const exercise = entry ? byId.get(entry.exerciseId) : undefined;
  const prev = usePreviousPerformance(exercise?.id, session);
  const note = useFormNote(exercise?.id);
  const now = useNow();

  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(0);
  const [warmup, setWarmup] = useState(false);
  const [inited, setInited] = useState('');
  const [info, setInfo] = useState(false);
  const [swap, setSwap] = useState(false);
  const [editing, setEditing] = useState<SetRow | undefined>();
  const [saving, setSaving] = useState(false);

  // Pre-fill once per exercise, when last time's numbers have loaded.
  const initKey = entry && exercise && prev.ready ? `${entry.id}:${exercise.id}` : '';
  useEffect(() => {
    if (!initKey || inited === initKey || !entry || !exercise) return;
    const d = draftFor(exercise, entry.sets, prev.value?.sets);
    setWeight(d.weightKg);
    setReps(d.reps);
    setInited(initKey);
  }, [initKey, inited, entry, exercise, prev.value]);

  if (entriesReady && exReady && (!entry || !exercise)) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">This exercise is not in the workout any more.</p>
        <Link to={`/session/${sessionId}`} className="mt-4 inline-block font-semibold underline">Back to workout</Link>
      </div>
    );
  }
  if (!entry || !exercise || !session) return null;

  const labels = loadLabels(exercise);
  const showWeight = exercise.loadType !== 'band';
  const main = getApparatus(exercise.apparatus[0]);
  const nextNumber = entry.sets.length + 1;

  // Rest timer runs from the last set logged anywhere in this workout.
  const lastSetAt = entries.flatMap((e) => e.sets).reduce((m, s) => Math.max(m, Date.parse(s.completedAt)), 0);
  const rest = lastSetAt > 0 && session.status === 'active' ? now - lastSetAt : null;

  const logSet = async () => {
    if (saving || reps <= 0) return;
    setSaving(true);
    try {
      await repo.logSet(entry.id, {
        type: warmup ? 'warmup' : 'working',
        weightKg: exercise.loadType === 'band' || (exercise.loadType === 'bodyweight' && weight === 0) ? null : weight,
        reps: exercise.measure === 'reps' ? reps : null,
        seconds: exercise.measure === 'time_s' ? reps : undefined,
        metres: exercise.measure === 'distance_m' ? reps : undefined,
      });
      setWarmup(false);
      navigator.vibrate?.(12);
    } finally {
      setSaving(false);
    }
  };

  const prevBest = prev.value ? bestE1rm(prev.value.sets) : null;

  return (
    <div className="pb-48" data-day={exercise.day}>
      <PageHeader title={exercise.name} back={`/session/${session.id}`} day={exercise.day} />

      <section className="space-y-3 px-4 pt-4">
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <button onClick={() => setInfo(true)} className="flex w-full items-center gap-3 p-3 text-left">
            <div className="grid w-28 shrink-0 place-items-center rounded-xl bg-raised p-1">
              <EquipmentGraphic id={exercise.apparatus[0]} day={exercise.day} className="w-full" decorative />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[20px] font-bold leading-tight">{main.name}</p>
              <p className="text-[13px] text-muted">{exercise.primary.map(muscleLabel).join(', ')}</p>
              <p className="mt-1 flex items-center gap-0.5 text-[13px] font-semibold">How to spot it and set it up <IconChevron size={14} /></p>
            </div>
          </button>
          <button onClick={() => setSwap(true)} className="flex h-11 w-full items-center justify-center gap-2 border-t border-line text-[14px] font-semibold">
            <IconSwap size={18} /> Machine taken? Swap
          </button>
        </div>

        <p className="text-[15px]">{exercise.cue}</p>
        {note && <p className="rounded-xl bg-raised px-3 py-2 text-[14px]"><span className="font-semibold">My note: </span>{note}</p>}
        <div className="flex flex-wrap gap-2">
          <HowToLink name={exercise.name} />
          <button onClick={() => setInfo(true)} className="h-11 rounded-full border border-line px-4 text-[15px] font-semibold">Notes</button>
        </div>
      </section>

      <section className="mt-5 px-4">
        <div className="rounded-2xl bg-surface p-3">
          <p className="text-[13px] font-semibold text-muted">
            {prev.value ? `Last time · ${formatDateShort(prev.value.date)}` : prev.ready ? 'First time logging this' : 'Last time'}
          </p>
          {prev.value ? (
            <>
              <p className="mt-0.5 text-[15px] font-semibold">{prev.value.sets.map((s) => formatSet(s, exercise)).join(' · ')}</p>
              {prevBest != null && <p className="text-[13px] text-muted">Estimated 1RM {formatKg(Math.round(prevBest * 10) / 10)} kg</p>}
            </>
          ) : (
            prev.ready && <p className="text-[14px] text-muted">The numbers below are only a starting point. Change them to what is on the bar.</p>
          )}
        </div>
      </section>

      {entry.sets.length > 0 && (
        <section className="mt-5 px-4">
          <h2 className="mb-1.5 font-display text-[20px] font-bold">Today</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            {entry.sets.map((s) => (
              <li key={s.id}>
                <button onClick={() => setEditing(s)} className="flex h-14 w-full items-center gap-3 px-4 text-left" aria-label={`Edit set ${s.order + 1}`}>
                  <span className="num w-6 text-[22px] font-bold text-muted">{s.order + 1}</span>
                  <span className="num flex-1 text-[28px] font-bold leading-none">{formatSet(s, exercise)}</span>
                  {s.type === 'warmup' && <span className="rounded-full border border-line px-2 py-0.5 text-[12px] text-muted">warm-up</span>}
                  <span className="grid size-7 place-items-center rounded-full bg-ok text-white"><IconCheck size={16} /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-5 space-y-4 px-4">
        <h2 className="font-display text-[20px] font-bold">Set {nextNumber}</h2>
        {showWeight && <NumberStepper label={labels.label} hint={labels.hint} value={weight} step={weightStep(exercise)} onChange={setWeight} unit="kg" />}
        <NumberStepper label={repsLabel(exercise)} value={reps} step={repsStep(exercise)} onChange={setReps} integer />
        <label className="flex h-11 items-center gap-3 text-[15px]">
          <input type="checkbox" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} className="size-5 accent-[var(--ink)]" />
          This is a warm-up set
        </label>
      </section>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] space-y-2 p-3">
          <button onClick={logSet} disabled={saving || reps <= 0} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-day text-[20px] font-bold text-on-day disabled:opacity-40">
            <IconCheck size={24} /> Log set {nextNumber}
          </button>
          <div className="flex items-center justify-between px-1 text-[13px] text-muted">
            <span>{rest != null ? `Rest ${formatDuration(rest)}` : ''}</span>
            <button onClick={() => nav(`/session/${session.id}`)} className="h-9 px-2 font-semibold text-ink">Done with this exercise</button>
          </div>
        </div>
      </div>

      <ExerciseInfoSheet exercise={exercise} open={info} onClose={() => setInfo(false)} />
      <SwapSheet
        open={swap}
        onClose={() => setSwap(false)}
        entry={entry}
        sessionEntries={entries}
        onSwapped={(id) => {
          setSwap(false);
          nav(`/session/${session.id}/log/${id}`, { replace: true });
        }}
      />
      <SetEditSheet set={editing} exercise={exercise} onClose={() => setEditing(undefined)} />
    </div>
  );
}

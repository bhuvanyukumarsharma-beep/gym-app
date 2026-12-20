import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EquipmentGraphic } from '@/components/equipment/EquipmentGraphic';
import { MovementPictogram } from '@/components/movement/pictograms';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { HowToLink } from '@/components/HowToLink';
import { KeypadSheet } from '@/components/KeypadSheet';
import { MachineNote } from '@/components/MachineNote';
import { BodyMapSheet } from '@/components/bodymap/BodyMapSheet';
import { PageHeader } from '@/components/PageHeader';
import { SetEditSheet } from '@/components/SetEditSheet';
import { SetTypeChip } from '@/components/SetTypeChip';
import { SwapSheet } from '@/components/SwapSheet';
import { SuggestionCard } from '@/components/SuggestionCard';
import { RestClock } from '@/components/RestClock';
import { TargetCard } from '@/components/TargetCard';
import { TodaySets } from '@/components/TodaySets';
import { IconCheck, IconChevron, IconSwap } from '@/components/ui/Icons';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useBodyLogs, useExercises, useFormNote, useGym, useNow, usePreviousPerformance, useSession, useSessionEntries, useSettings, useStackStep, useSuggestions, useTarget, useWakeLock } from '@/data/hooks';
import { repo } from '@/data/repo';
import { getApparatus } from '@/data/apparatus';
import { muscleLabel } from '@/data/seed';
import { MAX_METRES, MAX_REPS, MAX_SECONDS, MAX_WEIGHT_KG } from '@/domain/constants';
import { bodyweightOn } from '@/domain/body';
import { bestE1rm } from '@/domain/calc';
import { formatDateShort, formatKg, formatSet } from '@/domain/format';
import { loadLabels, repsLabel, repsStep } from '@/domain/inputs';
import { nextLoad } from '@/domain/loads';
import { REST_DEFAULT_SECONDS } from '@/domain/pwa';
import { exerciseRowSuggestion, isCaliRule } from '@/domain/rules/engine';
import { draftFor } from '@/domain/prefill';
import { isoDateLocal } from '@/domain/time';
import { nextSetNumber, nextSetType } from '@/domain/session';
import type { SetRow } from '@/types';

type Field = 'weight' | 'reps' | 'repsRight';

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
  const settings = useSettings();
  const { logs: bodyLogs } = useBodyLogs();
  const gym = useGym();
  const suggestions = useSuggestions();
  const stackStepKg = useStackStep(exercise?.id);
  const target = useTarget(exercise, { session, today: isoDateLocal(new Date()) });
  const now = useNow();
  useWakeLock(settings.keepAwake && session?.status === 'active');

  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(0);
  const [repsRight, setRepsRight] = useState(0);
  const [sides, setSides] = useState(false);
  const [setType, setSetType] = useState<SetRow['type']>('working');
  const [typeChosen, setTypeChosen] = useState(false);
  const [inited, setInited] = useState('');
  const [info, setInfo] = useState(false);
  const [swap, setSwap] = useState(false);
  const [editing, setEditing] = useState<{ set: SetRow; focusNote: boolean } | undefined>();
  const [keypad, setKeypad] = useState<Field | null>(null);
  const [saving, setSaving] = useState(false);
  /** The body map sheet. `after: 'next'` means it opened from Done · next exercise, so closing it moves on. */
  const [bm, setBm] = useState<{ mode: 'felt' | 'pain'; after: 'next' | 'stay' } | null>(null);

  // Pre-fill once per exercise, when last time's numbers have loaded.
  const initKey = entry && exercise && prev.ready && target.ready ? `${entry.id}:${exercise.id}` : '';
  useEffect(() => {
    if (!initKey || inited === initKey || !entry || !exercise) return;
    const t = target.result?.status === 'target' ? target.result.target : null;
    const d = draftFor(exercise, entry.sets, prev.value?.sets, t);
    setWeight(d.weightKg);
    setReps(d.reps);
    setRepsRight(d.reps);
    setSides(entry.sets.some((s) => s.side === 'l')); // you were already doing left and right separately
    setInited(initKey);
  }, [initKey, inited, entry, exercise, prev.value, target.result]);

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
  const nextNumber = nextSetNumber(entry.sets);
  const open = session.status === 'active';
  const maxReps = exercise.measure === 'time_s' ? MAX_SECONDS : exercise.measure === 'distance_m' ? MAX_METRES : MAX_REPS;
  const field = exercise.measure === 'time_s' ? 'seconds' : exercise.measure === 'distance_m' ? 'metres' : 'reps';
  const noReps = sides ? reps <= 0 && repsRight <= 0 : reps <= 0;

  // Rest timer runs from the last set logged anywhere in this workout.
  const lastSetAt = entries.flatMap((e) => e.sets).reduce((m, s) => Math.max(m, Date.parse(s.completedAt)), 0);
  const rest = lastSetAt > 0 && open ? now - lastSetAt : null;

  const logSet = async () => {
    if (saving || noReps) return;
    setSaving(true);
    try {
      const base = {
        type: setType,
        typeSource: typeChosen ? ('manual' as const) : ('auto' as const),
        weightKg: exercise.loadType === 'band' || (exercise.loadType === 'bodyweight' && weight === 0) ? null : weight,
      };
      if (sides) await repo.logSides(entry.id, base, reps, repsRight, new Date(), field);
      else {
        await repo.logSet(entry.id, {
          ...base,
          reps: field === 'reps' ? reps : null,
          seconds: field === 'seconds' ? reps : undefined,
          metres: field === 'metres' ? reps : undefined,
        });
      }
      setSetType('working');
      setTypeChosen(false);
      navigator.vibrate?.(12);
    } finally {
      setSaving(false);
    }
  };

  /** Done · next exercise: marks this one done and opens the next card (or goes back to the list after the last). */
  const goNext = () => {
    const next = entries[entries.findIndex((e) => e.id === entry.id) + 1];
    nav(next ? `/session/${session.id}/log/${next.id}` : `/session/${session.id}`, { replace: true });
  };
  const doneNext = async () => {
    await repo.markEntryDone(entry.id);
    // An exercise with sets asks where you felt it (skippable); one without just moves on.
    if (entry.sets.length > 0) setBm({ mode: 'felt', after: 'next' });
    else goNext();
  };

  const keypadValue = keypad === 'weight' ? weight : keypad === 'reps' ? reps : repsRight;
  const applyKeypad = (v: number) => (keypad === 'weight' ? setWeight(v) : keypad === 'reps' ? setReps(v) : setRepsRight(v));
  const prevBest = prev.value ? bestE1rm(prev.value.sets, exercise, bodyweightOn(prev.value.date, bodyLogs)) : null;

  return (
    <div className="pb-52" data-day={exercise.day}>
      <PageHeader title={exercise.name} back={`/session/${session.id}`} day={exercise.day} />

      <section className="space-y-3 px-4 pt-4">
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <button onClick={() => setInfo(true)} className="block w-full p-3 text-left">
            <div className="grid grid-cols-2 gap-2">
              <figure className="rounded-xl bg-raised p-1">
                <EquipmentGraphic id={exercise.apparatus[0]} day={exercise.day} className="w-full" decorative />
                <figcaption className="pb-0.5 text-center text-[11px] font-semibold text-muted">The equipment</figcaption>
              </figure>
              <figure className="rounded-xl bg-raised p-1" data-testid="how-it-moves">
                <MovementPictogram pattern={exercise.pattern} primary={exercise.primary} day={exercise.day} className="w-full" />
                <figcaption className="pb-0.5 text-center text-[11px] font-semibold text-muted">How it moves</figcaption>
              </figure>
            </div>
            <p className="mt-2 font-display text-[20px] font-bold leading-tight">{main.name}</p>
            <p className="text-[13px] text-muted">{exercise.primary.map(muscleLabel).join(', ')}</p>
            <p className="mt-1 flex items-center gap-0.5 text-[13px] font-semibold">How to spot it and set it up <IconChevron size={14} /></p>
          </button>
          <button onClick={() => setSwap(true)} className="flex h-11 w-full items-center justify-center gap-2 border-t border-line text-[14px] font-semibold">
            <IconSwap size={18} /> Machine taken? Swap
          </button>
        </div>

        <MachineNote exercise={exercise} />
        <p className="text-[15px]">{exercise.cue}</p>
        {note && <p className="rounded-xl bg-raised px-3 py-2 text-[14px]"><span className="font-semibold">My note: </span>{note}</p>}
        <div className="flex flex-wrap gap-2">
          <HowToLink name={exercise.name} />
          <button onClick={() => setInfo(true)} className="h-11 rounded-full border border-line px-4 text-[15px] font-semibold">Notes</button>
          <button onClick={() => setBm({ mode: 'felt', after: 'stay' })} className="h-11 rounded-full border border-line px-4 text-[15px] font-semibold">Felt</button>
          <button onClick={() => setBm({ mode: 'pain', after: 'stay' })} className="h-11 rounded-full border border-line px-4 text-[15px] font-semibold">Mark pain</button>
        </div>
      </section>

      <section className="mt-5 space-y-3 px-4">
        {(() => {
          // A gym workout: calisthenics cards belong to the calisthenics side.
          const hint = exerciseRowSuggestion(suggestions.filter((s) => !isCaliRule(s.ruleId)), exercise.id, isoDateLocal(new Date()));
          return hint ? <SuggestionCard suggestion={hint} compact /> : null;
        })()}
        <TargetCard result={target.result} exerciseName={exercise.name} />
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
          <TodaySets
            sets={entry.sets}
            exercise={exercise}
            showRir={settings.rirEnabled && open}
            onEdit={(set, focusNote) => setEditing({ set, focusNote })}
            onRir={(ids, rir) => ids.forEach((id) => void repo.updateSet(id, { rir }))}
          />
        </section>
      )}

      <section className="mt-5 space-y-4 px-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[20px] font-bold">Set {nextNumber}</h2>
          <SetTypeChip type={setType} onCycle={() => { setSetType((t) => nextSetType(t)); setTypeChosen(true); }} />
        </div>
        {showWeight && (
          <NumberStepper label={labels.label} hint={labels.hint} value={weight} step={1} stepFn={(v, dir) => nextLoad(v, { ...exercise, stackStepKg }, gym, dir > 0 ? 'up' : 'down')} onChange={setWeight} unit="kg" max={MAX_WEIGHT_KG} onLongPress={() => setKeypad('weight')} />
        )}
        {sides ? (
          <>
            <NumberStepper label={`Left · ${repsLabel(exercise).replace(' per side', '')}`} value={reps} step={repsStep(exercise)} onChange={setReps} integer max={maxReps} onLongPress={() => setKeypad('reps')} />
            <NumberStepper label={`Right · ${repsLabel(exercise).replace(' per side', '')}`} value={repsRight} step={repsStep(exercise)} onChange={setRepsRight} integer max={maxReps} onLongPress={() => setKeypad('repsRight')} />
          </>
        ) : (
          <NumberStepper label={repsLabel(exercise)} value={reps} step={repsStep(exercise)} onChange={setReps} integer max={maxReps} onLongPress={() => setKeypad('reps')} />
        )}
        {exercise.unilateral && (
          <label className="flex h-12 items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              checked={sides}
              onChange={(e) => {
                setSides(e.target.checked);
                if (e.target.checked) setRepsRight(reps);
              }}
              className="size-5 accent-[var(--ink)]"
            />
            Left and right differ
          </label>
        )}
      </section>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] space-y-2 p-3">
          <button onClick={logSet} disabled={saving || noReps} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-day text-[20px] font-bold text-on-day disabled:opacity-40">
            <IconCheck size={24} /> Log set {nextNumber}
          </button>
          <div className="flex items-center justify-between gap-3 px-1 text-[13px] text-muted">
            <RestClock sinceMs={rest} restSeconds={settings.restSeconds ?? REST_DEFAULT_SECONDS} />
            <button onClick={() => void doneNext()} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold text-ink">Done · next exercise</button>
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
      <BodyMapSheet
        open={bm !== null}
        onClose={() => {
          const after = bm?.after;
          setBm(null);
          if (after === 'next') goNext();
        }}
        sessionId={session.id}
        exercise={exercise}
        entryId={entry.id}
        initialMode={bm?.mode}
        setOrder={nextNumber}
      />
      <SetEditSheet set={editing?.set} focusNote={editing?.focusNote} exercise={exercise} onClose={() => setEditing(undefined)} />
      <KeypadSheet
        open={keypad !== null}
        title={keypad === 'weight' ? labels.label : keypad === 'repsRight' ? `Right · ${repsLabel(exercise)}` : repsLabel(exercise)}
        unit={keypad === 'weight' ? 'kg' : undefined}
        initial={keypadValue}
        decimal={keypad === 'weight'}
        max={keypad === 'weight' ? MAX_WEIGHT_KG : maxReps}
        onDone={applyKeypad}
        onClose={() => setKeypad(null)}
      />
    </div>
  );
}

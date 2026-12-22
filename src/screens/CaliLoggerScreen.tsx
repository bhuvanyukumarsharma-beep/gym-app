import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { KeypadSheet } from '@/components/KeypadSheet';
import { BodyMapSheet } from '@/components/bodymap/BodyMapSheet';
import { PageHeader } from '@/components/PageHeader';
import { SetEditSheet } from '@/components/SetEditSheet';
import { SetTypeChip } from '@/components/SetTypeChip';
import { SwapSheet } from '@/components/SwapSheet';
import { SuggestionCard } from '@/components/SuggestionCard';
import { RestClock } from '@/components/RestClock';
import { TodaySets } from '@/components/TodaySets';
import { HoldTimerSheet } from '@/components/cali/HoldTimerSheet';
import { StepSwitchSheet } from '@/components/cali/StepSwitchSheet';
import { CaliTargetCard } from '@/components/cali/CaliTargetCard';
import { CaliLoggerHeader } from '@/components/cali/CaliLoggerHeader';
import { CaliSetExtras } from '@/components/cali/CaliSetExtras';
import { useCaliDraft } from '@/components/cali/useCaliDraft';
import { RampSetButton, rampFits } from '@/components/cali/session/RampSetButton';
import { IconCheck } from '@/components/ui/Icons';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useEntryRx, useKit, useRefreshSessionRx } from '@/data/caliHooks';
import { useExercises, useFormNote, useGym, useNow, usePreviousPerformance, useSettings, useSuggestions, useWakeLock } from '@/data/hooks';
import { DEFAULT_CALI_SETTINGS, repo, type EntryWithSets } from '@/data/repo';
import { MAX_REPS, MAX_SECONDS, MAX_WEIGHT_KG } from '@/domain/constants';
import { caliSetText, caliSetsText } from '@/domain/cali/format';
import { formatTargetText } from '@/domain/cali/formats';
import { nextInPair, pairOf, pairRestS } from '@/domain/cali/pairs';
import { isTimed } from '@/domain/cali/schedule';
import { rampSet } from '@/domain/cali/warmup';
import type { StepDirection } from '@/domain/cali/stepSwitch';
import { formatDateShort } from '@/domain/format';
import { repsLabel, repsStep } from '@/domain/inputs';
import { REST_DEFAULT_SECONDS } from '@/domain/pwa';
import { exerciseRowSuggestion } from '@/domain/rules/engine';
import { nextSetNumber, nextSetType } from '@/domain/session';
import { isoDateLocal } from '@/domain/time';
import type { Exercise, Session, SetRow } from '@/types';

type Field = 'weight' | 'reps' | 'repsRight';

interface Props {
  session: Session;
  entry: EntryWithSets;
  entries: EntryWithSets[];
  exercise: Exercise;
}

/**
 * The logger for a calisthenics exercise in a calisthenics workout (spec 8): reps or seconds with the hold timer, sides,
 * + Add weight, bands, Form broke down, Too easy / Too hard / Swap, and the target card from the live prescription (C2).
 */
export function CaliLoggerScreen({ session, entry, entries, exercise }: Props) {
  const nav = useNavigate();
  const prev = usePreviousPerformance(exercise.id, session);
  const note = useFormNote(exercise.id);
  const settings = useSettings();
  const cali = { ...DEFAULT_CALI_SETTINGS, ...settings.cali };
  const { kit } = useKit();
  const gym = useGym();
  const suggestions = useSuggestions();
  const now = useNow();
  const { byId } = useExercises();
  const isGtg = session.caliFocus === 'gtg';
  const liveRx = useEntryRx(entry.id);
  const rxData = isGtg ? null : liveRx;
  const rx = rxData?.prescription ?? null;
  useWakeLock(settings.keepAwake && session.status === 'active');
  useRefreshSessionRx(session.id, session.status === 'active', entry.id);

  const meta = exercise.cali!;
  const isHold = exercise.measure === 'time_s';
  const bandLabel = (id: string | undefined) => kit.bands.find((b) => b.id === id)?.label ?? (id ? 'Band' : '');
  const d = useCaliDraft({ entry, exercise, kit, prev, rxData, gtg: isGtg });
  const { reps, setReps, repsRight, setRepsRight, sides, logWith } = d;

  const [info, setInfo] = useState(false);
  const [swap, setSwap] = useState(false);
  const [step, setStep] = useState<StepDirection | undefined>();
  const [timer, setTimer] = useState(false);
  const [editing, setEditing] = useState<{ set: SetRow; focusNote: boolean } | undefined>();
  const [keypad, setKeypad] = useState<Field | null>(null);
  const [bm, setBm] = useState<{ mode: 'felt' | 'pain'; after: 'next' | 'stay' } | null>(null);

  const ramp = useMemo(() => (rx && rxData?.ladder && rx.exerciseId === exercise.id ? rampSet(rx, rxData.ladder, { exercises: byId, kit }) : null), [rx, rxData, exercise.id, byId, kit]);
  const rampEx = ramp && rampFits(session, entry, rxData) ? byId.get(ramp.exerciseId) : undefined;

  const nextNumber = nextSetNumber(entry.sets);
  const open = session.status === 'active';
  const maxReps = isHold ? MAX_SECONDS : MAX_REPS;
  const lastSetAt = entries.flatMap((e) => e.sets).reduce((m, s) => Math.max(m, Date.parse(s.completedAt)), 0);
  const rest = lastSetAt > 0 && open ? now - lastSetAt : null;

  // Pairs (spec 8.4): half the rest after each exercise, and the partner's turn next.
  const inPair = pairOf(entries, entry.id) != null;
  const justLogged = open && lastSetAt > 0 && entry.sets.some((s) => Date.parse(s.completedAt) === lastSetAt);
  const partner = inPair && justLogged ? nextInPair(entries, entry.id) : null;
  const partnerEx = partner && partner.id !== entry.id ? byId.get(partner.exerciseId) : undefined;
  const slotRest = rx?.restS ?? settings.restSeconds ?? REST_DEFAULT_SECONDS;

  /** Move up or step down for today (the swap mechanism: replace when no sets yet, else add after). */
  const switchTo = async (exerciseId: string) => {
    const id = await repo.swapEntry(entry.id, exerciseId);
    nav(`/session/${session.id}/log/${id}`, { replace: true });
  };

  const goNext = () => {
    const next = entries[entries.findIndex((e) => e.id === entry.id) + 1];
    nav(next ? `/session/${session.id}/log/${next.id}` : `/session/${session.id}`, { replace: true });
  };
  const doneNext = async () => {
    await repo.markEntryDone(entry.id);
    if (entry.sets.length > 0) setBm({ mode: 'felt', after: 'next' });
    else goNext();
  };

  const keypadValue = keypad === 'weight' ? d.weight : keypad === 'reps' ? reps : repsRight;
  const applyKeypad = (v: number) => (keypad === 'weight' ? d.setWeight(v) : keypad === 'reps' ? setReps(v) : setRepsRight(v));
  const tags = (s: SetRow) => [s.band ? bandLabel(s.band) : null, s.formBroke ? 'form broke' : null].filter((t): t is string => !!t);
  const amountLabel = repsLabel(exercise);

  return (
    <div className={partnerEx ? 'pb-64' : 'pb-52'} data-day={exercise.day}>
      <PageHeader title={exercise.name} back={`/session/${session.id}`} day={exercise.day} />

      <CaliLoggerHeader
        rir={settings.rirEnabled}
        exercise={exercise}
        rxData={rxData}
        note={note}
        onInfo={() => setInfo(true)}
        onStep={setStep}
        onSwap={() => setSwap(true)}
        onBodyMap={(mode) => setBm({ mode, after: 'stay' })}
      />

      <section className="mt-5 space-y-3 px-4">
        {(() => {
          // Moving up or down a step is what the target card below already says.
          const hint = exerciseRowSuggestion(suggestions.filter((s) => s.ruleId !== 'C1' && s.ruleId !== 'C4'), exercise.id, isoDateLocal(new Date()));
          const canSwitch = open && !isGtg && !entries.some((e) => e.exerciseId === hint?.swapTo);
          return hint ? <SuggestionCard suggestion={hint} compact onSwitch={canSwitch ? (id) => void switchTo(id) : undefined} /> : null;
        })()}
        {rx && (
          <CaliTargetCard
            prescription={rx}
            exercise={exercise}
            byId={byId}
            bandLabel={(id) => bandLabel(id)}
            timedText={isTimed(session.format) && session.format !== 'circuit' ? formatTargetText(session.format, rx) : undefined}
            onSwitch={open ? (id) => void switchTo(id) : undefined}
          />
        )}
        {ramp && rampEx && <RampSetButton entryId={entry.id} ramp={ramp} exercise={rampEx} own={rampEx.id === exercise.id} />}
        {!rx && <div className="rounded-2xl bg-surface p-3" data-testid="cali-last-time">
          <p className="text-[13px] font-semibold text-muted">{prev.value ? `Last time · ${formatDateShort(prev.value.date)}` : prev.ready ? 'First time logging this' : 'Last time'}</p>
          {prev.value ? (
            <p className="mt-0.5 text-[17px] font-semibold">{caliSetsText(prev.value.sets, exercise) || 'Warm-up sets only'}</p>
          ) : (
            prev.ready && <p className="text-[14px] text-muted">Start where it feels controlled. Stop a rep or two before your form breaks.</p>
          )}
        </div>}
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
            format={(s) => caliSetText(s, exercise)}
            tags={tags}
          />
        </section>
      )}

      <section className="mt-5 space-y-4 px-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[20px] font-bold">Set {nextNumber}</h2>
          <SetTypeChip type={d.setType} onCycle={() => d.chooseType(nextSetType(d.setType))} />
        </div>

        {sides ? (
          <>
            <NumberStepper label={`Left · ${amountLabel.replace(' per side', '')}`} value={reps} step={repsStep(exercise)} onChange={setReps} integer max={maxReps} onLongPress={() => setKeypad('reps')} />
            <NumberStepper label={`Right · ${amountLabel.replace(' per side', '')}`} value={repsRight} step={repsStep(exercise)} onChange={setRepsRight} integer max={maxReps} onLongPress={() => setKeypad('repsRight')} />
          </>
        ) : (
          <NumberStepper label={amountLabel} value={reps} step={isHold ? 1 : repsStep(exercise)} onChange={setReps} integer max={maxReps} onLongPress={() => setKeypad('reps')} />
        )}
        {isHold && open && (
          <button onClick={() => setTimer(true)} className="h-14 w-full rounded-2xl border-2 border-day text-[17px] font-bold" data-testid="open-hold-timer">
            Hold timer
          </button>
        )}
        {exercise.unilateral && (
          <label className="flex h-12 items-center gap-3 text-[15px]">
            <input type="checkbox" checked={sides} onChange={(e) => { d.setSides(e.target.checked); if (e.target.checked) setRepsRight(reps); }} className="size-5 accent-[var(--ink)]" />
            Left and right differ
          </label>
        )}

        <CaliSetExtras exercise={exercise} kit={kit} gym={gym} draft={d} onWeightKeypad={() => setKeypad('weight')} />
      </section>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] space-y-2 p-3">
          {partner && partnerEx && (
            <button onClick={() => nav(`/session/${session.id}/log/${partner.id}`, { replace: true })} className="h-12 w-full truncate rounded-xl border-2 border-ink px-3 text-[16px] font-bold" data-testid="next-in-pair">
              Next: {partner.slotKey ? `${partner.slotKey} · ` : ''}{partnerEx.name}
            </button>
          )}
          <button onClick={() => void logWith(reps, repsRight)} disabled={d.saving || d.noValue} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-day text-[20px] font-bold text-on-day disabled:opacity-40">
            <IconCheck size={24} /> Log set {nextNumber}
          </button>
          <div className="flex items-center justify-between gap-3 px-1 text-[13px] text-muted">
            <RestClock sinceMs={rest} restSeconds={inPair ? pairRestS(slotRest, cali.pairRest) : slotRest} />
            <button onClick={() => void doneNext()} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold text-ink">Done · next exercise</button>
          </div>
        </div>
      </div>

      <ExerciseInfoSheet exercise={exercise} open={info} onClose={() => setInfo(false)} />
      <SwapSheet
        cali
        open={swap}
        onClose={() => setSwap(false)}
        entry={entry}
        sessionEntries={entries}
        onSwapped={(id) => {
          setSwap(false);
          nav(`/session/${session.id}/log/${id}`, { replace: true });
        }}
      />
      <StepSwitchSheet
        request={step ? { entry, direction: step } : undefined}
        sessionEntries={entries}
        onClose={() => setStep(undefined)}
        onSwitched={(id) => {
          setStep(undefined);
          nav(`/session/${session.id}/log/${id}`, { replace: true });
        }}
      />
      <HoldTimerSheet
        open={timer}
        exerciseName={exercise.name}
        day={exercise.day}
        config={{ mode: cali.holdCount, countInS: cali.countInS, targetS: reps > 0 ? reps : 0 }}
        sounds={cali.sounds}
        vibration={cali.vibration}
        onStop={(s) => { setReps(s); setRepsRight(s); }}
        onLog={(s) => { setReps(s); setRepsRight(s); void logWith(s, sides ? repsRight : s); }}
        onClose={() => setTimer(false)}
      />
      <BodyMapSheet
        jointsOnTop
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
      <SetEditSheet
        set={editing?.set}
        focusNote={editing?.focusNote}
        exercise={exercise}
        onClose={() => setEditing(undefined)}
        cali={{ addLoadOk: meta.addLoadOk, bands: d.usesBands ? kit.bands : [] }}
      />
      <KeypadSheet
        open={keypad !== null}
        title={keypad === 'weight' ? 'Added weight' : keypad === 'repsRight' ? `Right · ${amountLabel}` : amountLabel}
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

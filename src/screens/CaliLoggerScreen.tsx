import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EquipmentGraphic } from '@/components/equipment/EquipmentGraphic';
import { MovementPictogram } from '@/components/movement/pictograms';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { HowToLink } from '@/components/HowToLink';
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
import { Toggle } from '@/components/ui/Toggle';
import { IconCheck, IconSwap } from '@/components/ui/Icons';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useKit } from '@/data/caliHooks';
import { useFormNote, useGym, useNow, usePreviousPerformance, useSettings, useSuggestions, useWakeLock } from '@/data/hooks';
import { DEFAULT_CALI_SETTINGS, repo, type EntryWithSets } from '@/data/repo';
import { MAX_REPS, MAX_SECONDS, MAX_WEIGHT_KG } from '@/domain/constants';
import { caliSetText, caliSetsText } from '@/domain/cali/format';
import { FAMILY_LABEL, difficultyWord } from '@/domain/cali/picker';
import type { StepDirection } from '@/domain/cali/stepSwitch';
import { formatDateShort, formatKg } from '@/domain/format';
import { repsLabel, repsStep } from '@/domain/inputs';
import { nextLoad } from '@/domain/loads';
import { draftFor } from '@/domain/prefill';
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
 * + Add weight, bands, Form broke down, Too easy / Too hard / Swap. The target card arrives with prescriptions in C2.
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
  useWakeLock(settings.keepAwake && session.status === 'active');

  const meta = exercise.cali!;
  const isHold = exercise.measure === 'time_s';
  const usesBands = meta.needs.some((g) => g.includes('bands')) && kit.bands.length > 0;
  const bandLabel = (id: string | undefined) => kit.bands.find((b) => b.id === id)?.label ?? (id ? 'Band' : '');

  const [weight, setWeight] = useState(0);
  const [showWeight, setShowWeight] = useState(false);
  const [reps, setReps] = useState(0);
  const [repsRight, setRepsRight] = useState(0);
  const [sides, setSides] = useState(false);
  const [band, setBand] = useState<string | undefined>();
  const [formBroke, setFormBroke] = useState(false);
  const [setType, setSetType] = useState<SetRow['type']>('working');
  const [typeChosen, setTypeChosen] = useState(false);
  const [inited, setInited] = useState('');
  const [info, setInfo] = useState(false);
  const [swap, setSwap] = useState(false);
  const [step, setStep] = useState<StepDirection | undefined>();
  const [timer, setTimer] = useState(false);
  const [editing, setEditing] = useState<{ set: SetRow; focusNote: boolean } | undefined>();
  const [keypad, setKeypad] = useState<Field | null>(null);
  const [saving, setSaving] = useState(false);
  const [bm, setBm] = useState<{ mode: 'felt' | 'pain'; after: 'next' | 'stay' } | null>(null);

  // Pre-fill once per exercise (logic 6.4): the last set today, else the same set last time.
  const initKey = prev.ready ? `${entry.id}:${exercise.id}` : '';
  useEffect(() => {
    if (!initKey || inited === initKey) return;
    const d = draftFor(exercise, entry.sets, prev.value?.sets, null);
    const added = d.weightKg > 0 ? d.weightKg : 0;
    setWeight(added);
    setShowWeight(added > 0);
    setReps(d.reps);
    setRepsRight(d.reps);
    setSides(entry.sets.some((s) => s.side === 'l'));
    const lastBand = [...entry.sets].reverse().find((s) => s.band)?.band ?? [...(prev.value?.sets ?? [])].reverse().find((s) => s.band)?.band;
    setBand(lastBand && kit.bands.some((b) => b.id === lastBand) ? lastBand : undefined);
    setInited(initKey);
  }, [initKey, inited, entry.sets, exercise, prev.value, kit.bands]);

  const nextNumber = nextSetNumber(entry.sets);
  const open = session.status === 'active';
  const maxReps = isHold ? MAX_SECONDS : MAX_REPS;
  const field = isHold ? 'seconds' : 'reps';
  const lastSetAt = entries.flatMap((e) => e.sets).reduce((m, s) => Math.max(m, Date.parse(s.completedAt)), 0);
  const rest = lastSetAt > 0 && open ? now - lastSetAt : null;

  const logWith = async (left: number, right: number) => {
    if (saving || (sides ? left <= 0 && right <= 0 : left <= 0)) return;
    setSaving(true);
    try {
      const base = {
        type: setType,
        typeSource: typeChosen ? ('manual' as const) : ('auto' as const),
        weightKg: showWeight && weight > 0 ? weight : null,
        ...(usesBands && band ? { band } : {}),
        ...(formBroke ? { formBroke: true } : {}),
      };
      if (sides) await repo.logSides(entry.id, base, left, right, new Date(), field);
      else await repo.logSet(entry.id, { ...base, reps: isHold ? null : left, seconds: isHold ? left : undefined });
      setSetType('working');
      setTypeChosen(false);
      setFormBroke(false);
      navigator.vibrate?.(12);
    } finally {
      setSaving(false);
    }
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

  const noValue = sides ? reps <= 0 && repsRight <= 0 : reps <= 0;
  const keypadValue = keypad === 'weight' ? weight : keypad === 'reps' ? reps : repsRight;
  const applyKeypad = (v: number) => (keypad === 'weight' ? setWeight(v) : keypad === 'reps' ? setReps(v) : setRepsRight(v));
  const tags = (s: SetRow) => [s.band ? bandLabel(s.band) : null, s.formBroke ? 'form broke' : null].filter((t): t is string => !!t);
  const amountLabel = repsLabel(exercise);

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
            <p className="mt-2 text-[14px] text-muted">{FAMILY_LABEL[meta.family]} · {difficultyWord(meta.difficulty)} · <span className="font-semibold text-ink underline underline-offset-2">Coaching and needs</span></p>
          </button>
          <div className="grid grid-cols-3 border-t border-line text-[14px] font-semibold" data-testid="cali-step-buttons">
            <button onClick={() => setStep('harder')} className="h-12 border-r border-line">Too easy</button>
            <button onClick={() => setStep('easier')} className="h-12 border-r border-line">Too hard</button>
            <button onClick={() => setSwap(true)} className="flex h-12 items-center justify-center gap-1.5"><IconSwap size={18} /> Swap</button>
          </div>
        </div>

        <p className="text-[15px]">{meta.coaching[0] ?? exercise.cue}</p>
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
          const hint = exerciseRowSuggestion(suggestions, exercise.id, isoDateLocal(new Date()));
          return hint ? <SuggestionCard suggestion={hint} compact /> : null;
        })()}
        <div className="rounded-2xl bg-surface p-3" data-testid="cali-last-time">
          <p className="text-[13px] font-semibold text-muted">{prev.value ? `Last time · ${formatDateShort(prev.value.date)}` : prev.ready ? 'First time logging this' : 'Last time'}</p>
          {prev.value ? (
            <p className="mt-0.5 text-[17px] font-semibold">{caliSetsText(prev.value.sets, exercise) || 'Warm-up sets only'}</p>
          ) : (
            prev.ready && <p className="text-[14px] text-muted">Start where it feels controlled. Stop a rep or two before your form breaks.</p>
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
            format={(s) => caliSetText(s, exercise)}
            tags={tags}
          />
        </section>
      )}

      <section className="mt-5 space-y-4 px-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[20px] font-bold">Set {nextNumber}</h2>
          <SetTypeChip type={setType} onCycle={() => { setSetType((t) => nextSetType(t)); setTypeChosen(true); }} />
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
            <input type="checkbox" checked={sides} onChange={(e) => { setSides(e.target.checked); if (e.target.checked) setRepsRight(reps); }} className="size-5 accent-[var(--ink)]" />
            Left and right differ
          </label>
        )}

        {meta.addLoadOk && (showWeight ? (
          <div className="space-y-2">
            <NumberStepper
              label="Added weight"
              hint="a vest, a dip belt or a backpack"
              value={weight}
              step={1}
              stepFn={(v, dir) => nextLoad(v, exercise, gym, dir > 0 ? 'up' : 'down')}
              onChange={(v) => { setWeight(v); if (v <= 0) setShowWeight(false); }}
              unit="kg"
              max={MAX_WEIGHT_KG}
              onLongPress={() => setKeypad('weight')}
            />
            {kit.addedWeightsKg.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-label="Your weights">
                {kit.addedWeightsKg.map((w) => (
                  <button key={w} onClick={() => setWeight(w)} aria-pressed={weight === w} className={`num h-10 rounded-full px-3 text-[15px] font-semibold ${weight === w ? 'bg-btn text-on-btn' : 'border border-line'}`}>+{formatKg(w)}</button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button onClick={() => { setShowWeight(true); if (weight <= 0) setWeight(kit.addedWeightsKg[0] ?? nextLoad(0, exercise, gym, 'up')); }} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold">
            + Add weight
          </button>
        ))}

        {usesBands && (
          <div>
            <p className="mb-1.5 text-[15px] font-semibold">Band</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Band">
              {[{ id: undefined, label: 'No band' }, ...kit.bands].map((b) => (
                <button key={b.id ?? 'none'} role="radio" aria-checked={band === b.id} onClick={() => setBand(b.id)} className={`h-11 rounded-full px-4 text-[14px] font-semibold ${band === b.id ? 'bg-btn text-on-btn' : 'border border-line'}`}>{b.label}</button>
              ))}
            </div>
            <p className="mt-1 text-[13px] text-muted">Strongest first. A lighter band means less help.</p>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-surface">
          <Toggle label="Form broke down" hint={formBroke ? "This set won't count towards moving up." : 'Tick it if the last reps got sloppy.'} on={formBroke} onChange={setFormBroke} />
        </div>
      </section>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] space-y-2 p-3">
          <button onClick={() => void logWith(reps, repsRight)} disabled={saving || noValue} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-day text-[20px] font-bold text-on-day disabled:opacity-40">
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
        cali={{ addLoadOk: meta.addLoadOk, bands: usesBands ? kit.bands : [] }}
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

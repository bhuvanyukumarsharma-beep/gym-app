import { useEffect, useState } from 'react';
import { repo, type EntryWithSets, type PastPerformance } from '@/data/repo';
import type { EntryRx } from '@/data/caliRepo';
import { draftFromPrescription } from '@/domain/cali/prescribe';
import { draftFor } from '@/domain/prefill';
import type { Exercise, KitState, SetRow } from '@/types';

interface Args {
  entry: EntryWithSets;
  exercise: Exercise;
  kit: KitState;
  prev: { ready: boolean; value: PastPerformance | undefined };
  /** undefined while loading, null when there is no prescription. */
  rxData: EntryRx | null | undefined;
  /** Adding to a greasing the groove day: its sets stay out of your numbers. */
  gtg?: boolean;
}

/**
 * The calisthenics logger's next-set draft (logic 6.4) and the Log set action. Pre-fill comes from the prescription, the
 * target for the next set (refilled after each set, so three prescribed sets take three taps); without one, once per
 * exercise from the last set today, else the same set last time.
 */
export function useCaliDraft({ entry, exercise, kit, prev, rxData, gtg }: Args) {
  const isHold = exercise.measure === 'time_s';
  const usesBands = !!exercise.cali?.needs.some((g) => g.includes('bands')) && kit.bands.length > 0;
  const rx = rxData?.prescription ?? null;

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
  const [saving, setSaving] = useState(false);

  const workDone = entry.sets.filter((s) => s.type !== 'warmup' && s.side !== 'r').length;
  const ownRx = rx && rx.exerciseId === exercise.id ? rx : null;
  const initKey = prev.ready && rxData !== undefined ? `${entry.id}:${exercise.id}${ownRx ? `:${workDone}` : ''}` : '';
  useEffect(() => {
    if (!initKey || inited === initKey) return;
    const lastBand = [...entry.sets].reverse().find((s) => s.band)?.band ?? [...(prev.value?.sets ?? [])].reverse().find((s) => s.band)?.band;
    const keepBand = (b: string | undefined) => (b && kit.bands.some((x) => x.id === b) ? b : undefined);
    if (ownRx) {
      const d = draftFromPrescription(ownRx, workDone);
      setReps(d.amount);
      setRepsRight(d.amount);
      const added = d.addedKg ?? (inited ? weight : 0);
      setWeight(added);
      setShowWeight(added > 0);
      setBand(keepBand(d.band ?? lastBand));
    } else {
      const d = draftFor(exercise, entry.sets, prev.value?.sets, null);
      const added = d.weightKg > 0 ? d.weightKg : 0;
      setWeight(added);
      setShowWeight(added > 0);
      setReps(d.reps);
      setRepsRight(d.reps);
      setBand(keepBand(lastBand));
    }
    if (!inited.startsWith(`${entry.id}:${exercise.id}`)) setSides(entry.sets.some((s) => s.side === 'l'));
    setInited(initKey);
  }, [initKey, inited, entry.id, entry.sets, exercise, prev.value, kit.bands, ownRx, workDone, weight]);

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
        ...(gtg ? { gtg: true } : {}),
      };
      const field = isHold ? 'seconds' : 'reps';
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

  return {
    usesBands,
    weight, setWeight, showWeight, setShowWeight,
    reps, setReps, repsRight, setRepsRight,
    sides, setSides, band, setBand, formBroke, setFormBroke,
    setType, chooseType: (t: SetRow['type']) => { setSetType(t); setTypeChosen(true); },
    saving, logWith,
    noValue: sides ? reps <= 0 && repsRight <= 0 : reps <= 0,
  };
}

export type CaliDraft = ReturnType<typeof useCaliDraft>;

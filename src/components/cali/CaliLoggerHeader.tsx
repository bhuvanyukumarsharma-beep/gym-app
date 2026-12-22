import { EquipmentGraphic } from '@/components/equipment/EquipmentGraphic';
import { MovementPictogram } from '@/components/movement/pictograms';
import { HowToLink } from '@/components/HowToLink';
import { IconSwap } from '@/components/ui/Icons';
import { StepBadge } from '@/components/cali/StepBadge';
import type { EntryRx } from '@/data/caliRepo';
import { FAMILY_LABEL, difficultyWord } from '@/domain/cali/picker';
import type { StepDirection } from '@/domain/cali/stepSwitch';
import type { Exercise } from '@/types';
import { HelpTip } from '@/components/cali/HelpTip';
import { GLOSSARY } from '@/data/caliSeed';
import { glossaryTermsIn } from '@/domain/cali/glossary';

interface Props {
  exercise: Exercise;
  rxData: EntryRx | null | undefined;
  note: string | undefined;
  onInfo: () => void;
  onStep: (direction: StepDirection) => void;
  onSwap: () => void;
  onBodyMap: (mode: 'felt' | 'pain') => void;
  /** RIR chips are on: RIR gets a "?" among the words (C8). */
  rir?: boolean;
}

/** The top of the calisthenics logger: equipment and movement, step badge, Too easy / Too hard / Swap, coaching and quick actions. */
export function CaliLoggerHeader({ exercise, rxData, note, onInfo, onStep, onSwap, onBodyMap, rir = false }: Props) {
  const meta = exercise.cali!;
  const pill = 'h-11 rounded-full border border-line px-4 text-[15px] font-semibold';
  const cue = meta.coaching[0] ?? exercise.cue;
  // Words from the glossary in the name or the cue ("Tuck", "Negative", "False grip"), each with a "?" (spec 20.3).
  const words = glossaryTermsIn(GLOSSARY, `${exercise.name}. ${cue}${rir ? '. RIR' : ''}`);
  return (
    <section className="space-y-3 px-4 pt-4">
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <button onClick={onInfo} className="block w-full p-3 text-left">
          <div className="grid grid-cols-2 gap-2">
            <figure className="rounded-xl bg-raised p-1">
              <EquipmentGraphic id={exercise.apparatus[0]} day={exercise.day} className="w-full" decorative />
              <figcaption className="pb-0.5 text-center text-[11px] font-semibold text-muted">The equipment</figcaption>
            </figure>
            <figure className="rounded-xl bg-raised p-1" data-testid="how-it-moves">
              <MovementPictogram pattern={exercise.pattern} iconKey={exercise.iconKey} exerciseId={exercise.id} primary={exercise.primary} day={exercise.day} className="w-full" />
              <figcaption className="pb-0.5 text-center text-[11px] font-semibold text-muted">How it moves</figcaption>
            </figure>
          </div>
          <p className="mt-2 text-[14px] text-muted">{FAMILY_LABEL[meta.family]} · {difficultyWord(meta.difficulty)} · <span className="font-semibold text-ink underline underline-offset-2">Coaching and needs</span></p>
          {rxData?.ladder && rxData.stepIdx != null && (
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <StepBadge ladder={rxData.ladder} idx={rxData.stepIdx} ready={!!rxData.status?.readyToMoveUp && rxData.status.workingIdx === rxData.stepIdx} />
              <span className="text-[12px] text-muted">{rxData.ladder.name}</span>
            </div>
          )}
        </button>
        <div className="grid grid-cols-3 border-t border-line text-[14px] font-semibold" data-testid="cali-step-buttons">
          <button onClick={() => onStep('harder')} className="h-12 border-r border-line">Too easy</button>
          <button onClick={() => onStep('easier')} className="h-12 border-r border-line">Too hard</button>
          <button onClick={onSwap} className="flex h-12 items-center justify-center gap-1.5"><IconSwap size={18} /> Swap</button>
        </div>
      </div>

      <p className="text-[15px]">{cue}</p>
      {note && <p className="rounded-xl bg-raised px-3 py-2 text-[14px]"><span className="font-semibold">My note: </span>{note}</p>}
      <div className="flex flex-wrap gap-2">
        <HowToLink name={exercise.name} />
        <button onClick={onInfo} className={pill}>Notes</button>
        <button onClick={() => onBodyMap('felt')} className={pill}>Felt</button>
        <button onClick={() => onBodyMap('pain')} className={pill}>Mark pain</button>
        {words.map((w) => <HelpTip key={w.term} term={w.term} withTerm />)}
      </div>
    </section>
  );
}

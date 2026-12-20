import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { RX_EXPLAIN, RX_LABEL, targetSentence, type Prescription } from '@/domain/cali/prescribe';
import { exercisePhrase } from '@/domain/cali/format';
import type { Exercise } from '@/types';

interface Props {
  prescription: Prescription;
  /** Today's exercise. When the prescription names another one (move up, step down), a switch button shows. */
  exercise: Exercise;
  byId: ReadonlyMap<string, Exercise>;
  bandLabel: (id: string) => string;
  /** A timed workout's target in its own words: "7 reps, 5 times". */
  timedText?: string;
  /** Switch today's entry to the prescribed exercise. Absent in a finished workout. */
  onSwitch?: (exerciseId: string) => void;
}

/**
 * The calisthenics target card (spec 8.1): "Target: 3 × 8–12. Last time 10, 9, 8. Aim for 10, 9, 9." with Why?, in the same look
 * as the gym target card. Moving up or down names the new step and offers to switch today's exercise.
 */
export function CaliTargetCard({ prescription: p, exercise, byId, bandLabel, timedText, onSwitch }: Props) {
  const [why, setWhy] = useState(false);
  const name = (id: string) => {
    const ex = byId.get(id);
    return ex ? exercisePhrase(ex) : id;
  };
  const other = p.exerciseId !== exercise.id ? byId.get(p.exerciseId) : undefined;

  return (
    <>
      <div className="rounded-2xl border-2 border-day bg-surface p-3" data-testid="cali-target-card" data-rule={p.ruleId}>
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-[13px] font-semibold text-muted">Target · {RX_LABEL[p.ruleId]}</p>
          <button onClick={() => setWhy(true)} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold">Why?</button>
        </div>
        {other ? (
          <>
            <p className="mt-1 text-[18px] font-bold leading-snug" data-testid="target-move">
              {p.ruleId === 'C1' ? 'Next step' : 'For now'}: {other.name}
            </p>
            <p className="mt-1 text-[15px]">{targetSentence(p, { name, bandLabel })}</p>
            {onSwitch && (
              <button onClick={() => onSwitch(other.id)} className="mt-3 h-12 w-full rounded-xl bg-btn text-[16px] font-bold text-on-btn" data-testid="target-switch">
                Switch to {exercisePhrase(other)} for today
              </button>
            )}
          </>
        ) : (
          <p className="mt-1 text-[17px] font-semibold leading-snug" data-testid="target-sentence">{timedText ? `Target: ${timedText}.` : targetSentence(p, { name, bandLabel })}</p>
        )}
        {p.tempo && <p className="mt-1 text-[14px] text-muted">Tempo: {p.tempo}</p>}
        {p.caution && <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[14px]" role="note">{p.caution}</p>}
      </div>
      <Sheet open={why} onClose={() => setWhy(false)} title="Why this target?" subtitle={exercise.name}>
        <ul className="space-y-2" data-testid="why-lines">
          {p.why.map((w) => (
            <li key={w} className="rounded-2xl bg-raised px-3 py-2.5 text-[15px]">{w}</li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] text-muted">{RX_EXPLAIN[p.ruleId]}</p>
        <p className="mt-2 text-[13px] text-muted">It is only a suggestion. Log what you actually do and the next target follows that.</p>
      </Sheet>
    </>
  );
}

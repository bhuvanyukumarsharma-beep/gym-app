// One exercise of a plan session in the plan editor (calisthenics spec 14.4): sets, rest, pair letter, optional, remove.
import { useState } from 'react';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { Toggle } from '@/components/ui/Toggle';
import { CALI_EDIT_MAX_SETS, CALI_EDIT_REST_MAX_S, CALI_EDIT_REST_STEP_S, CALI_PAIR_LETTERS } from '@/domain/cali/constants';
import { removeSlot, sameSets, setPair, updateSlot } from '@/domain/cali/planEdit';
import { TRAINING_LEVEL_WORD } from '@/domain/cali/tests';
import type { TemplateSession, TemplateSlot, TrainingLevel } from '@/types';

const LEVELS: TrainingLevel[] = ['beginner', 'intermediate', 'advanced'];

interface Props {
  session: TemplateSession;
  slot: TemplateSlot;
  level: TrainingLevel;
  /** A circuit, EMOM or AMRAP: its rounds decide the sets, the rest and the order. */
  rounds: boolean;
  onEdit: (change: (s: TemplateSession) => TemplateSession) => void;
  onClose: () => void;
}

export function SlotSheet({ session, slot, level, rounds, onEdit, onClose }: Props) {
  const [perLevel, setPerLevel] = useState(false);
  const setSets = (sets: TemplateSlot['sets']) => onEdit((s) => updateSlot(s, slot.key, { sets }));
  const clamp = (n: number) => Math.max(1, Math.min(CALI_EDIT_MAX_SETS, n));
  const last = session.slots.length < 2;
  const letters = [null, ...CALI_PAIR_LETTERS];
  return (
    <div className="space-y-5" data-testid="slot-sheet">
      {rounds && <p className="rounded-xl bg-raised px-3 py-2 text-[14px]">This session runs in rounds, so the sets and rest come from the session.</p>}
      {!rounds && (
        <>
          <div>
            {perLevel ? (
              <div className="space-y-3">
                {LEVELS.map((l) => (
                  <NumberStepper key={l} label={`${TRAINING_LEVEL_WORD[l]} sets`} hint={l === level ? 'Your level' : undefined} value={slot.sets[l]} step={1} integer max={CALI_EDIT_MAX_SETS} onChange={(n) => setSets({ ...slot.sets, [l]: clamp(n) })} />
                ))}
              </div>
            ) : (
              <NumberStepper label="Sets" value={slot.sets[level]} step={1} integer max={CALI_EDIT_MAX_SETS} onChange={(n) => setSets(sameSets(n))} />
            )}
            <button aria-pressed={perLevel} onClick={() => setPerLevel(!perLevel)} className="mt-1 min-h-12 text-[14px] font-semibold underline underline-offset-2">
              {perLevel ? 'Same for every level' : 'Different per level'}
            </button>
          </div>
          <NumberStepper
            label="Rest"
            unit="seconds"
            value={slot.restS}
            step={CALI_EDIT_REST_STEP_S}
            integer
            max={CALI_EDIT_REST_MAX_S}
            onChange={(restS) => onEdit((s) => updateSlot(s, slot.key, { restS }))}
          />
          <div>
            <h3 className="text-[15px] font-semibold">Pair</h3>
            <p className="mb-2 text-[13px] text-muted">Two exercises with the same letter are done back to back.</p>
            <div role="radiogroup" aria-label="Pair" className="grid grid-cols-6 gap-1.5">
              {letters.map((p) => {
                const on = (slot.pair ?? null) === p;
                return (
                  <button
                    key={p ?? 'none'}
                    role="radio"
                    aria-checked={on}
                    aria-label={p ? `Pair ${p}` : 'No pair'}
                    // A new pair moves the exercise next to its partner, so the sheet closes to show where it went.
                    onClick={() => { if (!on) { onEdit((s) => setPair(s, slot.key, p)); onClose(); } }}
                    className={`h-12 rounded-xl text-[15px] font-semibold ${on ? 'bg-btn text-on-btn' : 'bg-raised'}`}
                  >
                    {p ?? 'None'}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
      <div className="overflow-hidden rounded-2xl bg-raised">
        <Toggle label="Optional" hint="Marked as optional in the workout. Skip it on days you are short of time." on={!!slot.optional} onChange={(optional) => onEdit((s) => updateSlot(s, slot.key, { optional }))} />
      </div>
      <div>
        <button disabled={last} onClick={() => { onEdit((s) => removeSlot(s, slot.key)); onClose(); }} className="h-14 w-full rounded-2xl border border-line text-[16px] font-semibold text-danger disabled:text-muted disabled:opacity-60">
          Remove from this session
        </button>
        {last && <p className="mt-1 text-center text-[13px] text-muted">A session needs at least one exercise.</p>}
      </div>
    </div>
  );
}

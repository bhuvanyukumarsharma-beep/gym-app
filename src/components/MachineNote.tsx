import { useState } from 'react';
import { Sheet } from './ui/Sheet';
import { IconNote } from './ui/Icons';
import { useGym, useMachineNote, useStackStep } from '@/data/hooks';
import { formatKg } from '@/domain/format';
import { repo } from '@/data/repo';
import type { Exercise } from '@/types';

/** The seat height, pin position or machine number you use at your gym. One line under the equipment card; tap to edit. */
export function MachineNote({ exercise }: { exercise: Pick<Exercise, 'id' | 'name' | 'day' | 'equipment' | 'loadType'> }) {
  const note = useMachineNote(exercise.id);
  const saved = useStackStep(exercise.id);
  const gym = useGym();
  const [stepText, setStepText] = useState('');
  // Only stacks have a pin step; dumbbells and plates follow My gym.
  const stacked = exercise.equipment === 'machine' || exercise.equipment === 'cable' || exercise.loadType === 'assisted';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');

  const show = () => {
    setText(note);
    setStepText(saved != null ? formatKg(saved) : '');
    setOpen(true);
  };
  const save = async (value: string) => {
    await repo.setMachineNote(exercise.id, value);
    if (stacked) await repo.setStackStep(exercise.id, stepText.trim() === '' ? null : Number(stepText.replace(',', '.')));
    setOpen(false);
  };

  return (
    <>
      <button onClick={show} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-raised px-3 text-left text-[14px]">
        <IconNote size={18} className="shrink-0 text-muted" />
        {note ? (
          <span className="min-w-0 flex-1 truncate"><span className="font-semibold">Machine: </span>{note}</span>
        ) : (
          <span className="font-semibold text-muted">Add machine note</span>
        )}
        {note && <span className="shrink-0 text-[13px] text-muted">Edit</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Machine note" subtitle={exercise.name} day={exercise.day}>
        <label className="block text-sm font-semibold text-muted" htmlFor="machine-note">What to set up next time</label>
        <textarea
          id="machine-note"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Leg press 2 · seat 4 · feet high"
          className="mt-1.5 w-full rounded-xl border border-line bg-bg p-3 text-[16px] outline-none focus:border-ink"
        />
        {stacked && (
          <label className="mt-3 block text-sm font-semibold text-muted">
            Weight step on this machine (kg)
            <input
              inputMode="decimal"
              value={stepText}
              onChange={(e) => setStepText(e.target.value)}
              placeholder={`Blank = ${formatKg(gym.defaultStackStepKg)} from My gym`}
              className="num mt-1.5 h-12 w-full rounded-xl border border-line bg-bg px-3 text-[18px] font-normal text-ink outline-none focus:border-ink"
            />
          </label>
        )}
        <div className="mt-3 flex gap-3">
          {note && <button onClick={() => void save('')} className="h-12 rounded-xl border border-line px-5 font-semibold">Clear</button>}
          <button onClick={() => void save(text)} className="h-12 flex-1 rounded-xl bg-btn font-bold text-on-btn">Save</button>
        </div>
      </Sheet>
    </>
  );
}

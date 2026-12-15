import { useState } from 'react';
import { EquipmentGraphic } from './equipment/EquipmentGraphic';
import { IconClose, IconPlus } from './ui/Icons';
import { Sheet } from './ui/Sheet';
import { APPARATUS, GYM_APPARATUS_IDS, getApparatus } from '@/data/apparatus';
import type { ApparatusId, ExerciseDay } from '@/types';

interface Props {
  /** First = the main machine or station, the rest = extras (bench, barbell...). */
  value: ApparatusId[];
  onChange: (next: ApparatusId[]) => void;
  day?: ExerciseDay;
  error?: string;
}

/** Choose the machine from pictures: one main machine or station, plus anything else you need. */
export function MachinePicker({ value, onChange, day, error }: Props) {
  const [open, setOpen] = useState<'main' | 'extra' | null>(null);
  const [main, ...extras] = value;
  const known = (id: string) => !!APPARATUS[id];

  const grid = (selected: (id: string) => boolean, onPick: (id: string) => void) => (
    <ul className="grid grid-cols-3 gap-2">
      {GYM_APPARATUS_IDS.map((id) => (
        <li key={id}>
          <button
            onClick={() => onPick(id)}
            aria-pressed={selected(id)}
            className={`flex min-h-[96px] w-full flex-col items-center gap-1 rounded-xl border-2 p-1.5 text-center ${selected(id) ? 'border-ink bg-raised' : 'border-transparent bg-raised'}`}
          >
            <EquipmentGraphic id={id} day={day} className="w-full" decorative />
            <span className="text-[12px] font-semibold leading-tight">{getApparatus(id).name}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div>
      <button onClick={() => setOpen('main')} className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl border border-line bg-surface p-2 text-left">
        {main && known(main) ? (
          <>
            <span className="w-20 shrink-0 rounded-xl bg-raised p-1" data-day={day}><EquipmentGraphic id={main} day={day} className="w-full" decorative /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-tight">{getApparatus(main).name}</span>
              <span className="text-[13px] text-muted">Tap to change the machine</span>
            </span>
          </>
        ) : (
          <span className="px-2 font-semibold">Choose the machine or station</span>
        )}
      </button>
      {error && <p role="alert" className="mt-1.5 text-[13px] font-semibold text-danger">{error}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold text-muted">Also needs</span>
        {extras.filter(known).map((id) => (
          <span key={id} className="flex h-10 items-center gap-1 rounded-full border border-line bg-surface pl-3 text-[14px]">
            {getApparatus(id).name}
            <button onClick={() => onChange(value.filter((v) => v !== id))} aria-label={`Remove ${getApparatus(id).name}`} className="grid size-10 place-items-center text-muted"><IconClose size={16} /></button>
          </span>
        ))}
        <button onClick={() => setOpen('extra')} className="flex h-10 items-center gap-1 rounded-full border border-line px-3 text-[14px] font-semibold"><IconPlus size={16} /> Add</button>
      </div>

      <Sheet open={open === 'main'} onClose={() => setOpen(null)} title="Choose the machine" subtitle="The picture shows in lists and on the exercise card." day={day}>
        {grid((id) => id === main, (id) => { onChange([id, ...extras.filter((x) => x !== id)]); setOpen(null); })}
      </Sheet>
      <Sheet open={open === 'extra'} onClose={() => setOpen(null)} title="What else do you need?" subtitle="Bench, barbell, dumbbells... tap to add or remove." day={day}>
        {grid(
          (id) => extras.includes(id),
          (id) => {
            if (id === main) return;
            onChange(extras.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
          },
        )}
        <button onClick={() => setOpen(null)} className="mt-4 h-12 w-full rounded-xl bg-btn font-semibold text-on-btn">Done</button>
      </Sheet>
    </div>
  );
}

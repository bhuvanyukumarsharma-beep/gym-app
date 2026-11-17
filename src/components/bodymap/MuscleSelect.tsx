import { useState } from 'react';
import { BodyMap } from './BodyMap';
import type { BodyView } from './shapes';
import { MuscleChecklist } from '@/components/MuscleChecklist';
import { nextSelection } from '@/domain/bodymap';
import type { MuscleId } from '@/types';

interface Props {
  primary: MuscleId[];
  secondary: MuscleId[];
  onChange: (primary: MuscleId[], secondary: MuscleId[]) => void;
  error?: string;
}

const seg = (on: boolean) => `h-12 flex-1 rounded-xl text-[15px] font-semibold ${on ? 'bg-btn text-on-btn' : 'text-muted'}`;

/** Custom exercise form: tap the body to choose Main, then Also, then none. The List is the same choice as rows. */
export function MuscleSelect({ primary, secondary, onChange, error }: Props) {
  const [view, setView] = useState<BodyView | 'list'>('front');
  const selection: Partial<Record<MuscleId, 'primary' | 'secondary'>> = {};
  for (const m of secondary) selection[m] = 'secondary';
  for (const m of primary) selection[m] = 'primary';

  const tap = (id: MuscleId) => {
    const next = nextSelection(selection[id]);
    const p = primary.filter((m) => m !== id);
    const s = secondary.filter((m) => m !== id);
    onChange(next === 'primary' ? [...p, id] : p, next === 'secondary' ? [...s, id] : s);
  };

  return (
    <div className="space-y-2">
      <div role="tablist" aria-label="View" className="flex gap-1 rounded-2xl bg-raised p-1">
        {(['front', 'back', 'list'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={seg(view === v)}>{v === 'front' ? 'Front' : v === 'back' ? 'Back' : 'List'}</button>
        ))}
      </div>
      {view === 'list' ? (
        <MuscleChecklist primary={primary} secondary={secondary} onChange={onChange} error={error} />
      ) : (
        <>
          <BodyMap view={view} mode="select" selection={selection} onMuscleTap={tap} />
          <p className="text-center text-[13px] text-muted">Tap once for Main (solid), twice for Also (dashed), three times to clear.</p>
          {error && <p role="alert" className="text-[13px] font-semibold text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}

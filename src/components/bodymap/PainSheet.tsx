import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { repo } from '@/data/repo';
import { muscleLabel } from '@/data/seed';
import { jointLabel, painSafetyMessage } from '@/domain/pain';
import type { JointId, MuscleId, PainMark, PainSide, PainType } from '@/types';

/** What was tapped, or an existing mark to edit. */
export type PainTarget =
  | { mode: 'new'; kind: 'muscle' | 'joint'; locationId: MuscleId | JointId; side: PainSide | null }
  | { mode: 'edit'; mark: PainMark };

interface Props {
  target: PainTarget | null;
  onClose: () => void;
  sessionId: string;
  entryId: string | null;
  /** The set in progress, offered as the set number. */
  setOrder?: number;
}

const SEVERITY: { v: 1 | 2 | 3; label: string }[] = [
  { v: 1, label: 'Mild' },
  { v: 2, label: 'Moderate' },
  { v: 3, label: 'Sharp' },
];
const SIDES: { v: PainSide; label: string }[] = [
  { v: 'l', label: 'Left' },
  { v: 'r', label: 'Right' },
  { v: 'both', label: 'Both' },
];
const TYPES: { v: PainType; label: string }[] = [
  { v: 'strain', label: 'Muscle pull or strain' },
  { v: 'joint', label: 'Joint pain' },
  { v: 'tingling', label: 'Tingling or numbness' },
];

function Chips<T extends string | number>({ label, options, value, onChange }: { label: string; options: { v: T; label: string }[]; value: T | undefined; onChange: (v: T | undefined) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-muted">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.v;
          return (
            <button key={String(o.v)} role="radio" aria-checked={on} onClick={() => onChange(on ? undefined : o.v)} className={`h-12 rounded-xl border px-4 text-[15px] font-semibold ${on ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Pain sheet (spec 3.5): severity, side, optional type and note. Saving a sharp mark or tingling shows the safety message. */
export function PainSheet({ target, onClose, sessionId, entryId, setOrder }: Props) {
  const [severity, setSeverity] = useState<1 | 2 | 3 | undefined>();
  const [side, setSide] = useState<PainSide | undefined>();
  const [type, setType] = useState<PainType | undefined>();
  const [note, setNote] = useState('');
  const [set, setSet] = useState('');
  const [safety, setSafety] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setSafety(null);
    if (target.mode === 'edit') {
      const m = target.mark;
      setSeverity(m.severity); setSide(m.side ?? undefined); setType(m.type); setNote(m.note ?? ''); setSet(m.setOrder ? String(m.setOrder) : '');
    } else {
      setSeverity(undefined); setSide(target.side ?? undefined); setType(undefined); setNote(''); setSet(setOrder ? String(setOrder) : '');
    }
  }, [target, setOrder]);

  if (!target) return null;
  const kind = target.mode === 'edit' ? target.mark.kind : target.kind;
  const loc = target.mode === 'edit' ? target.mark.locationId : target.locationId;
  const single = kind === 'joint' && (loc === 'neck' || loc === 'lower_spine');
  const title = kind === 'joint' ? jointLabel(loc as JointId, single ? null : side ?? null) : `${muscleLabel(loc)}${side && side !== 'both' ? `, ${side === 'l' ? 'left' : 'right'}` : ''}`;
  const ready = severity !== undefined && (single || side !== undefined);
  const setNum = Number.parseInt(set, 10);

  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    try {
      const fields = { severity, type, note, setOrder: Number.isFinite(setNum) && setNum > 0 ? setNum : undefined };
      if (target.mode === 'edit') await repo.updatePain(target.mark.id, { ...fields, side: single ? null : side ?? null, type });
      else await repo.addPain({ kind, locationId: loc, side: single ? null : side ?? null, ...fields }, { sessionId, entryId });
      const msg = painSafetyMessage({ severity, type });
      if (msg) setSafety(msg);
      else onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Sheet open onClose={onClose} title={safety ? 'Please read this' : `Pain · ${title}`} subtitle={safety ? undefined : target.mode === 'edit' ? 'Edit or delete this mark' : 'How does it feel?'}>
        {safety ? (
          <div className="space-y-4">
            <p role="alert" className="rounded-xl border border-danger px-4 py-3 text-[16px]">{safety}</p>
            <button onClick={onClose} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">OK</button>
          </div>
        ) : (
          <div className="space-y-4">
            <Chips label="Severity" options={SEVERITY} value={severity} onChange={(v) => setSeverity(v ?? severity)} />
            {!single && <Chips label="Side" options={SIDES} value={side} onChange={(v) => setSide(v ?? side)} />}
            <Chips label="Type (optional)" options={TYPES} value={type} onChange={setType} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-muted">Set number (optional)</span>
              <input inputMode="numeric" value={set} onChange={(e) => setSet(e.target.value.replace(/\D/g, '').slice(0, 2))} className="h-12 w-24 rounded-xl border border-line bg-surface px-3 text-[17px]" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-muted">Note (optional)</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[16px]" />
            </label>
            <p className="text-[13px] text-muted">Normal next-day soreness is a dull ache that fades in a few days, so don't log it here.</p>
            <div className="flex gap-2">
              {target.mode === 'edit' && (
                <button onClick={() => setConfirmDelete(true)} className="h-14 rounded-2xl border border-danger px-5 text-[16px] font-semibold text-danger">Delete</button>
              )}
              <button onClick={() => void save()} disabled={!ready || saving} className="h-14 flex-1 rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">
                Save pain mark
              </button>
            </div>
          </div>
        )}
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Delete this pain mark?"
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (target.mode === 'edit') await repo.deletePain(target.mark.id);
          setConfirmDelete(false);
          onClose();
        }}
      >
        It will be removed from your pain history.
      </ConfirmDialog>
    </>
  );
}

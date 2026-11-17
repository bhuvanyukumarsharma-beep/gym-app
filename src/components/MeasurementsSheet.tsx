import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { repo } from '@/data/repo';
import { MEASUREMENTS, MEASUREMENT_MAX_CM, MEASUREMENT_MIN_CM } from '@/domain/constants';
import type { MeasurementKey } from '@/domain/bodytrend';

type Last = Partial<Record<MeasurementKey, number>>;

/** Waist, chest, arm and thigh in cm. Every field is optional; blank ones are not saved. */
export function MeasurementsSheet({ open, onClose, last }: { open: boolean; onClose: () => void; last: Last }) {
  const [text, setText] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setText({});
      setError(null);
    }
  }, [open]);

  const save = async () => {
    const values: Last = {};
    for (const { key, label } of MEASUREMENTS) {
      const raw = (text[key] ?? '').trim().replace(',', '.');
      if (raw === '') continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < MEASUREMENT_MIN_CM || n > MEASUREMENT_MAX_CM) {
        setError(`${label}: enter a number from ${MEASUREMENT_MIN_CM} to ${MEASUREMENT_MAX_CM} cm, or leave it blank.`);
        return;
      }
      values[key] = n;
    }
    if (Object.keys(values).length === 0) {
      setError('Type at least one measurement, or cancel.');
      return;
    }
    await repo.saveMeasurements(values);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Measurements" subtitle="In cm, every week or two, at the same spot. All optional.">
      <div className="space-y-3">
        {MEASUREMENTS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-3">
            <span className="w-20 text-[15px] font-semibold">{label}</span>
            <input
              inputMode="decimal"
              value={text[key] ?? ''}
              onChange={(e) => setText((t) => ({ ...t, [key]: e.target.value }))}
              placeholder={last[key] != null ? `Last: ${last[key]}` : 'cm'}
              className="num h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[18px]"
            />
            <span className="text-muted">cm</span>
          </label>
        ))}
        {error && <p role="alert" className="rounded-xl bg-danger/15 px-3 py-2 text-[14px]">{error}</p>}
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="h-14 rounded-2xl border border-line px-6 text-[16px] font-semibold">Cancel</button>
          <button onClick={() => void save()} className="h-14 flex-1 rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Save</button>
        </div>
      </div>
    </Sheet>
  );
}

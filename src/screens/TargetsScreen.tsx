import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useRegions, useSettings } from '@/data/hooks';
import { MUSCLES } from '@/data/seed';
import { repo } from '@/data/repo';
import { GROUP_LABEL } from '@/domain/constants';
import { isOverridden } from '@/domain/targets';
import type { MuscleRegion } from '@/types';

/** One region: its minimum and maximum weekly sets. Saved when you leave a box; blank or the defaults go back to the library's. */
function TargetRow({ region, original, overridden }: { region: MuscleRegion; original: MuscleRegion; overridden: boolean }) {
  const [min, setMin] = useState(String(region.targetMin));
  const [max, setMax] = useState(String(region.targetMax));
  const [error, setError] = useState<string | null>(null);
  // Follow the saved value, but never overwrite a box you are in the middle of changing.
  const editing = useRef(false);
  useEffect(() => {
    if (editing.current) return;
    setMin(String(region.targetMin));
    setMax(String(region.targetMax));
  }, [region.targetMin, region.targetMax]);

  const save = async () => {
    const lo = Number(min.replace(',', '.'));
    const hi = Number(max.replace(',', '.'));
    if (lo === region.targetMin && hi === region.targetMax) {
      editing.current = false;
      return; // nothing changed (an error from the last try stays until you edit)
    }
    const r = await repo.setTarget(region.id, { min: lo, max: hi });
    editing.current = false;
    setError(r.ok ? null : r.error);
    // A refused value goes back to what is saved once you have seen why.
    if (!r.ok) {
      setMin(String(region.targetMin));
      setMax(String(region.targetMax));
    }
  };
  // Save when focus leaves the row (not when it moves from the minimum box to the maximum box).
  const leave = (e: React.FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void save();
  };

  return (
    <li className="border-b border-line px-3 py-2 last:border-b-0" data-testid={`target-${region.id}`} onBlur={leave}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{region.label}</span>
          <span className="text-[12px] text-muted">{overridden ? `Yours · library says ${original.targetMin}–${original.targetMax}` : `Library: ${original.targetMin}–${original.targetMax}`}</span>
        </span>
        <input inputMode="numeric" aria-label={`${region.label} minimum sets`} value={min} onChange={(e) => { editing.current = true; setMin(e.target.value); setError(null); }} className="num h-12 w-16 rounded-xl border border-line bg-bg px-2 text-center text-[18px]" />
        <span aria-hidden className="text-muted">–</span>
        <input inputMode="numeric" aria-label={`${region.label} maximum sets`} value={max} onChange={(e) => { editing.current = true; setMax(e.target.value); setError(null); }} className="num h-12 w-16 rounded-xl border border-line bg-bg px-2 text-center text-[18px]" />
        {overridden && <button onClick={() => void repo.setTarget(region.id, null)} aria-label={`Reset ${region.label} to the library's target`} className="grid size-12 shrink-0 place-items-center rounded-xl border border-line text-[15px] font-semibold">↺</button>}
      </div>
      {error && <p role="alert" className="mt-1 text-[13px] font-semibold text-danger">{error}</p>}
    </li>
  );
}

/** Settings → Muscle targets: weekly effective sets per muscle region. They colour the heat maps and drive the weekly findings. */
export function TargetsScreen() {
  const regions = useRegions();
  const { targetOverrides } = useSettings();
  const [resetting, setResetting] = useState(false);
  const any = Object.keys(targetOverrides ?? {}).length > 0;

  return (
    <div className="pb-10">
      <PageHeader title="Muscle targets" back="/settings" subtitle="Weekly sets for each muscle" />
      <div className="space-y-5 px-4 pt-4">
        <p className="text-[14px] text-muted">A set on a main muscle counts 1 and on a helping muscle ½. Most main muscles start at 10 to 20 sets a week; smaller ones are lower. Change a box and leave it to save.</p>
        {Object.keys(GROUP_LABEL).map((g) => (
          <section key={g}>
            <h2 className="mb-1.5 font-display text-[20px] font-bold">{GROUP_LABEL[g]}</h2>
            <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
              {regions.filter((r) => r.group === g).map((r) => (
                <TargetRow key={r.id} region={r} original={MUSCLES.find((m) => m.id === r.id) as MuscleRegion} overridden={isOverridden(r, targetOverrides)} />
              ))}
            </ul>
          </section>
        ))}
        <button onClick={() => setResetting(true)} disabled={!any} className="h-12 w-full rounded-xl border border-line font-semibold disabled:opacity-40">Reset all to the library's targets</button>
      </div>
      <ConfirmDialog open={resetting} danger title="Reset every target?" confirmLabel="Reset" onCancel={() => setResetting(false)} onConfirm={async () => { await repo.resetTargets(); setResetting(false); }}>
        Every muscle goes back to the library's weekly set target. Your workouts do not change.
      </ConfirmDialog>
    </div>
  );
}

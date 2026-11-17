import { formatKg } from '@/domain/format';

interface Props {
  sets: number;
  min: number;
  max: number;
  /** The sets value at the far right of the track, shared by a group of bars so they compare. */
  scale: number;
}

/** A horizontal bar of effective sets with the target range shaded behind it (spec 4.4). Decorative: the numbers are printed beside it. */
export function SetsBar({ sets, min, max, scale }: Props) {
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / scale) * 100))}%`;
  const state = sets <= 0 ? 'none' : sets < min ? 'below' : sets <= max ? 'in' : 'above';
  return (
    <div className="relative h-3 w-full overflow-hidden rounded-full bg-raised" aria-hidden data-state={state}>
      {max > 0 && <div className="absolute inset-y-0 rounded-full border border-line bg-line/60" style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }} />}
      <div className={`absolute inset-y-0 left-0 rounded-full ${state === 'in' ? 'bg-ok' : state === 'above' ? 'bg-btn' : 'bg-muted'}`} style={{ width: pct(sets) }} />
    </div>
  );
}

/** "7.5 sets · target 10–20", with the target left out when a region has none. */
export function setsText(sets: number, min: number, max: number): string {
  const s = `${formatKg(Math.round(sets * 10) / 10)} ${sets === 1 ? 'set' : 'sets'}`;
  return max > 0 ? `${s} · target ${min}–${max}` : s;
}

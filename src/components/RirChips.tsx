const CHIPS = [0, 1, 2, 3, 4];

/** Reps in reserve for the set you just logged: RIR 0 · 1 · 2 · 3 · 4+. Optional; they disappear when the next set is logged. */
export function RirChips({ value, onPick }: { value: number | undefined; onPick: (rir: number) => void }) {
  return (
    <div role="group" aria-label="Reps in reserve" className="flex items-center gap-1.5 px-4 pb-3">
      <span className="mr-1 text-[13px] font-semibold text-muted">RIR</span>
      {CHIPS.map((n) => (
        <button
          key={n}
          onClick={() => onPick(n)}
          aria-pressed={value === n}
          aria-label={n === 4 ? 'RIR 4 or more' : `RIR ${n}`}
          className={`h-12 min-w-12 flex-1 rounded-xl text-[16px] font-bold ${value === n ? 'bg-btn text-on-btn' : 'border border-line bg-surface'}`}
        >
          {n === 4 ? '4+' : n}
        </button>
      ))}
    </div>
  );
}

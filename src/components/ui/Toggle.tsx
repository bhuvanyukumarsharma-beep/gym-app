/** An on/off row: a label, a hint and a switch. The whole row is the button. */
export function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block text-[13px] text-muted">{hint}</span>
      </span>
      <span aria-hidden="true" className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${on ? 'bg-btn' : 'bg-raised ring-1 ring-line'}`}>
        <span className={`size-6 rounded-full transition-transform ${on ? 'translate-x-6 bg-on-btn' : 'translate-x-0 bg-muted'}`} />
      </span>
    </button>
  );
}

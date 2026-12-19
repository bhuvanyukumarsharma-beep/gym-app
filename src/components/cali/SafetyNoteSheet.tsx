// The safety note (calisthenics spec 3.3): shown once, before your first test, plan or calisthenics Home. Also in Settings → About.
import { useState, type ReactNode } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { repo } from '@/data/repo';
import { CALI_SAFETY_TEXT } from '@/domain/cali/constants';

export function SafetyNoteSheet({ open, onClose, onUnderstand }: { open: boolean; onClose: () => void; onUnderstand: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Before you start">
      <div data-testid="safety-note">
        <p className="text-[16px] leading-relaxed">{CALI_SAFETY_TEXT}</p>
        <button onClick={() => void repo.cali.acknowledgeSafety().then(onUnderstand)} className="mt-5 h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">I understand</button>
      </div>
    </Sheet>
  );
}

/** `guard(next)` runs `next` at once when you have read the note, else after "I understand". Closing the note stops there. */
export function useSafetyNote(): { guard: (next: () => void) => void; sheet: ReactNode } {
  const [next, setNext] = useState<(() => void) | null>(null);
  const guard = (run: () => void) => void repo.cali.getSafetyAcknowledged().then((at) => (at ? run() : setNext(() => run)));
  const sheet = <SafetyNoteSheet open={next !== null} onClose={() => setNext(null)} onUnderstand={() => { setNext(null); next?.(); }} />;
  return { guard, sheet };
}

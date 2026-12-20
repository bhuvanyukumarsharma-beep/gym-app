import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { MAX_REPS, MAX_SECONDS } from '@/domain/constants';

export interface AskedSet {
  /** The phase it answers. */
  index: number;
  entryId: string;
  name: string;
  target: number;
  unit: 'reps' | 's';
  perSide: boolean;
}

/** "Fewer…" on the timer: log what you really did. It opens one below the target; more is fine too. */
export function FewerSheet({ asked, onClose, onLog }: { asked: AskedSet | null; onClose: () => void; onLog: (set: AskedSet, amount: number) => void }) {
  return (
    <Sheet open={!!asked} onClose={onClose} title="How many did you do?" subtitle={asked?.name} day="full">
      {asked && <Form key={asked.index} asked={asked} onLog={onLog} />}
    </Sheet>
  );
}

function Form({ asked, onLog }: { asked: AskedSet; onLog: (set: AskedSet, amount: number) => void }) {
  const [amount, setAmount] = useState(Math.max(1, asked.target - 1));
  const unit = asked.unit === 's' ? 'Seconds' : 'Reps';
  return (
    <div className="space-y-4">
      <NumberStepper label={asked.perSide ? `${unit} each side` : unit} hint={`Target ${asked.target}`} value={amount} step={1} integer max={asked.unit === 's' ? MAX_SECONDS : MAX_REPS} onChange={setAmount} />
      <button onClick={() => onLog(asked, amount)} disabled={amount <= 0} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">Log {amount}{asked.unit === 's' ? ' s' : ''}</button>
    </div>
  );
}

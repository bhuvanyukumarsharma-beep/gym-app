import { useSearchParams } from 'react-router-dom';
import { showHistoryChips, type HistoryKind } from '@/domain/cali/summary';
import type { SessionDay } from '@/types';

const KINDS: { id: HistoryKind; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'gym', label: 'Gym' }, { id: 'cali', label: 'Calisthenics' }];

/**
 * All · Gym · Calisthenics (calisthenics spec 16.1), kept in the address (?show=cali) so Back and the other tabs keep it. The chips
 * show only when calisthenics is on and you have both kinds of workout; without them everything is shown.
 */
export function useKind(on: boolean | undefined, sessions: readonly { day: SessionDay }[] | undefined): { kind: HistoryKind; chips: boolean; setKind: (k: HistoryKind) => void } {
  const [params, setParams] = useSearchParams();
  const chips = on === true && showHistoryChips((sessions ?? []).map((s) => s.day));
  const asked = params.get('show');
  const kind: HistoryKind = chips && (asked === 'gym' || asked === 'cali') ? asked : 'all';
  return { kind, chips, setKind: (k) => setParams(k === 'all' ? {} : { show: k }, { replace: true }) };
}

/** The part of an address that keeps the chip: "?show=cali" or "". */
export const kindQuery = (kind: HistoryKind): string => (kind === 'all' ? '' : `?show=${kind}`);

export function KindChips({ kind, onChange, className = '' }: { kind: HistoryKind; onChange: (k: HistoryKind) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Kind of workout" className={`flex gap-2 ${className}`} data-testid="kind-chips">
      {KINDS.map((k) => (
        <button key={k.id} role="radio" aria-checked={kind === k.id} onClick={() => onChange(k.id)} className={`h-12 rounded-full px-4 text-[15px] font-semibold ${kind === k.id ? 'bg-btn text-on-btn' : 'border border-line'}`}>{k.label}</button>
      ))}
    </div>
  );
}

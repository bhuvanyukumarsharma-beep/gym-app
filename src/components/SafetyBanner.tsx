import { useSuggestions } from '@/data/hooks';
import { repo } from '@/data/repo';
import { isSnoozed } from '@/domain/rules/engine';
import { isoDateLocal } from '@/domain/time';

/**
 * S1: shown on whatever screen you are on, straight after you save a sharp pain mark or any tingling or numbness
 * (it appears the moment the mark is stored). Stays until you dismiss it, which hides it until tomorrow.
 */
export function SafetyBanner() {
  const rows = useSuggestions();
  const today = isoDateLocal(new Date());
  const s1 = rows.filter((r) => r.ruleId === 'S1' && !isSnoozed(r, today));
  if (s1.length === 0) return null;
  const top = s1[0];
  return (
    <div role="alert" data-testid="safety-banner" className="safe-top fixed inset-x-0 top-0 z-[60] border-b-2 border-danger bg-surface shadow-lg">
      <div className="mx-auto flex max-w-[480px] items-start gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold uppercase tracking-wide text-danger">Safety{s1.length > 1 ? ` · ${s1.length} marks` : ''}</p>
          <p className="mt-0.5 text-[15px] leading-snug">{top.message}</p>
        </div>
        <button onClick={() => s1.forEach((r) => void repo.dismissSuggestion(r.id))} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold">Got it</button>
      </div>
    </div>
  );
}

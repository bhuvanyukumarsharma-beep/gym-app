import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sheet } from './ui/Sheet';
import { useActivePlan } from '@/data/caliHooks';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { exercisePhrase } from '@/domain/cali/format';
import { fewerDaysQuery } from '@/domain/cali/onboarding';
import { formatDateShort } from '@/domain/format';
import type { Suggestion } from '@/types';

/** Where the card leads, and the words on its link. */
function linkOf(s: Suggestion): { to: string; label: string } | null {
  if (!s.link) return null;
  const { type, id } = s.link;
  switch (type) {
    case 'exercise': return { to: `/progress/exercise/${id}`, label: 'Open' };
    case 'muscle': return { to: `/muscle/${id}`, label: 'Open' };
    case 'session': return { to: `/session/${id}/summary`, label: 'Open' };
    case 'ladder': return { to: `/cali/ladder/${id}`, label: 'See the ladder' };
    case 'test': return { to: '/cali/test', label: 'Level test' };
    case 'plan': return { to: '/cali/plan', label: 'See your plan' };
  }
}

const KIND: Record<number, string> = { 1: 'Safety', 2: 'Next target', 3: 'Plateau', 4: 'Weekly', 5: 'Info' };
/** The calisthenics rules say what they are about (LOGIC 11). */
const CALI_KIND: Record<string, string> = {
  C1: 'Move up', C3: 'Stalled', C4: 'Step down', C6: 'Foundations', C7: 'Retest', C8: 'Plan', C9: 'Skill practice', C10: 'Volume', C11: 'Plan', C12: 'Welcome back',
};
const button = 'h-12 rounded-xl border border-line px-4 text-[15px] font-semibold';
const mainButton = 'h-12 rounded-xl bg-btn px-4 text-[15px] font-bold text-on-btn';

interface Props {
  suggestion: Suggestion;
  compact?: boolean;
  /** In an open workout: switches today's exercise to a kinder one (C5). */
  onSwitch?: (exerciseId: string) => void;
}

/**
 * One suggestion: its message, a Why? sheet with the numbers behind it, an ✕ that hides it for 14 days
 * (it comes back if the numbers get worse), and a button when it has an action: a deload week, the next block, a plan with
 * fewer days, or switching to a kinder exercise for today.
 */
export function SuggestionCard({ suggestion: s, compact = false, onSwitch }: Props) {
  const [why, setWhy] = useState(false);
  const { byId } = useExercises();
  const { pathname } = useLocation();
  const link = linkOf(s);
  const safety = s.priority === 1;
  const kind = CALI_KIND[s.ruleId] ?? KIND[s.priority] ?? 'Suggestion';
  const kinder = onSwitch && s.swapTo ? byId.get(s.swapTo) : undefined;
  return (
    <>
      <article
        data-testid="suggestion"
        data-rule={s.ruleId}
        className={`rounded-2xl bg-surface ${compact ? 'p-3' : 'p-3.5'} ${safety ? 'border-2 border-danger' : 'border border-line'}`}
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className={`text-[12px] font-bold uppercase tracking-wide ${safety ? 'text-danger' : 'text-muted'}`}>{kind}</p>
            <p className="mt-0.5 text-[15px] leading-snug">{s.message}</p>
          </div>
          <button onClick={() => void repo.dismissSuggestion(s.id)} aria-label="Hide this suggestion" className="grid size-12 shrink-0 place-items-center rounded-full text-[20px] text-muted">
            <span aria-hidden>✕</span>
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {s.action === 'deload' && <button onClick={() => void repo.acceptDeload()} className={mainButton}>Start a deload week</button>}
          {s.action === 'start_block' && <button onClick={() => void repo.cali.startNewBlock(s.targetId)} className={mainButton}>Start block</button>}
          {s.action === 'change_plan' && s.days && <ChangePlan days={s.days} />}
          {kinder && <button onClick={() => onSwitch!(kinder.id)} aria-label={`Switch to ${exercisePhrase(kinder)} for today`} className={mainButton}>Switch for today</button>}
          <button onClick={() => setWhy(true)} className={button}>Why?</button>
          {link && <Link to={link.to} state={s.link?.type === 'ladder' ? { from: pathname } : undefined} className={`grid place-items-center ${button}`}>{link.label}</Link>}
        </div>
      </article>
      <Sheet open={why} onClose={() => setWhy(false)} title="Why this?" subtitle={kind}>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-raised">
          {s.why.map((w, i) => (
            <li key={`${w.label}-${i}`} className="flex items-baseline justify-between gap-3 px-3 py-2.5 text-[15px]">
              <span className="text-muted">{w.label}</span>
              <span className="text-right font-semibold">
                {w.value}
                {w.date && <span className="block text-[12px] font-normal text-muted">{formatDateShort(w.date)}</span>}
              </span>
            </li>
          ))}
        </ul>
        {s.explain && <p className="mt-3 text-[14px] text-muted">{s.explain}</p>}
        <p className="mt-2 text-[13px] text-muted">Hiding it keeps it away for 14 days unless the numbers get worse.</p>
      </Sheet>
    </>
  );
}

/** C11: the plan wizard at its days step, with your goal and fewer days filled in. Nothing changes until you start the new plan. */
function ChangePlan({ days }: { days: number }) {
  const plan = useActivePlan();
  return plan ? <Link to={`/cali/plan/new?${fewerDaysQuery(plan, days)}`} className={`grid place-items-center ${mainButton}`}>Change plan</Link> : null;
}

// Make a plan `/cali/plan/new` (calisthenics spec 14.2): a goal or a plan you choose yourself, days and minutes, then the plan to
// accept. Your answers live in the address, so Back, a reload and a trip to My equipment or the level test keep them.
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { PlanResult } from '@/components/cali/wizard/PlanResult';
import { DaysStep, GoalList, StepFooter, TemplateList, type Patch } from '@/components/cali/wizard/steps';
import { GOAL_BY_ID, TEMPLATE_BY_ID } from '@/data/caliSeed';
import { useSettings } from '@/data/hooks';
import { readAnswers } from '@/domain/cali/onboarding';

export function PlanWizardScreen() {
  const nav = useNavigate();
  const mode = useSettings().trainingMode ?? 'cali';
  const [q, setQ] = useSearchParams();
  const a = readAnswers(q, { goals: GOAL_BY_ID, templates: TEMPLATE_BY_ID });
  /** Step 1 lists the plans instead of the goals. */
  const own = q.get('own') === '1' || a.templateId !== null;
  const ready = own ? a.templateId !== null : a.goalId !== null;
  const wanted = Number(q.get('step'));
  const step = ready && [2, 3].includes(wanted) ? wanted : 1;
  /** Changes answers on the same page (replace), or goes to another step (a new entry, so the phone's Back works). */
  const set = (patch: Patch, replace = true) =>
    setQ((old) => {
      const p = new URLSearchParams(old);
      for (const [k, v] of Object.entries(patch)) if (v === null) p.delete(k); else p.set(k, v);
      return p;
    }, { replace });
  const go = (n: number) => {
    set({ step: String(n) }, false);
    window.scrollTo(0, 0);
  };
  const at = (n: number) => `?${new URLSearchParams([...[...q].filter(([k]) => k !== 'step'), ['step', String(n)]])}`;
  const title = [own ? 'Choose a plan' : 'What’s your goal?', 'How often and how long?', 'Your plan'][step - 1];

  return (
    <div className="pb-32" data-day="full">
      <PageHeader title={title} back={step === 1 ? '/' : at(step - 1)} subtitle={`Step ${step} of 3`} />
      <div className="px-4 pt-4">
        {step === 1 && (
          <>
            {own
              ? <TemplateList templateId={a.templateId} mode={mode} onPick={(t) => set({ tpl: t.id, own: '1', days: null, on: null })} />
              : <GoalList goalId={a.goalId} onPick={(id) => set({ goal: id })} />}
            <button
              onClick={() => {
                set(own ? { own: null, tpl: null } : { own: '1' });
                window.scrollTo(0, 0);
              }}
              className="mt-4 h-14 w-full rounded-2xl border border-line text-[16px] font-semibold"
            >
              {own ? 'Start from a goal instead' : 'Choose a plan myself'}
            </button>
          </>
        )}
        {step === 2 && <DaysStep answers={a} set={set} />}
        {step === 3 && a.goalId && (
          <PlanResult
            input={{ goalId: a.goalId, templateId: a.templateId, days: a.days, minutes: a.minutes, preferredDays: a.preferredDays, skillPractice: a.skillPractice, gtg: a.gtg }}
            here={`/cali/plan/new${at(3)}`}
            onChange={() => go(1)}
            onDone={() => nav('/', { replace: true })}
          />
        )}
      </div>
      {step < 3 && (
        <StepFooter>
          <button disabled={!ready} onClick={() => go(step + 1)} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">{step === 2 ? 'See my plan' : 'Next'}</button>
        </StepFooter>
      )}
    </div>
  );
}

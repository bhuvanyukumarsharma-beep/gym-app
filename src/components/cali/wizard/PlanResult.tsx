// The last step of the plan wizard and the welcome flow (calisthenics spec 3.2 step 7): the plan to accept or change.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PlanSessionCard } from '@/components/cali/PlanSessionCard';
import { useSafetyNote } from '@/components/cali/SafetyNoteSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useActivePlan, useKit, useLatestTestResults, usePlanPreview } from '@/data/caliHooks';
import { KIT_BY_ID, TEMPLATE_BY_ID, kitLabel } from '@/data/caliSeed';
import type { PlanInput } from '@/data/caliRepo';
import { repo } from '@/data/repo';
import { skillWaits } from '@/domain/cali/planSession';
import { TRAINING_LEVEL_WORD } from '@/domain/cali/tests';
import { StepFooter } from './steps';

interface Props {
  input: PlanInput;
  /** This page's address with your answers: My equipment and the level test lead back here. */
  here: string;
  onChange: () => void;
  /** After the plan is saved. */
  onDone: () => void | Promise<void>;
}

export function PlanResult({ input, here, onChange, onDone }: Props) {
  const view = usePlanPreview(input);
  const active = useActivePlan();
  const tests = useLatestTestResults();
  const { kit } = useKit();
  const safety = useSafetyNote();
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!view) return <p className="text-muted">Making your plan…</p>;

  const { plan } = view;
  const level = plan.level ?? 'beginner';
  const template = TEMPLATE_BY_ID.get(plan.templateId);
  const use = async () => {
    if (saving) return;
    setSaving(true);
    setAsking(false);
    await repo.cali.createPlan(input);
    await onDone();
  };
  const things = kit.items.filter((id) => KIT_BY_ID.has(id)).map(kitLabel);
  const waits = view.practice && skillWaits(view.practice);
  return (
    <div data-testid="plan-result">
      <h2 className="font-display text-[26px] font-bold leading-tight">{plan.name}</h2>
      <p className="text-[15px] text-muted">{view.goal?.label} · {plan.daysPerWeek} days a week · {plan.minutes} minutes</p>
      {plan.templateId === 'home_no_bar' && (
        <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-[14px]" data-testid="no-bar-note">
          Without a bar or rings, pulling is limited to back raises and rows with a backpack. A doorway pull-up bar is the single best addition.
        </p>
      )}
      {input.templateId && template && !template.levels.includes(level) && (
        <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-[14px]" data-testid="level-note">
          This plan is made for {template.levels.join(' and ')} level, and you are at {level} level. You can still use it.
        </p>
      )}
      <dl className="mt-3 divide-y divide-line rounded-2xl bg-surface px-4 text-[15px]">
        <div className="flex items-center gap-3 py-2">
          <dt className="sr-only">Level</dt>
          <dd className="min-w-0 flex-1">{TRAINING_LEVEL_WORD[level]} level{tests?.size === 0 && level === 'beginner' && <span className="block text-[13px] text-muted">You start on the easier steps and the plan adjusts as you log.</span>}</dd>
          {tests?.size === 0 && <Link to="/cali/test" state={{ from: here, returnTo: here }} className="inline-flex min-h-12 shrink-0 items-center font-semibold underline underline-offset-2">Level test</Link>}
        </div>
        <div className="flex items-center gap-3 py-2">
          <dt className="sr-only">Equipment</dt>
          <dd className="min-w-0 flex-1">Uses your {things.join(', ')}</dd>
          <Link to="/settings/kit" state={{ back: here }} className="inline-flex min-h-12 shrink-0 items-center font-semibold underline underline-offset-2">Change</Link>
        </div>
      </dl>
      <ul className="mt-3 space-y-3">
        {view.sessions.map((s) => <PlanSessionCard key={s.key} session={s} />)}
        {view.practice && !waits && <PlanSessionCard session={view.practice} />}
      </ul>
      {waits && <p className="mt-3 rounded-2xl bg-surface p-4 text-[14px]" data-testid="practice-waits"><span className="font-semibold">Skill practice:</span> {waits}</p>}

      <StepFooter>
        <button onClick={onChange} className="h-14 shrink-0 rounded-2xl border border-line px-4 text-[15px] font-semibold">Change something</button>
        <button onClick={() => safety.guard(() => (active ? setAsking(true) : void use()))} disabled={saving || active === undefined} className="h-14 flex-1 rounded-2xl bg-btn px-2 text-[17px] font-bold leading-tight text-on-btn disabled:opacity-40">Start using this plan</button>
      </StepFooter>
      <ConfirmDialog open={asking} title="Replace your current plan?" confirmLabel="Replace" onCancel={() => setAsking(false)} onConfirm={() => void use()}>
        It will be archived; your history stays.
      </ConfirmDialog>
      {safety.sheet}
    </div>
  );
}

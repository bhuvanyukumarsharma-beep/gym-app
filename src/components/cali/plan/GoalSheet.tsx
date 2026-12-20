// Change your calisthenics goal (calisthenics spec 14.8): from Calisthenics settings or the plan's ⋯ menu. A goal that fits your plan
// keeps the plan and your edits; another one offers a new plan and changes nothing until you accept it.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoalList } from '@/components/cali/wizard/steps';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Sheet } from '@/components/ui/Sheet';
import { useActivePlan, useCaliGoal } from '@/data/caliHooks';
import { GOAL_BY_ID } from '@/data/caliSeed';
import { repo } from '@/data/repo';
import { answersToQuery } from '@/domain/cali/onboarding';

export function GoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const plan = useActivePlan();
  const saved = useCaliGoal();
  const [other, setOther] = useState<string | null>(null);

  const pick = async (id: string) => {
    if ((await repo.cali.changeGoal(id)) === 'new') setOther(id);
    onClose();
  };
  const seeNew = () => {
    if (!plan || !other) return;
    const q = answersToQuery({
      mode: null, goalId: other, templateId: null, days: plan.daysPerWeek, minutes: plan.minutes, preferredDays: plan.preferredDays,
      skillPractice: plan.skillPractice && GOAL_BY_ID.get(other)?.skillLadder != null, gtg: false,
    });
    nav(`/cali/plan/new?${q}&step=3`);
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Your goal" day="full">
        <GoalList goalId={plan?.goalId ?? saved ?? null} onPick={(id) => void pick(id)} />
      </Sheet>
      <ConfirmDialog open={other !== null} title="This goal needs another plan" confirmLabel="See the new plan" cancelLabel="Keep my plan" onCancel={() => setOther(null)} onConfirm={seeNew}>
        {GOAL_BY_ID.get(other ?? '')?.label} uses different sessions from your plan. If you start the new one, your current plan is archived with your edits.
      </ConfirmDialog>
    </>
  );
}

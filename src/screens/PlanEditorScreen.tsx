// Edit a plan `/cali/plan/:id/edit` (calisthenics spec 14.4). Every change saves at once; Undo takes back the last one. The first
// change to a session copies the template's sessions into the plan, and Reset to template drops that copy.
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { RotationEditor } from '@/components/cali/plan/RotationEditor';
import { SessionEditor } from '@/components/cali/plan/SessionEditor';
import { ChoiceChips, SkillPracticeToggle, WeekdayChips } from '@/components/cali/wizard/steps';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { usePlanEditor } from '@/data/caliHooks';
import { repo } from '@/data/repo';
import { CALI_PLAN_DAYS, CALI_SESSION_MINUTES } from '@/domain/cali/constants';
import { changeBasics, isCustomised, renameSession, resetToTemplate, setRotation, undoTo, updateSession, type PlanBasics } from '@/domain/cali/planEdit';
import type { PlanEnv } from '@/domain/cali/plan';
import type { Plan } from '@/types';

export function PlanEditorScreen() {
  const { id } = useParams();
  const view = usePlanEditor(id);
  const [last, setLast] = useState<Plan | null>(null);
  const [resetting, setResetting] = useState(false);

  if (view === undefined) return <><PageHeader title="Edit plan" back="/cali/plan" /><p className="p-6 text-muted">Loading…</p></>;
  if (view === null) return <><PageHeader title="Edit plan" back="/cali/plan" /><p className="p-6 text-muted">This plan is gone.</p></>;

  const { plan } = view;
  const edit = async (change: (p: Plan, env: PlanEnv) => Plan) => {
    const before = await repo.cali.editPlan(plan.id, change);
    if (before) setLast(before);
  };
  const undo = async () => {
    if (!last) return;
    await repo.cali.editPlan(plan.id, (now) => undoTo(now, last));
    setLast(null);
  };
  const basics = (patch: PlanBasics) => void edit((p) => changeBasics(p, patch));

  return (
    <div className="pb-10" data-day="full" data-testid="plan-editor">
      <PageHeader
        title="Edit plan"
        back={plan.status === 'active' ? '/cali/plan' : '/cali/plans'}
        subtitle={plan.name}
        right={<button onClick={() => void undo()} disabled={!last} className="h-12 shrink-0 rounded-full px-3 text-[15px] font-semibold disabled:opacity-40">Undo</button>}
      />
      <div className="space-y-7 px-4 pt-4">
        <p className="text-[14px] text-muted">Changes save as you make them. Your logged workouts never change.</p>

        <section className="space-y-5">
          <div>
            <ChoiceChips label="Days a week" value={plan.daysPerWeek} options={CALI_PLAN_DAYS} onPick={(daysPerWeek) => basics({ daysPerWeek })} />
            <p className="mt-2 text-[14px] text-muted">This changes your week, not the sessions.</p>
          </div>
          <ChoiceChips label="Minutes a session" value={plan.minutes} options={CALI_SESSION_MINUTES} onPick={(minutes) => basics({ minutes })} />
          <WeekdayChips days={plan.preferredDays} onChange={(preferredDays) => basics({ preferredDays })} />
          <SkillPracticeToggle goalId={plan.goalId} on={plan.skillPractice} onChange={(skillPractice) => basics({ skillPractice })} />
        </section>

        <section aria-labelledby="order-h">
          <h2 id="order-h" className="font-display text-[20px] font-bold">Order of sessions</h2>
          <p className="mb-2 text-[14px] text-muted">The plan goes through this list, then starts again.</p>
          <RotationEditor rotation={view.rotation} sessions={view.sessions.map((s) => s.session)} onChange={(keys) => void edit((p, env) => setRotation(p, keys, env))} />
        </section>

        <section aria-labelledby="edit-sessions-h">
          <h2 id="edit-sessions-h" className="font-display text-[20px] font-bold">Sessions</h2>
          <p className="mb-2 text-[14px] text-muted">Tap an exercise to change its sets and rest, or drag it to move it.</p>
          <ul className="space-y-3">
            {view.sessions.map((item) => (
              <SessionEditor
                key={item.session.key}
                view={view}
                item={item}
                onEdit={(change) => void edit((p, env) => updateSession(p, item.session.key, change, env))}
                onRename={(name) => void edit((p, env) => renameSession(p, item.session.key, name, env))}
              />
            ))}
          </ul>
        </section>

        <button disabled={!isCustomised(plan)} onClick={() => setResetting(true)} className="h-14 w-full rounded-2xl border border-line text-[16px] font-semibold disabled:opacity-40">Reset to template</button>
      </div>
      <ConfirmDialog
        open={resetting}
        title="Reset to template?"
        confirmLabel="Reset"
        onCancel={() => setResetting(false)}
        onConfirm={() => { setResetting(false); void edit(resetToTemplate); }}
      >
        Your own names, exercises, sets and order go back to the plan as it was made. Your days and minutes stay.
      </ConfirmDialog>
    </div>
  );
}

// All your plans `/cali/plans` (calisthenics spec 14.5): the active one first, then earlier ones to use again or delete.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconChevron } from '@/components/ui/Icons';
import { usePlanRows } from '@/data/caliHooks';
import type { PlanRow } from '@/data/caliRepo';
import { repo } from '@/data/repo';
import { formatDateLong, pluralize } from '@/domain/format';

export function PlansScreen() {
  const rows = usePlanRows();
  const [ask, setAsk] = useState<{ what: 'activate' | 'delete'; row: PlanRow } | null>(null);
  const active = rows?.find((r) => r.plan.status === 'active');
  const activate = (row: PlanRow) => (active ? setAsk({ what: 'activate', row }) : void repo.cali.activatePlan(row.plan.id));

  return (
    <div className="pb-10" data-day="full">
      <PageHeader title="All plans" back="/cali/plan" />
      <div className="px-4 pt-4" data-testid="plans">
        {rows?.length === 0 && <p className="py-6 text-center text-[17px] text-muted">No plans yet.</p>}
        <ul className="space-y-3">
          {rows?.map((row) => {
            const { plan, goal, done } = row;
            const isActive = plan.status === 'active';
            const from = formatDateLong(plan.createdAt.slice(0, 10));
            const to = plan.archivedAt && formatDateLong(plan.archivedAt.slice(0, 10));
            return (
              <li key={plan.id} data-testid="plan-row" data-status={plan.status} className={`rounded-2xl border-2 bg-surface p-4 ${isActive ? 'border-day' : 'border-transparent'}`}>
                {isActive && <p className="text-[13px] font-semibold text-day">Active</p>}
                <h2 className="font-display text-[22px] font-bold leading-tight">{plan.name}</h2>
                <p className="text-[14px] text-muted">{[goal?.label, `${plan.daysPerWeek} days a week`, `${plan.minutes} min`].filter(Boolean).join(' · ')}</p>
                <p className="text-[14px] text-muted">
                  {isActive || !to ? `Since ${from}` : to === from ? from : `${from} to ${to}`} · {pluralize(done, 'session')} done
                </p>
                {isActive ? (
                  <Link to="/cali/plan" className="mt-3 flex h-12 items-center justify-center gap-1 rounded-xl border border-line text-[15px] font-semibold">Open <IconChevron size={16} /></Link>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => activate(row)} className="h-12 flex-1 rounded-xl border border-line text-[15px] font-semibold">Make active</button>
                    <button onClick={() => setAsk({ what: 'delete', row })} aria-label={`Delete ${plan.name}`} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold text-danger">Delete</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <Link to="/cali/plan/new" className="mt-4 grid h-14 place-items-center rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Make a new plan</Link>
      </div>
      <ConfirmDialog
        open={ask?.what === 'activate'}
        title="Use this plan again?"
        confirmLabel="Make active"
        onCancel={() => setAsk(null)}
        onConfirm={() => { void repo.cali.activatePlan(ask!.row.plan.id); setAsk(null); }}
      >
        {active?.plan.name} will be archived; your history stays.
      </ConfirmDialog>
      <ConfirmDialog
        open={ask?.what === 'delete'}
        title="Delete this plan?"
        confirmLabel="Delete"
        danger
        onCancel={() => setAsk(null)}
        onConfirm={() => { void repo.cali.deletePlan(ask!.row.plan.id); setAsk(null); }}
      >
        {ask?.row.plan.name} goes for good. Workouts you did with it stay in your history.
      </ConfirmDialog>
    </div>
  );
}

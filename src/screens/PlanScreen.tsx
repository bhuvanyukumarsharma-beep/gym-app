// Your plan `/cali/plan` (calisthenics spec 14.3): next up, this week, every session with its exercises, and the block.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { OpenWorkoutDialogs, ResumeCard, useOpenWorkout } from '@/components/OpenWorkout';
import { PageHeader } from '@/components/PageHeader';
import { NextUpCard } from '@/components/cali/NextUpCard';
import { GoalSheet } from '@/components/cali/plan/GoalSheet';
import { PlanSessionCard } from '@/components/cali/PlanSessionCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconMore } from '@/components/ui/Icons';
import { Sheet } from '@/components/ui/Sheet';
import { usePlanRows, usePlanView } from '@/data/caliHooks';
import type { PlanView } from '@/data/caliRepo';
import { repo } from '@/data/repo';
import { CALI_BLOCK_WEEKS, CALI_DELOAD_WEEK } from '@/domain/cali/constants';
import { dayScope } from '@/domain/cali/focus';
import { skillWaits } from '@/domain/cali/planSession';
import { TRAINING_LEVEL_WORD } from '@/domain/cali/tests';
import { formatDateLong, pluralize } from '@/domain/format';
import { isoDateLocal } from '@/domain/time';
import { HelpTip } from '@/components/cali/HelpTip';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function PlanScreen() {
  const nav = useNavigate();
  const view = usePlanView();
  const w = useOpenWorkout();
  const earlier = (usePlanRows() ?? []).length > 0;
  const [menu, setMenu] = useState(false);
  const [goal, setGoal] = useState(false);
  const [confirm, setConfirm] = useState<'block' | 'archive' | null>(null);

  if (view === undefined) return <><PageHeader title="Your plan" back="/" /><p className="p-6 text-muted">Loading…</p></>;
  if (view === null) {
    return (
      <>
        <PageHeader title="Your plan" back="/" />
        <div className="p-6 text-center" data-testid="no-plan">
          <p className="text-[17px]">No plan yet. Make one in about a minute.</p>
          <Link to="/cali/plan/new" className="mt-4 grid h-14 place-items-center rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Make a plan</Link>
          {earlier && <Link to="/cali/plans" className="mt-2 inline-flex min-h-12 items-center font-semibold underline underline-offset-2">Your earlier plans</Link>}
        </div>
      </>
    );
  }

  const { plan } = view;
  const waits = view.practice && skillWaits(view.practice);
  const block = view.over ? `Block ${plan.blockNumber} done` : `Block ${plan.blockNumber} · Week ${view.week} of ${CALI_BLOCK_WEEKS}`;
  const menuButton = 'h-14 w-full rounded-xl border border-line text-[16px] font-semibold';
  return (
    <div className="pb-10" data-day="full">
      <PageHeader
        title={plan.name}
        wrap
        back="/"
        subtitle={[view.goal?.label, block].filter(Boolean).join(' · ')}
        right={<button onClick={() => setMenu(true)} aria-label="Plan options" className="grid size-12 place-items-center rounded-full"><IconMore /></button>}
      />
      <div className="px-4">
        {w.active && <ResumeCard w={w} />}
        <NextUpCard view={view} blocked={!!w.active} onBlocked={() => w.setBlocked(true)} onPlanScreen />

        <section className="mt-6" aria-labelledby="week-h">
          <h2 id="week-h" className="font-display text-[22px] font-bold">This week</h2>
          <Week view={view} />
          <p className="mt-2 text-[15px]" data-testid="week-done">{view.doneThisWeek} of {pluralize(plan.daysPerWeek, 'session')} done</p>
        </section>

        <section className="mt-6" aria-labelledby="block-h">
          <h2 id="block-h" className="font-display text-[22px] font-bold">Block {plan.blockNumber}</h2>
          <BlockBar view={view} />
        </section>

        <section className="mt-6" aria-labelledby="sessions-h">
          <div className="flex items-center justify-between gap-3">
            <h2 id="sessions-h" className="font-display text-[22px] font-bold">Sessions</h2>
            <Link to={`/cali/plan/${plan.id}/edit`} className="inline-flex h-12 items-center rounded-xl border border-line px-4 text-[15px] font-semibold">Edit plan</Link>
          </div>
          <p className="mt-1 text-[14px] text-muted">
            {TRAINING_LEVEL_WORD[plan.level ?? 'beginner']} level. The exercises follow your ladders: when you finish a step, the plan moves on with you.
          </p>
          <ul className="mt-2 space-y-3">{view.sessions.map((s) => <PlanSessionCard key={s.key} session={s} next={s.key === view.next} />)}</ul>
          {view.practice && (
            <div className="mt-5" data-testid="plan-practice">
              <p className="mb-2 text-[14px] text-muted">On rest days, if you like. It never moves your plan on.</p>
              {waits
                ? <p className="rounded-2xl bg-surface p-4 text-[14px]"><span className="font-semibold">Skill practice:</span> {waits}</p>
                : <ul><PlanSessionCard session={view.practice} /></ul>}
            </div>
          )}
        </section>
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Your plan" subtitle={plan.name}>
        <div className="space-y-2">
          <button className={menuButton} onClick={() => nav(`/cali/plan/${plan.id}/edit`)}>Edit plan</button>
          <button className={menuButton} onClick={() => { setMenu(false); setGoal(true); }}>Change goal</button>
          <button className={menuButton} onClick={() => { setMenu(false); setConfirm('block'); }}>Start a new block</button>
          <button className={menuButton} onClick={() => nav('/cali/plan/new')}>Make a new plan</button>
          <button className={menuButton} onClick={() => nav('/cali/plans')}>All plans</button>
          <button className={menuButton} onClick={() => { setMenu(false); setConfirm('archive'); }}>Archive this plan</button>
        </div>
      </Sheet>
      <GoalSheet open={goal} onClose={() => setGoal(false)} />
      <ConfirmDialog
        open={confirm === 'block'}
        title={`Start block ${plan.blockNumber + 1}?`}
        confirmLabel="Start"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { void repo.cali.startNewBlock(plan.id); setConfirm(null); }}
      >
        The weeks start again at 1. Your history and your place in the plan stay.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'archive'}
        title="Archive this plan?"
        confirmLabel="Archive"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { void repo.cali.archivePlan(plan.id); setConfirm(null); }}
      >
        It stops suggesting sessions. Your history stays.
      </ConfirmDialog>
      <OpenWorkoutDialogs w={w} today={isoDateLocal(new Date())} />
    </div>
  );
}

/** Monday to Sunday: a filled disc for a finished session, an outline on your chosen days, today in bold. */
function Week({ view }: { view: PlanView }) {
  return (
    <ul className="mt-2 grid grid-cols-7 gap-1 rounded-2xl bg-surface p-3" data-testid="week-strip">
      {view.days.map((d, i) => {
        const done = d.done[d.done.length - 1];
        const name = done && view.sessions.find((s) => s.key === done.key)?.name;
        const what = done ? `${name ?? 'Session'} done` : d.preferred ? 'planned' : 'no session planned';
        return (
          <li key={d.date} className="flex flex-col items-center gap-1.5" data-day={done ? dayScope('cali', done.focus) : undefined}>
            <span aria-hidden className={`text-[13px] ${d.today ? 'font-bold underline underline-offset-4' : 'text-muted'}`}>{DAY_LETTERS[i]}</span>
            <span
              aria-hidden
              className={`num grid size-8 place-items-center rounded-full text-[14px] font-bold ${done ? 'bg-day text-on-day' : d.preferred ? 'border-2 border-ink/50' : 'text-muted'}`}
            >
              {Number(d.date.slice(8))}
            </span>
            <span className="sr-only">{formatDateLong(d.date)}{d.today ? ', today' : ''}: {what}</span>
          </li>
        );
      })}
    </ul>
  );
}

function BlockBar({ view }: { view: PlanView }) {
  return (
    <ol className="mt-2 grid grid-cols-4 gap-1.5" data-testid="block-bar">
      {Array.from({ length: CALI_BLOCK_WEEKS }, (_, i) => {
        const week = i + 1;
        const now = week === view.week;
        return (
          <li key={week} aria-current={now ? 'step' : undefined} className="text-center">
            <span aria-hidden className={`block h-3 rounded-full ${now ? 'bg-day' : week < view.week ? 'bg-day opacity-45' : 'bg-raised'}`} />
            <span className={`mt-1 block text-[13px] leading-tight ${now ? 'font-bold' : 'text-muted'}`}>Week {week}{week === CALI_DELOAD_WEEK && <><br />Deload + retest</>}</span>
            {week === CALI_DELOAD_WEEK && <HelpTip term="deload" />}
          </li>
        );
      })}
    </ol>
  );
}

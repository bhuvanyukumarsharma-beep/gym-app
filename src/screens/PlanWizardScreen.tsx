// Make a plan `/cali/plan/new` (calisthenics spec 14.2, 3.2 steps 4, 5 and 7): goal, days and minutes, then the plan to accept.
// Your answers live in the address, so Back, a reload and a trip to My equipment keep them.
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { PlanSessionCard } from '@/components/cali/PlanSessionCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useActivePlan, useKit, useLatestTestResults, useLockedGoals, usePlanPreview } from '@/data/caliHooks';
import { GOALS, GOAL_BY_ID, KIT_BY_ID, kitLabel } from '@/data/caliSeed';
import type { PlanInput } from '@/data/caliRepo';
import { repo } from '@/data/repo';
import { CALI_DEFAULT_DAYS, CALI_DEFAULT_MINUTES, CALI_PLAN_DAYS, CALI_SESSION_MINUTES } from '@/domain/cali/constants';
import { spreadDays } from '@/domain/cali/plan';
import { TRAINING_LEVEL_WORD } from '@/domain/cali/tests';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const oneOf = (v: string | null, allowed: readonly number[], fallback: number) => (allowed.includes(Number(v)) ? Number(v) : fallback);

export function PlanWizardScreen() {
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const goal = GOAL_BY_ID.get(q.get('goal') ?? '');
  const days = oneOf(q.get('days'), CALI_PLAN_DAYS, CALI_DEFAULT_DAYS);
  const minutes = oneOf(q.get('min'), CALI_SESSION_MINUTES, CALI_DEFAULT_MINUTES);
  const onParam = q.get('on');
  const preferredDays = onParam === null ? spreadDays(days) : onParam.split(',').map(Number).filter((d) => d >= 1 && d <= 7);
  const step = goal ? oneOf(q.get('step'), [1, 2, 3], 1) : 1;
  /** Changes answers on the same page (replace), or goes to another step (a new entry, so the phone's Back works). */
  const set = (patch: Record<string, string | null>, replace = true) =>
    setQ((old) => {
      const p = new URLSearchParams(old);
      for (const [k, v] of Object.entries(patch)) if (v === null) p.delete(k); else p.set(k, v);
      return p;
    }, { replace });
  const go = (n: number) => {
    set({ step: String(n) }, false);
    window.scrollTo(0, 0);
  };
  const back = step === 1 ? '/' : `?${new URLSearchParams([...[...q].filter(([k]) => k !== 'step'), ['step', String(step - 1)]])}`;

  return (
    <div className="pb-32" data-day="full">
      <PageHeader title={['What’s your goal?', 'How often and how long?', 'Your plan'][step - 1]} back={back} subtitle={`Step ${step} of 3`} />
      <div className="px-4 pt-4">
        {step === 1 && <GoalStep goalId={goal?.id ?? null} onPick={(id) => set({ goal: id })} />}
        {step === 2 && (
          <section className="space-y-6">
            <Chips label="Days a week" value={days} options={CALI_PLAN_DAYS} onPick={(d) => set({ days: String(d), on: null })} />
            <Chips label="Minutes a session" value={minutes} options={CALI_SESSION_MINUTES} onPick={(m) => set({ min: String(m) })} />
            <div>
              <h2 className="font-display text-[20px] font-bold">Which days suit you?</h2>
              <p className="mb-2 text-[14px] text-muted">Optional. They only mark your week: miss a day and the plan waits for you.</p>
              <div className="grid grid-cols-4 gap-1.5" data-testid="preferred-days">
                {WEEKDAYS.map((name, i) => {
                  const on = preferredDays.includes(i + 1);
                  const next = on ? preferredDays.filter((d) => d !== i + 1) : [...preferredDays, i + 1].sort((a, b) => a - b);
                  return (
                    <button key={name} aria-pressed={on} aria-label={WEEKDAY_NAMES[i]} onClick={() => set({ on: next.join(',') })} className={`h-12 rounded-xl text-[14px] font-semibold ${on ? 'bg-btn text-on-btn' : 'bg-surface'}`}>
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}
        {step === 3 && goal && <ResultStep input={{ goalId: goal.id, days, minutes, preferredDays }} onChange={() => go(1)} onDone={() => nav('/', { replace: true })} />}
      </div>
      {step < 3 && (
        <Footer>
          <button disabled={!goal} onClick={() => go(step + 1)} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">{step === 2 ? 'See my plan' : 'Next'}</button>
        </Footer>
      )}
    </div>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[480px] gap-2 p-3">{children}</div>
    </div>
  );
}

function GoalStep({ goalId, onPick }: { goalId: string | null; onPick: (id: string) => void }) {
  const locked = useLockedGoals();
  return (
    <div role="radiogroup" aria-label="Goal" className="space-y-2" data-testid="goals">
      {GOALS.map((g) => {
        const on = g.id === goalId;
        return (
          <button key={g.id} role="radio" aria-checked={on} data-goal={g.id} onClick={() => onPick(g.id)} className={`block min-h-16 w-full rounded-2xl border-2 bg-surface px-4 py-3 text-left ${on ? 'border-day' : 'border-transparent'}`}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[17px] font-semibold">{g.label}</span>
              {on && <span className="shrink-0 text-[13px] font-semibold text-day">Chosen</span>}
            </span>
            <span className="block text-[14px] text-muted">{g.blurb}</span>
            {locked.has(g.id) && <span className="mt-1 block text-[13px] font-semibold">Needs a base first. Your plan builds it.</span>}
          </button>
        );
      })}
    </div>
  );
}

function Chips({ label, value, options, onPick }: { label: string; value: number; options: readonly number[]; onPick: (v: number) => void }) {
  return (
    <div>
      <h2 className="mb-2 font-display text-[20px] font-bold">{label}</h2>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
        {options.map((o) => (
          <button key={o} role="radio" aria-checked={o === value} onClick={() => onPick(o)} className={`num h-14 rounded-xl text-[22px] font-bold ${o === value ? 'bg-btn text-on-btn' : 'bg-surface'}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}

function ResultStep({ input, onChange, onDone }: { input: PlanInput; onChange: () => void; onDone: () => void }) {
  const view = usePlanPreview(input);
  const active = useActivePlan();
  const tests = useLatestTestResults();
  const { kit } = useKit();
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!view) return <p className="text-muted">Making your plan…</p>;

  const use = async () => {
    if (saving) return;
    setSaving(true);
    await repo.cali.createPlan(input);
    onDone();
  };
  const things = kit.items.filter((id) => KIT_BY_ID.has(id)).map(kitLabel);
  return (
    <div data-testid="plan-result">
      <h2 className="font-display text-[26px] font-bold leading-tight">{view.plan.name}</h2>
      <p className="text-[15px] text-muted">{view.goal?.label} · {view.plan.daysPerWeek} days a week · {view.plan.minutes} minutes</p>
      {view.plan.templateId === 'home_no_bar' && (
        <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-[14px]" data-testid="no-bar-note">
          Without a bar or rings, pulling is limited to back raises and rows with a backpack. A doorway pull-up bar is the single best addition.
        </p>
      )}
      <dl className="mt-3 divide-y divide-line rounded-2xl bg-surface px-4 text-[15px]">
        <div className="flex items-center gap-3 py-2">
          <dt className="sr-only">Level</dt>
          <dd className="min-w-0 flex-1">{TRAINING_LEVEL_WORD[view.plan.level ?? 'beginner']} level{tests?.size === 0 && view.plan.level === 'beginner' && <span className="block text-[13px] text-muted">You start on the easier steps and the plan adjusts as you log.</span>}</dd>
          {tests?.size === 0 && <Link to="/cali/test" className="inline-flex min-h-12 shrink-0 items-center font-semibold underline underline-offset-2">Level test</Link>}
        </div>
        <div className="flex items-center gap-3 py-2">
          <dt className="sr-only">Equipment</dt>
          <dd className="min-w-0 flex-1">Uses your {things.join(', ')}</dd>
          <Link to="/settings/kit" state={{ back: `/cali/plan/new${window.location.search}` }} className="inline-flex min-h-12 shrink-0 items-center font-semibold underline underline-offset-2">Change</Link>
        </div>
      </dl>
      <ul className="mt-3 space-y-3">{view.sessions.map((s) => <PlanSessionCard key={s.key} session={s} />)}</ul>

      <Footer>
        <button onClick={onChange} className="h-14 shrink-0 rounded-2xl border border-line px-4 text-[15px] font-semibold">Change something</button>
        <button onClick={() => (active ? setAsking(true) : void use())} disabled={saving || active === undefined} className="h-14 flex-1 rounded-2xl bg-btn px-2 text-[17px] font-bold leading-tight text-on-btn disabled:opacity-40">Start using this plan</button>
      </Footer>
      <ConfirmDialog open={asking} title="Replace your current plan?" confirmLabel="Replace" onCancel={() => setAsking(false)} onConfirm={() => void use()}>
        It will be archived; your history stays.
      </ConfirmDialog>
    </div>
  );
}

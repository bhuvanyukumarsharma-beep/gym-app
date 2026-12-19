// Level test results `/cali/test/:sessionId` (calisthenics spec 13.4): the strength profile radar with its text, each test's result
// and change, your starting steps with Move up (never down, CA-18), your training level, and Done.
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { ProfileList, StrengthRadar } from '@/components/cali/StrengthRadar';
import { useActivePlan, useTestReport, useTestReturn } from '@/data/caliHooks';
import { LEVEL_NAMES } from '@/data/caliSeed';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { dayScope } from '@/domain/cali/focus';
import { formatDateLong } from '@/domain/format';
import { TRAINING_LEVEL_WORD, type StartingStep } from '@/domain/cali/tests';

export function TestResultsScreen() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  // Opened from Progress → Tests, Back and Done return there; after a test, or from History, to Home.
  const from = (useLocation().state as { from?: string } | null)?.from;
  // A test taken while making a plan goes on to that plan.
  const toPlan = useTestReturn(sessionId);
  const back = from ?? toPlan ?? '/';
  const report = useTestReport(sessionId);
  const { byId } = useExercises();
  const plan = useActivePlan();
  const [updated, setUpdated] = useState(false);
  const scope = dayScope('cali', 'test');
  const name = (id: string) => byId.get(id)?.name ?? id;
  const lower = (id: string) => name(id).toLowerCase();

  if (report === undefined) return <div data-day={scope}><PageHeader title="Test results" back={back} /><p className="p-6 text-muted">Loading…</p></div>;
  if (report === null) return <div data-day={scope}><PageHeader title="Test results" back={back} /><p className="p-6 text-muted">There are no results here.</p></div>;

  const stepRow = (s: StartingStep) => {
    const placed = s.ladder.steps[s.placedIdx].exerciseId;
    const working = s.ladder.steps[s.workingIdx]?.exerciseId;
    let line: string;
    if (s.action === 'start') line = `Your starting step: ${lower(placed)}`;
    else if (s.action === 'same') line = `The test agrees: ${lower(placed)}`;
    else if (s.action === 'move_up') line = `You're on ${lower(working)}; the test suggests ${lower(placed)}`;
    else line = `You're already on ${lower(working)}. Nothing changes.`;
    return (
      <li key={s.ladder.id} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3" data-testid="starting-step" data-ladder={s.ladder.id} data-action={s.action}>
        <Link to={`/cali/ladder/${s.ladder.id}`} className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{s.ladder.name}</span>
          <span className="block text-[14px] text-muted">{line}</span>
        </Link>
        {s.action === 'move_up' && report.isLatest && (
          <button onClick={() => void repo.cali.setStepOverride(s.ladder.id, placed)} className="h-12 shrink-0 rounded-xl bg-day px-4 text-[15px] font-semibold text-on-day">Move up</button>
        )}
      </li>
    );
  };

  return (
    <div className="pb-10" data-day={scope}>
      <PageHeader title="Test results" back={back} subtitle={formatDateLong(report.date)} day={scope} />

      <section className="px-4 pt-4" aria-labelledby="profile-h">
        <h2 id="profile-h" className="font-display text-[22px] font-bold">Strength profile</h2>
        <div className="mt-2 rounded-2xl bg-surface p-4">
          <StrengthRadar profile={report.profile} before={report.before} />
          {report.before && (
            <p className="mt-1 flex items-center justify-center gap-4 text-[13px] text-muted">
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-sm bg-day opacity-60" />Today</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-dashed border-muted" />Last test</span>
            </p>
          )}
          <div className="mt-3"><ProfileList profile={report.profile} levelNames={LEVEL_NAMES} /></div>
        </div>
        <p className="mt-2 text-[13px] text-muted">Levels are a guide for choosing your starting steps.</p>
      </section>

      <section className="mt-6 px-4" aria-labelledby="tests-h">
        <h2 id="tests-h" className="font-display text-[22px] font-bold">Your results</h2>
        <ul className="mt-2 space-y-1.5 rounded-2xl bg-surface p-4 text-[15px]" data-testid="test-lines">
          {report.lines.map((l) => <li key={l.test.id}>{l.text}</li>)}
        </ul>
      </section>

      {report.level && (
        <section className="mt-6 px-4" data-testid="training-level">
          <h2 className="font-display text-[22px] font-bold">Training level: {TRAINING_LEVEL_WORD[report.level]}</h2>
          <p className="mt-1 text-[15px] text-muted">{plan ? 'At this level a plan uses' : 'When you make a plan, it will use'} about {report.typicalSets} sets per main exercise.</p>
        </section>
      )}

      {report.starting.length > 0 && (
        <section className="mt-6 px-4" aria-labelledby="start-h">
          <h2 id="start-h" className="font-display text-[22px] font-bold">Your starting steps</h2>
          {!report.isLatest && <p className="mt-1 text-[14px] text-muted">From your latest test. Move up is offered there.</p>}
          <ul className="mt-2 space-y-2" data-testid="starting-steps">{report.starting.map(stepRow)}</ul>
          <p className="mt-2 text-[13px] text-muted">A test never moves you down. Use Set my step on a ladder if you want an easier step.</p>
        </section>
      )}

      {plan && report.isLatest && report.level && (
        <div className="mt-8 px-4">
          {updated || plan.level === report.level ? (
            <p className="rounded-2xl bg-surface p-4 text-[15px]" role="status" data-testid="plan-updated">
              {updated ? 'Plan updated. ' : ''}{plan.name} uses your {TRAINING_LEVEL_WORD[plan.level ?? 'beginner'].toLowerCase()} level and your current steps.
            </p>
          ) : (
            <button onClick={() => void repo.cali.updatePlanLevel().then(() => setUpdated(true))} className="h-14 w-full rounded-2xl border-2 border-day text-[17px] font-semibold">Update my plan</button>
          )}
        </div>
      )}

      <div className="mt-4 px-4">
        <button onClick={() => nav(back, { replace: true })} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-semibold text-on-btn">{!from && toPlan ? 'See my plan' : 'Done'}</button>
      </div>
    </div>
  );
}

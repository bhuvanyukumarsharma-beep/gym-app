// The level test in progress `/cali/test/run/:sessionId` (calisthenics spec 13.2): warm-up, then one screen per test in the
// LOGIC 9.3 order with the counter, the hold timer or the step list, a rest countdown between tests, and the results at the end.
// Which tests you picked and skipped live in kv `cali.testRun`, so a reload carries on from the next test.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { PageHeader } from '@/components/PageHeader';
import { HoldTest, RepCounter, StepChoice, type StepChoiceRow } from '@/components/cali/test/TestInputs';
import { TestRest } from '@/components/cali/test/TestRest';
import { TestWarmupCard } from '@/components/cali/test/TestWarmupCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useKit, useLadderStatuses, useLatestTestResults, useOpenTestResults, useTestRun } from '@/data/caliHooks';
import { TEST_BY_ID, WARMUPS } from '@/data/caliSeed';
import { useExercises, useSession, useSettings } from '@/data/hooks';
import { DEFAULT_CALI_SETTINGS, repo } from '@/data/repo';
import { dayScope } from '@/domain/cali/focus';
import { stepAvailable } from '@/domain/cali/ladders';
import { CALI_TEST_REST_S } from '@/domain/cali/constants';
import { flowTests, nextTest, stepTestSet, testWarmup } from '@/domain/cali/tests';
import { isoDateLocal } from '@/domain/time';
import type { TestResult } from '@/types';

export function TestRunScreen() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const { session, ready: sessionReady } = useSession(sessionId);
  const run = useTestRun();
  const results = useOpenTestResults(sessionId);
  const before = useLatestTestResults();
  const { byId } = useExercises();
  const { kit } = useKit();
  const ladders = useLadderStatuses();
  const settings = useSettings();
  const cali = { ...DEFAULT_CALI_SETTINGS, ...settings.cali };
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [ending, setEnding] = useState(false);
  const finishing = useRef(false);
  const scope = dayScope('cali', 'test');

  const order = useMemo(() => {
    if (!run || !results || !before) return [];
    const today = new Map<string, TestResult>([...results].map(([testId, r]) => [testId, { testId, date: isoDateLocal(new Date()), sessionId: run.sessionId, ...r }]));
    return flowTests(run.picked, today, before);
  }, [run, results, before]);
  const done = useMemo(() => new Set([...(results?.keys() ?? []), ...(run?.skipped ?? [])]), [results, run]);
  const current = nextTest(order, done);

  const finish = useCallback(async () => {
    if (!sessionId || finishing.current) return;
    finishing.current = true;
    const kept = await repo.finishSession(sessionId);
    await repo.cali.endTestRun();
    nav(kept ? `/cali/test/${sessionId}` : (await repo.cali.getTestReturn(sessionId)) ?? '/', { replace: true });
  }, [sessionId, nav]);
  const endRest = useCallback(() => setRestUntil(null), []);
  // Every test saved or skipped: finish the workout and show the results.
  const allDone = !!run && !!results && !!before && run.warmupDone && current == null && session?.status === 'active';
  useEffect(() => {
    if (allDone) void finish();
  }, [allDone, finish]);

  if (sessionReady && session?.status === 'finished') return <Navigate to={`/cali/test/${sessionId}`} replace />;
  if ((sessionReady && !session) || run === null) return <Navigate to="/cali/test" replace />;
  if (!run || !results || !before || !sessionReady || !ladders) return <div data-day={scope}><PageHeader title="Level test" back="/" /><p className="p-6 text-muted">Loading…</p></div>;

  const header = (subtitle?: string) => (
    <PageHeader
      title="Level test"
      back="/"
      subtitle={subtitle}
      day={scope}
      right={<button onClick={() => setEnding(true)} className="h-11 rounded-full px-3 text-[15px] font-semibold">End test</button>}
    />
  );
  const endDialog = (
    <ConfirmDialog
      open={ending}
      title="End the test now?"
      confirmLabel="End test"
      cancelLabel="Keep going"
      onCancel={() => setEnding(false)}
      onConfirm={() => {
        setEnding(false);
        void finish();
      }}
    >
      {results.size > 0 ? 'The results you saved are kept. Tests you didn\'t do keep your earlier results.' : 'Nothing is saved yet, so the test is discarded.'}
    </ConfirmDialog>
  );

  if (!run.warmupDone) {
    return (
      <div className="pb-10" data-day={scope}>
        {header('Warm-up')}
        <TestWarmupCard blocks={testWarmup(WARMUPS, kit)} exercises={byId} done={session?.warmupDone ?? []} onTicks={(ids) => void repo.cali.setTicks(run.sessionId, 'warmupDone', ids)} onDone={() => void repo.cali.updateTestRun({ warmupDone: true })} />
        {endDialog}
      </div>
    );
  }

  if (!current) {
    return <div data-day={scope}>{header()}<p className="p-6 text-muted">Working out your results…</p></div>;
  }

  const test = TEST_BY_ID.get(current)!;
  const position = `Test ${order.indexOf(current) + 1} of ${order.length}`;
  if (restUntil != null) {
    return (
      <div className="pb-10" data-day={scope}>
        {header(position)}
        <TestRest until={restUntil} nextName={test.name} onDone={endRest} />
        {endDialog}
      </div>
    );
  }

  const exercise = byId.get(test.exerciseId ?? '') ?? null;
  const save = async (value: number, stepExerciseId?: string) => {
    await repo.cali.saveTestResult(run.sessionId, test.id, value, stepExerciseId);
    const left = order.filter((id) => id !== test.id && !done.has(id));
    if (left.length > 0) setRestUntil(Date.now() + CALI_TEST_REST_S * 1000);
  };
  const skip = () => void repo.cali.updateTestRun({ skipped: [...run.skipped, test.id] });

  let input;
  if (test.kind === 'max_reps') input = <RepCounter key={test.id} onSave={(n) => void save(n)} />;
  else if (test.kind === 'max_hold') input = <HoldTest key={test.id} name={test.name} cali={cali} day={scope} onSave={(s) => void save(s)} />;
  else {
    const ladder = ladders.ladders.find((l) => l.id === test.ladderId);
    const status = ladder ? ladders.statuses.get(ladder.id) : undefined;
    const rows: StepChoiceRow[] = (ladder?.steps ?? []).map((step, i) => {
      const ex = byId.get(step.exerciseId);
      return {
        exerciseId: step.exerciseId,
        name: ex?.name ?? step.exerciseId,
        target: stepTestSet(step, ex).text,
        locked: stepAvailable(step, { exercises: byId, kit }) ? null : status?.lockedReasons[i] ?? 'Needs equipment you have not ticked',
      };
    });
    input = <StepChoice key={test.id} rows={rows} onSave={(id) => void save(0, id)} />;
  }

  // The last protocol line says what counts; a highest-step test's lines are all steps.
  const stepTest = test.kind === 'highest_step';
  const steps = stepTest ? test.protocol : test.protocol.slice(0, -1);
  const counts = stepTest ? null : test.protocol[test.protocol.length - 1];
  return (
    <div className="pb-10" data-day={scope}>
      {header(position)}
      <section className="px-4 pt-4" data-testid="test-screen" data-test={test.id}>
        <div className="flex items-center gap-3">
          {exercise && <ExerciseThumb exercise={exercise} width={72} />}
          <h2 className="font-display text-[26px] font-bold leading-tight">{test.name}</h2>
        </div>
        <details className="mt-3 rounded-2xl bg-surface p-4" open>
          <summary className="cursor-pointer text-[15px] font-semibold">How to do it</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          {counts && <p className="mt-3 text-[15px]"><span className="text-muted">What counts: </span><strong>{counts}</strong></p>}
        </details>
        <div className="mt-5">{input}</div>
        <button onClick={skip} className="mt-4 h-12 w-full rounded-2xl border border-line text-[15px] font-semibold" data-testid="skip-test">Skip this test</button>
      </section>
      {endDialog}
    </div>
  );
}

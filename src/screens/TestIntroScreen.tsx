// Level test intro `/cali/test` (calisthenics spec 13.1): the tests that apply to your kit, optional ones with a tick, "About
// 15–20 minutes", and Start test. A test already in progress opens where you left it.
import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconCheck } from '@/components/ui/Icons';
import { useKit, useTestRun } from '@/data/caliHooks';
import { TESTS } from '@/data/caliSeed';
import { useActiveSession } from '@/data/hooks';
import { repo } from '@/data/repo';
import { dayScope } from '@/domain/cali/focus';
import { introRows } from '@/domain/cali/tests';

export function TestIntroScreen() {
  const nav = useNavigate();
  // Started while making a plan: the results lead back there (`returnTo`).
  const state = useLocation().state as { from?: string; returnTo?: string } | null;
  const back = state?.from ?? '/';
  const { kit, ready: kitReady } = useKit();
  const run = useTestRun();
  const { session: active, ready: activeReady } = useActiveSession();
  const rows = useMemo(() => introRows(TESTS, kit), [kit]);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [blocked, setBlocked] = useState(false);
  const [starting, setStarting] = useState(false);

  if (run) return <Navigate to={`/cali/test/run/${run.sessionId}`} replace />;
  const loading = !kitReady || run === undefined || !activeReady;
  const isOn = (id: string, def: boolean) => (def ? !unticked.has(id) : ticked.has(id));
  const toggle = (id: string, def: boolean) => {
    const set = def ? unticked : ticked;
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    (def ? setUnticked : setTicked)(next);
  };
  const picked = rows.filter((r) => r.required || isOn(r.test.id, r.ticked)).map((r) => r.test.id);

  const start = async () => {
    if (active) {
      setBlocked(true);
      return;
    }
    setStarting(true);
    try {
      const id = await repo.cali.startTestSession(picked);
      if (state?.returnTo) await repo.cali.setTestReturn(id, state.returnTo);
      nav(`/cali/test/run/${id}`, { replace: true });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="pb-10" data-day={dayScope('cali', 'test')}>
      <PageHeader title="Level test" back={back} day={dayScope('cali', 'test')} />
      <section className="px-4 pt-4">
        <p className="text-[17px] font-semibold">Find the right starting steps.</p>
        <p className="mt-1 text-[15px] text-muted">About 15–20 minutes. Each test is one all-out set, with 3 minutes' rest between them. You can skip any test.</p>
        <p className="mt-2 text-[13px] text-muted">Levels are a guide for choosing your starting steps.</p>
      </section>
      <section className="mt-5 px-4" aria-label="Tests">
        <ul className="space-y-2" data-testid="intro-tests">
          {rows.map((r) => {
            const on = r.required || isOn(r.test.id, r.ticked);
            return (
              <li key={r.test.id}>
                <button
                  role="checkbox"
                  aria-checked={on}
                  aria-disabled={r.required}
                  onClick={() => !r.required && toggle(r.test.id, r.ticked)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface px-4 py-2 text-left"
                >
                  <span className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 ${on ? 'border-day bg-day text-on-day' : 'border-line'}`}>{on && <IconCheck size={18} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{r.test.name}</span>
                    <span className="block text-[13px] text-muted">{r.required ? 'Everyone' : 'Optional'}{r.note ? ` · ${r.note}` : ''}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[13px] text-muted">The tests shown depend on your equipment. Change it in Settings → My equipment.</p>
      </section>
      <div className="mt-6 px-4">
        <button onClick={start} disabled={loading || starting || picked.length === 0} className="h-14 w-full rounded-2xl bg-day text-[17px] font-semibold text-on-day disabled:opacity-40">
          Start test
        </button>
      </div>
      <ConfirmDialog
        open={blocked}
        title="Finish your open workout first"
        confirmLabel="Resume workout"
        cancelLabel="Not now"
        onCancel={() => setBlocked(false)}
        onConfirm={() => {
          setBlocked(false);
          if (active) nav(`/session/${active.id}`);
        }}
      >
        You have a workout open. Finish it before you start the test.
      </ConfirmDialog>
    </div>
  );
}

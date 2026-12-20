// The welcome flow `/welcome` (calisthenics spec 3): what you train, your equipment, goal, days, level, then your plan. It opens by
// itself on an empty phone; "Take a look", "Try calisthenics" and "Set up" open it at "What do you train?". Your answers live in the
// address and the training mode is saved only when you finish or start the test, so leaving half way changes only your equipment.
import type { ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { RestoreBackup } from '@/components/RestoreBackup';
import { KitEditor } from '@/components/cali/KitEditor';
import { useSafetyNote } from '@/components/cali/SafetyNoteSheet';
import { PlanResult } from '@/components/cali/wizard/PlanResult';
import { DaysStep, GoalList, StepFooter, type Patch } from '@/components/cali/wizard/steps';
import { MovementPictogram } from '@/components/movement/pictograms';
import { IconBack } from '@/components/ui/Icons';
import { useLatestTestResults } from '@/data/caliHooks';
import { GOAL_BY_ID, TEMPLATE_BY_ID } from '@/data/caliSeed';
import { repo } from '@/data/repo';
import { trainingModePatch } from '@/domain/cali/mode';
import { WELCOME_STEPS, isWelcomeStep, readAnswers, type WelcomeStep } from '@/domain/cali/onboarding';
import type { TrainingMode } from '@/types';

const TITLE: Record<WelcomeStep, string> = {
  hello: 'Track your training, see your progress',
  train: 'What do you train?',
  kit: 'What do you have?',
  goal: 'What’s your goal?',
  days: 'How often and how long?',
  level: 'Find your level',
  plan: 'Your plan',
};
/** The five dots: the questions that make a plan. */
const DOTS: readonly WelcomeStep[] = ['kit', 'goal', 'days', 'level', 'plan'];
const primary = 'h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40';

export function WelcomeScreen() {
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const safety = useSafetyNote();
  const a = readAnswers(q, { goals: GOAL_BY_ID, templates: TEMPLATE_BY_ID });
  const asked = q.get('step');
  let step: WelcomeStep = isWelcomeStep(asked) ? asked : 'hello';
  // An address without its earlier answers starts at the first one missing.
  const at = WELCOME_STEPS.indexOf(step);
  if (at >= WELCOME_STEPS.indexOf('kit') && (a.mode === null || a.mode === 'gym')) step = 'train';
  else if (at > WELCOME_STEPS.indexOf('goal') && !a.goalId) step = 'goal';
  /** Opened from Home: Back on the first question goes there. */
  const fromHome = q.get('from') === 'home';

  const query = (s: WelcomeStep) => `?${new URLSearchParams([...[...q].filter(([k]) => k !== 'step'), ['step', s]])}`;
  const set = (patch: Patch) =>
    setQ((old) => {
      const p = new URLSearchParams(old);
      for (const [k, v] of Object.entries(patch)) if (v === null) p.delete(k); else p.set(k, v);
      return p;
    }, { replace: true });
  const go = (s: WelcomeStep) => {
    nav(query(s));
    window.scrollTo(0, 0);
  };
  const home = () => nav('/', { replace: true });
  const back = step === 'hello' || (step === 'train' && fromHome) ? null : WELCOME_STEPS[WELCOME_STEPS.indexOf(step) - 1];
  const leave = async () => {
    await repo.cali.markWelcomeSeen();
    home();
  };
  const saveMode = () => repo.saveSettings(trainingModePatch(a.mode!));
  const finish = async () => {
    await saveMode();
    await repo.cali.dismissWhatsNew();
    await leave();
  };
  const test = async () => {
    await saveMode();
    await repo.cali.markWelcomeSeen();
    nav('/cali/test', { state: { from: `/welcome${query('level')}`, returnTo: `/welcome${query('plan')}` } });
  };

  return (
    <div className="min-h-dvh pb-40" data-day="full" data-testid="welcome" data-step={step}>
      <header className="safe-top sticky top-0 z-20 bg-bg/95 backdrop-blur">
        <div className="flex h-[60px] items-center gap-2 px-3">
          <span className="w-16">
            {(back || fromHome) && <button onClick={() => (back ? go(back) : home())} aria-label="Back" className="grid size-12 place-items-center rounded-full"><IconBack /></button>}
          </span>
          <span className="flex flex-1 justify-center">
            {DOTS.includes(step) && (
              <span role="img" aria-label={`Step ${DOTS.indexOf(step) + 1} of ${DOTS.length}`} className="flex gap-2">
                {DOTS.map((d, i) => <span key={d} className={`h-2.5 rounded-full ${d === step ? 'w-6 bg-day' : i < DOTS.indexOf(step) ? 'w-2.5 bg-day opacity-45' : 'w-2.5 bg-raised ring-1 ring-line'}`} />)}
              </span>
            )}
          </span>
          <span className="flex w-16 justify-end">
            <button onClick={() => void leave()} className="h-12 rounded-full px-2 text-[15px] font-semibold">{fromHome ? 'Close' : 'Skip'}</button>
          </span>
        </div>
      </header>

      <main className="px-4">
        {step === 'hello' && (
          <div aria-hidden className="mb-10 mt-10 flex justify-center">
            {(['push', 'pull', 'legs', 'full'] as const).map((d, i) => <div key={d} className={`w-24 shrink-0 ${i ? '-ml-5' : ''}`}><DayDisc day={d} size="md" label="" /></div>)}
          </div>
        )}
        <h1 className={`font-display font-bold ${step === 'hello' ? 'text-[46px] leading-[0.95]' : 'mb-4 text-[34px] leading-tight'}`}>{TITLE[step]}</h1>

        {step === 'hello' && <p className="mt-4 text-[17px] leading-relaxed text-muted">Log workouts in a few taps, see how each movement is improving, and get clear next steps. Your data stays on this phone.</p>}
        {step === 'train' && <TrainStep mode={a.mode} onPick={(mode) => set({ mode })} />}
        {step === 'kit' && <><KitEditor /><p className="mt-2 text-[14px] text-muted">You can change this any time in Settings.</p></>}
        {step === 'goal' && <GoalList goalId={a.goalId} onPick={(goal) => set({ goal })} />}
        {step === 'days' && <DaysStep answers={a} set={set} />}
        {step === 'level' && <LevelStep onTest={() => safety.guard(() => void test())} onSkip={() => safety.guard(() => go('plan'))} />}
        {step === 'plan' && (
          <PlanResult
            input={{ goalId: a.goalId!, templateId: a.templateId, days: a.days, minutes: a.minutes, preferredDays: a.preferredDays, skillPractice: a.skillPractice, gtg: a.gtg, mode: a.mode }}
            here={`/welcome${query('plan')}`}
            onChange={() => go('goal')}
            onDone={finish}
          />
        )}
      </main>

      {step === 'hello' && (
        <StepFooter>
          <div className="w-full">
            <button onClick={() => go('train')} className={primary}>Get started</button>
            <RestoreBackup onDone={home} />
          </div>
        </StepFooter>
      )}
      {step === 'train' && (
        <StepFooter>
          <button disabled={!a.mode} onClick={() => (a.mode === 'gym' ? safety.guard(() => void finish()) : go('kit'))} className={primary}>{a.mode === 'gym' ? 'Start' : 'Next'}</button>
        </StepFooter>
      )}
      {step === 'kit' && <StepFooter><button onClick={() => go('goal')} className={primary}>Next</button></StepFooter>}
      {step === 'goal' && <StepFooter><button disabled={!a.goalId} onClick={() => go('days')} className={primary}>Next</button></StepFooter>}
      {step === 'days' && <StepFooter><button onClick={() => go('level')} className={primary}>Next</button></StepFooter>}
      {safety.sheet}
    </div>
  );
}

function TrainStep({ mode, onPick }: { mode: TrainingMode | null; onPick: (m: TrainingMode) => void }) {
  const plate = (size: string) => <span className={`block ${size}`}><DayDisc day="push" size="md" label="" /></span>;
  const figure = (width: number) => <span className="block rounded-xl bg-raised p-1"><MovementPictogram pattern="pullup" day="pull" width={width} decorative /></span>;
  const options: { id: TrainingMode; label: string; text: string; picture: ReactNode }[] = [
    { id: 'gym', label: 'Gym', text: 'Machines, barbells and dumbbells', picture: plate('w-16') },
    { id: 'cali', label: 'Calisthenics', text: 'Bodyweight: bars, rings, floor', picture: figure(84) },
    { id: 'both', label: 'Both', text: 'Some of each', picture: <>{plate('w-9')}{figure(50)}</> },
  ];
  return (
    <div role="radiogroup" aria-label="What do you train?" className="space-y-3">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={mode === o.id} aria-label={`${o.label}: ${o.text}`} onClick={() => onPick(o.id)} className={`flex min-h-28 w-full items-center gap-4 rounded-2xl border-2 bg-surface p-4 text-left ${mode === o.id ? 'border-day' : 'border-transparent'}`}>
          <span aria-hidden className="flex w-24 shrink-0 items-center justify-center gap-1">{o.picture}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[26px] font-bold leading-tight">{o.label}</span>
            <span className="block text-[15px] text-muted">{o.text}</span>
            {mode === o.id && <span className="block text-[13px] font-semibold text-day">Chosen</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

function LevelStep({ onTest, onSkip }: { onTest: () => void; onSkip: () => void }) {
  const tested = (useLatestTestResults()?.size ?? 0) > 0;
  return (
    <div className="space-y-3">
      <section className="rounded-2xl border-2 border-day bg-surface p-4">
        <h2 className="font-display text-[24px] font-bold leading-tight">{tested ? 'Test again' : 'Take a short test'}</h2>
        <p className="mt-1 text-[15px] text-muted">About 15–20 minutes. It finds the right starting step for each movement.{!tested && ' Recommended.'}</p>
        <button onClick={onTest} className={`mt-3 ${primary}`}>{tested ? 'Test again' : 'Take the test'}</button>
      </section>
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="font-display text-[24px] font-bold leading-tight">{tested ? 'Use your last test' : 'Skip for now'}</h2>
        <p className="mt-1 text-[15px] text-muted">{tested ? 'Your plan starts from the steps you reached.' : 'Start from the easier steps and let the app adjust as you log.'}</p>
        <button onClick={onSkip} className="mt-3 h-14 w-full rounded-2xl border border-line text-[17px] font-semibold">{tested ? 'See my plan' : 'Skip the test'}</button>
      </section>
    </div>
  );
}

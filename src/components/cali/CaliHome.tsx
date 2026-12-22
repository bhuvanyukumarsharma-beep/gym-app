import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { BackupReminder, LastSessionCard, PhotoReminder, RecapCard, ThisWeekCard } from '@/components/HomeCards';
import { InstallCard, UpdateCard } from '@/components/PwaCards';
import { SuggestionCard } from '@/components/SuggestionCard';
import { WeighInSheet } from '@/components/WeighInSheet';
import { ModeSwitch } from './ModeSwitch';
import { CoachCard } from '@/components/coach/CoachCard';
import { GtgCard } from './GtgCard';
import { LaddersStrip } from './LaddersStrip';
import { MakePlanCard, NextUpCard } from './NextUpCard';
import { SafetyNoteSheet } from './SafetyNoteSheet';
import { SkillPracticeCard } from './SkillPracticeCard';
import { TestCard } from './TestCard';
import { OpenWorkoutDialogs, ResumeCard, useOpenWorkout } from '@/components/OpenWorkout';
import { usePlanView, useSafetyAcknowledged, useTestCard } from '@/data/caliHooks';
import { useBodyLogs, useSessionRows, useSettings, useSuggestions } from '@/data/hooks';
import { repo } from '@/data/repo';
import { bodyweightOn } from '@/domain/body';
import { CALI_FOCUS_LABEL, CALI_FOCUS_SCOPE } from '@/domain/cali/focus';
import { HOME_FOCUSES, type HomeFocus } from '@/domain/cali/picker';
import { formatDateLong, formatDateWeekday, formatKg, pluralize } from '@/domain/format';
import { homeSuggestions } from '@/domain/rules/engine';
import { isoDateLocal } from '@/domain/time';

/**
 * The calisthenics Home (calisthenics spec 4.1): resume card, Next up from your plan (or Make a plan), the six focus discs, suggestions (shared with the gym), This week, last calisthenics session, weigh-in and
 * reminders. The ladders strip (C2b) and the greasing the groove card (C5) sit between suggestions and This week. The
 * first level test card (C3b) is under the discs before your first workout (spec 4.5), later after This week; a retest is a suggestion (C7).
 */
export function CaliHome({ both }: { both: boolean }) {
  const nav = useNavigate();
  const w = useOpenWorkout();
  const { rows, ready: rowsReady } = useSessionRows();
  const settings = useSettings();
  const [weighing, setWeighing] = useState(false);
  const { logs: bodyLogs, ready: logsReady } = useBodyLogs();
  const today = isoDateLocal(new Date());
  const suggestions = homeSuggestions(useSuggestions(), today);
  const avgWeight = logsReady ? bodyweightOn(today, bodyLogs) : null;

  const caliRows = useMemo(() => rows.filter((r) => r.session.day === 'cali' && r.session.caliFocus !== 'gtg' && r.session.status === 'finished' && r.stats.totalSets > 0), [rows]);
  const lastByFocus = useMemo(() => {
    const m = new Map<string, { date: string; exercises: number }>();
    for (const r of caliRows) {
      const f = r.session.caliFocus ?? 'custom';
      if (!m.has(f)) m.set(f, { date: r.session.startedAt.slice(0, 10), exercises: r.stats.exercises });
    }
    return m;
  }, [caliRows]);

  const firstTest = useTestCard()?.kind === 'first';
  const plan = usePlanView();
  // Calisthenics turned on in Settings: the safety note shows here, once (spec 3.3).
  const unread = useSafetyAcknowledged() === null;
  const [later, setLater] = useState(false);
  const isNew = caliRows.length === 0;

  const start = (focus: HomeFocus) => (w.active ? w.setBlocked(true) : nav(`/cali/start/${focus}`));
  const sameAsLast = async (focus: HomeFocus) => {
    if (w.active) return w.setBlocked(true);
    const r = await repo.cali.startLikeWithSteps(focus);
    if (r) nav(`/session/${r.id}`, { state: r.note ? { note: r.note } : null });
  };

  return (
    <div className="px-4 pb-6 pt-[max(env(safe-area-inset-top),20px)]">
      <p className="text-sm text-muted">{formatDateLong(today)}</p>
      {both && <ModeSwitch current="cali" />}
      <h1 className={`font-display text-[40px] font-bold leading-none ${both ? 'mt-4' : ''}`}>Calisthenics</h1>

      {w.active && <ResumeCard w={w} />}

      {plan && <NextUpCard view={plan} blocked={!!w.active} onBlocked={() => w.setBlocked(true)} />}
      {plan === null && <MakePlanCard />}
      {plan?.practiceToday && <SkillPracticeCard view={plan} blocked={!!w.active} onBlocked={() => w.setBlocked(true)} />}
      <p data-testid="train-freely" className="mt-4 text-[15px] text-muted">Or train freely with the discs below.</p>

      <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-4" data-testid="focus-discs">
        {HOME_FOCUSES.map((f) => {
          const last = lastByFocus.get(f);
          const label = CALI_FOCUS_LABEL[f];
          return (
            <div key={f} className="text-center">
              <DayDisc day={CALI_FOCUS_SCOPE[f]} size="md" label={label} ariaLabel={`Start a ${label} calisthenics workout`} onClick={() => start(f)} />
              <p className="mt-1.5 text-[12px] font-semibold leading-tight">
                {last ? <>Last: {formatDateWeekday(last.date)}<br />{pluralize(last.exercises, 'exercise')}</> : 'Not done yet'}
              </p>
              {last && (
                <button onClick={() => void sameAsLast(f)} className="inline-flex min-h-12 items-center px-2 text-[13px] font-semibold underline underline-offset-2">
                  Same as last time
                </button>
              )}
            </div>
          );
        })}
      </div>

      {rowsReady && firstTest && isNew && <TestCard />}

      {suggestions.length > 0 && (
        <section aria-label="Suggestions" className="mt-5 space-y-2" data-testid="home-suggestions">
          {suggestions.map((s) => <SuggestionCard key={s.id} suggestion={s} compact />)}
        </section>
      )}

      <LaddersStrip hasHistory={caliRows.length > 0} />
      {/* The owner's daily AI review, as on gym Home (C9). Never shows without a passcode. */}
      <CoachCard />
      <GtgCard today={today} />

      {rows.length > 0 && <div className="mt-5"><ThisWeekCard kind="cali" /></div>}
      {firstTest && !isNew && <TestCard />}
      {rows.length > 0 && <div className={firstTest && !isNew ? 'mt-5' : 'mt-3'}><LastSessionCard kind="cali" /></div>}

      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface p-3 pl-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">Body weight · 7-day average</p>
          <p className="num text-[26px] font-bold leading-none" data-testid="home-weight">{avgWeight != null ? `${formatKg(Math.round(avgWeight * 10) / 10)} kg` : 'Not weighed yet'}</p>
        </div>
        <button onClick={() => setWeighing(true)} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold">+ Weigh-in</button>
      </div>

      <BackupReminder lastBackupAt={settings.lastBackupAt} hasWorkouts={rows.some((r) => r.session.status === 'finished')} now={w.now} />
      <RecapCard />
      <PhotoReminder />
      <UpdateCard />
      <InstallCard />

      {isNew && (
        <p className="mt-6 rounded-2xl bg-surface p-4 text-[15px] text-muted">
          {plan ? 'Start your plan, or pick' : 'Make a plan, or pick'} a focus. Tick the exercises you can do with your equipment, then log each set or hold.
        </p>
      )}

      <SafetyNoteSheet open={unread && !later} onClose={() => setLater(true)} onUnderstand={() => setLater(true)} />
      <OpenWorkoutDialogs w={w} today={today} />
      <WeighInSheet open={weighing} onClose={() => setWeighing(false)} />
    </div>
  );
}

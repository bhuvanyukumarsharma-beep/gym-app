import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { BackupReminder, LastSessionCard, PhotoReminder, RecapCard, ThisWeekCard } from '@/components/HomeCards';
import { InstallCard, UpdateCard } from '@/components/PwaCards';
import { SuggestionCard } from '@/components/SuggestionCard';
import { WeighInSheet } from '@/components/WeighInSheet';
import { CoachCard } from '@/components/coach/CoachCard';
import { IconChevron } from '@/components/ui/Icons';
import { useBodyLogs, useExercises, useSettings, useSettingsState, useSuggestions, useSessionRows } from '@/data/hooks';
import { useCaliHomeFlags } from '@/data/caliHooks';
import { CaliHome } from '@/components/cali/CaliHome';
import { ModeSwitch } from '@/components/cali/ModeSwitch';
import { GymHomeCaliCard, TryCalisthenicsLink } from '@/components/cali/HomeExtras';
import { OpenWorkoutDialogs, ResumeCard, useOpenWorkout } from '@/components/OpenWorkout';
import { gymHomeExtras, homeKind, showModeSwitch, type GymHomeExtras } from '@/domain/cali/mode';
import { MUSCLE_BY_ID } from '@/data/seed';
import { dayHints } from '@/domain/weekly';
import { repo } from '@/data/repo';
import { DAYS, DAY_BLURB, DAY_LABEL } from '@/domain/constants';
import { formatDateLong, formatDateShort, formatDateWeekday, formatKg, formatVolume, pluralize } from '@/domain/format';
import { bodyweightOn } from '@/domain/body';
import { homeSuggestions } from '@/domain/rules/engine';
import { isDay, suggestNextDay } from '@/domain/session';
import { isoDateLocal } from '@/domain/time';
import type { SessionDay } from '@/types';

interface LastDone {
  date: string;
  exercises: number;
}

/** Home: the gym Home, or the calisthenics Home (calisthenics spec 2.1). Waits for the settings so it never shows the wrong one first. */
export function HomeScreen() {
  const { settings, ready } = useSettingsState();
  const flags = useCaliHomeFlags();
  // Without a training mode this may be an empty phone: wait to know, then open the welcome flow (calisthenics spec 3.1).
  if (!ready || (!settings.trainingMode && !flags)) return <div className="min-h-dvh" />;
  if (flags?.welcome) return <Navigate to="/welcome" replace />;
  if (homeKind(settings) === 'cali') return <CaliHome both={showModeSwitch(settings)} />;
  const extras = flags ? gymHomeExtras(settings, flags.whatsNew, flags.tryDismissed) : { whatsNew: false, setUp: false, tryLink: false };
  return <GymHome both={showModeSwitch(settings)} extras={extras} />;
}


function GymHome({ both, extras }: { both: boolean; extras: GymHomeExtras }) {
  const nav = useNavigate();
  const w = useOpenWorkout();
  const { active, now, setBlocked } = w;
  const { rows } = useSessionRows();
  const [weighing, setWeighing] = useState(false);
  const { logs: bodyLogs, ready: logsReady } = useBodyLogs();
  const today = isoDateLocal(new Date());

  // rows are newest first. "Last done" and "Suggested next" look only at finished workouts that have sets.
  const finishedRows = useMemo(() => rows.filter((r) => r.session.status === 'finished' && r.stats.totalSets > 0), [rows]);
  const lastByDay = useMemo(() => {
    const m = new Map<SessionDay, LastDone>();
    for (const r of finishedRows) {
      if (!m.has(r.session.day)) m.set(r.session.day, { date: r.session.startedAt.slice(0, 10), exercises: r.stats.exercises });
    }
    return m;
  }, [finishedRows]);
  const suggested = useMemo(() => suggestNextDay(finishedRows.map((r) => r.session.day)), [finishedRows]);

  const allSuggestions = useSuggestions();
  const suggestions = homeSuggestions(allSuggestions, today);
  const { byId } = useExercises();
  const settings = useSettings();
  const hints = useMemo(() => dayHints(allSuggestions, (id) => byId.get(id)?.day, today), [allSuggestions, byId, today]);
  const avgWeight = logsReady ? bodyweightOn(today, bodyLogs) : null;
  // The gym Home lists gym workouts only; calisthenics ones are on the calisthenics Home (calisthenics spec 2.2).
  const finished = rows.filter((r) => r.session.status === 'finished' && r.session.day !== 'cali').slice(0, 3);

  const start = (day: SessionDay) => (active ? setBlocked(true) : nav(`/start/${day}`));
  const sameAsLast = async (day: SessionDay) => {
    if (active) return setBlocked(true);
    const id = await repo.startSessionLike(day);
    if (id) nav(`/session/${id}`);
  };

  const sameLink = (day: SessionDay) => (
    <button onClick={() => void sameAsLast(day)} className="inline-flex min-h-12 items-center px-2 text-[13px] font-semibold underline underline-offset-2">
      Same as last time
    </button>
  );

  return (
    <div className="px-4 pb-6 pt-[max(env(safe-area-inset-top),20px)]">
      <p className="text-sm text-muted">{formatDateLong(today)}</p>
      {both && <ModeSwitch current="gym" />}
      <h1 className={`font-display text-[40px] font-bold leading-none ${both ? 'mt-4' : ''}`}>What are you training?</h1>

      {active && <ResumeCard w={w} />}

      <div className="mt-7 grid grid-cols-3 gap-3">
        {DAYS.map((d) => {
          const last = lastByDay.get(d);
          return (
            <div key={d} className="text-center">
              <div className="relative">
                {suggested === d && (
                  <span className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-btn px-2.5 py-0.5 text-[11px] font-bold text-on-btn">
                    Suggested next
                  </span>
                )}
                <DayDisc day={d} onClick={() => start(d)} />
              </div>
              <p className="mt-2 text-[13px] leading-tight text-muted">{DAY_BLURB[d]}</p>
              <p className="mt-0.5 text-[12px] font-semibold leading-tight">
                {last ? <>Last: {formatDateWeekday(last.date)}<br />{pluralize(last.exercises, 'exercise')}</> : 'Not done yet'}
              </p>
              {last && sameLink(d)}
              {hints[d] && <p data-testid="day-hint" className="mx-auto mt-0.5 max-w-[110px] text-[12px] font-semibold leading-tight text-amber">{MUSCLE_BY_ID.get(hints[d] as string)?.label} low last week</p>}
            </div>
          );
        })}
      </div>

      <div data-day="core" className="mt-3 flex items-center gap-2 rounded-2xl bg-surface p-2 pl-3">
        <button onClick={() => start('other')} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" aria-label="Something else: start any exercises, from every day">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-day num text-[13px] font-bold text-on-day">Other</span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold leading-tight">Something else</span>
            <span className="block truncate text-[12px] text-muted">
              {lastByDay.has('other') ? `Last: ${formatDateWeekday(lastByDay.get('other')!.date)} · ${pluralize(lastByDay.get('other')!.exercises, 'exercise')}` : 'Any exercises, from every day'}
            </span>
          </span>
        </button>
        {lastByDay.has('other') && sameLink('other')}
      </div>

      {(extras.whatsNew || extras.setUp) && <GymHomeCaliCard kind={extras.whatsNew ? 'whatsNew' : 'setUp'} />}

      {suggestions.length > 0 && (
        <section aria-label="Suggestions" className="mt-5 space-y-2" data-testid="home-suggestions">
          {suggestions.map((s) => <SuggestionCard key={s.id} suggestion={s} compact />)}
        </section>
      )}

      <CoachCard />

      {rows.length > 0 && (
        <div className="mt-5 space-y-3">
          <ThisWeekCard />
          <LastSessionCard />
        </div>
      )}

      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface p-3 pl-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">Body weight · 7-day average</p>
          <p className="num text-[26px] font-bold leading-none" data-testid="home-weight">{avgWeight != null ? `${formatKg(Math.round(avgWeight * 10) / 10)} kg` : 'Not weighed yet'}</p>
        </div>
        <button onClick={() => setWeighing(true)} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold">+ Weigh-in</button>
      </div>

      <BackupReminder lastBackupAt={settings.lastBackupAt} hasWorkouts={finished.length > 0} now={now} />
      <RecapCard />
      <PhotoReminder />
      <UpdateCard />
      <InstallCard />

      {rows.length === 0 && (
        <p className="mt-6 rounded-2xl bg-surface p-4 text-[15px] text-muted">
          Pick a day. You will see the usual exercises for it, tick the ones you do, and log each set in two taps.
        </p>
      )}

      {finished.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 font-display text-[22px] font-bold">Recent workouts</h2>
          <ul className="space-y-2">
            {finished.map(({ session, stats }) => (
              <li key={session.id}>
                <Link to={`/session/${session.id}/summary`} data-day={session.day} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
                  {isDay(session.day) ? <DayDisc day={session.day} size="sm" /> : <span className="size-11 rounded-full bg-day" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{DAY_LABEL[session.day]} · {formatDateShort(session.startedAt.slice(0, 10))}</p>
                    <p className="text-sm text-muted">{pluralize(stats.exercises, 'exercise')} · {pluralize(stats.totalSets, 'set')} · {formatVolume(stats.volumeKg)}</p>
                  </div>
                  <IconChevron size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {extras.tryLink && <TryCalisthenicsLink />}

      <OpenWorkoutDialogs w={w} today={today} />
      <WeighInSheet open={weighing} onClose={() => setWeighing(false)} />
    </div>
  );
}

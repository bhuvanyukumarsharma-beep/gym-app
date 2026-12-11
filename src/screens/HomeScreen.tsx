import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { BackupReminder, LastSessionCard, PhotoReminder, RecapCard, ThisWeekCard } from '@/components/HomeCards';
import { InstallCard, UpdateCard } from '@/components/PwaCards';
import { SuggestionCard } from '@/components/SuggestionCard';
import { WeighInSheet } from '@/components/WeighInSheet';
import { CoachCard } from '@/components/coach/CoachCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconChevron } from '@/components/ui/Icons';
import { useActiveSession, useBodyLogs, useExercises, useNow, useSettings, useSuggestions, useSessionEntries, useSessionRows } from '@/data/hooks';
import { MUSCLE_BY_ID } from '@/data/seed';
import { dayHints } from '@/domain/weekly';
import { repo } from '@/data/repo';
import { DAYS, DAY_BLURB, DAY_LABEL } from '@/domain/constants';
import { formatDateLong, formatDateShort, formatDateWeekday, formatKg, formatVolume, pluralize, resumeCardLine, staleDayWord, timeOf } from '@/domain/format';
import { bodyweightOn } from '@/domain/body';
import { homeSuggestions } from '@/domain/rules/engine';
import { isStaleSession, suggestNextDay } from '@/domain/session';
import { isoDateLocal } from '@/domain/time';
import type { SessionDay } from '@/types';

interface LastDone {
  date: string;
  exercises: number;
}

export function HomeScreen() {
  const nav = useNavigate();
  const { session: active } = useActiveSession();
  const { entries: activeEntries, ready: entriesReady } = useSessionEntries(active?.id);
  const { rows } = useSessionRows();
  const now = useNow(30_000);
  const [blocked, setBlocked] = useState(false);
  const [staleDismissed, setStaleDismissed] = useState(false);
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
  const finished = rows.filter((r) => r.session.status === 'finished').slice(0, 3);
  const activeSets = activeEntries.reduce((n, e) => n + e.sets.length, 0);

  const lastSetAt = useMemo(
    () => activeEntries.flatMap((e) => e.sets).reduce<string | null>((m, s) => (m === null || Date.parse(s.completedAt) > Date.parse(m) ? s.completedAt : m), null),
    [activeEntries],
  );
  const stale = !!active && entriesReady && !staleDismissed && isStaleSession(active.startedAt, lastSetAt, now);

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
      <h1 className="font-display text-[40px] font-bold leading-none">What are you training?</h1>

      {active && (
        <Link
          to={`/session/${active.id}`}
          data-day={active.day}
          className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-day bg-surface p-3"
        >
          {active.day !== 'other' ? <DayDisc day={active.day} size="sm" /> : <span className="size-11 rounded-full bg-day" />}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Workout in progress</p>
            <p className="text-sm text-muted">
              {resumeCardLine(active.day, activeEntries.length, activeSets, now - Date.parse(active.startedAt))}
            </p>
          </div>
          <span className="flex items-center gap-1 text-[15px] font-semibold">Resume<IconChevron size={18} /></span>
        </Link>
      )}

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
                  {session.day !== 'other' ? <DayDisc day={session.day} size="sm" /> : <span className="size-11 rounded-full bg-day" />}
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
        You have a {active ? DAY_LABEL[active.day].toLowerCase() : ''} workout open. Resume it, and tap Finish workout when you are done.
      </ConfirmDialog>

      {active && lastSetAt && (
        <ConfirmDialog
          open={stale}
          title={`Finish ${staleDayWord(lastSetAt.slice(0, 10), today)} ${DAY_LABEL[active.day]} at ${timeOf(lastSetAt)}?`}
          confirmLabel="Yes, finish"
          cancelLabel="No, keep open"
          onCancel={() => setStaleDismissed(true)}
          onConfirm={async () => {
            await repo.finishStale(active.id);
            setStaleDismissed(true);
          }}
        >
          That was your last set. Your workout will end at that time. Choose No to keep it open.
        </ConfirmDialog>
      )}
      {active && !lastSetAt && (
        <ConfirmDialog
          open={stale}
          danger
          title={`Discard ${staleDayWord(active.startedAt.slice(0, 10), today)} ${DAY_LABEL[active.day]}?`}
          confirmLabel="Discard"
          cancelLabel="Keep open"
          onCancel={() => setStaleDismissed(true)}
          onConfirm={async () => {
            await repo.finishStale(active.id);
            setStaleDismissed(true);
          }}
        >
          You never logged a set in it, so there is nothing to save. Discarding removes it.
        </ConfirmDialog>
      )}
      <WeighInSheet open={weighing} onClose={() => setWeighing(false)} />
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BodyMap } from '@/components/bodymap/BodyMap';
import { DayDisc } from '@/components/DayDisc';
import { IconChevron } from '@/components/ui/Icons';
import { useExercises, usePersonalWeights, useLastPhotoDate, useProfile, useProgressInputs, useRegions, useSettings, useSuggestions } from '@/data/hooks';
import { backupDue } from '@/domain/backup';
import { weekStartMonday } from '@/domain/chart';
import { saveBackupFile } from '@/state/saveBackup';
import { DAY_LABEL } from '@/domain/constants';
import { isDay } from '@/domain/session';
import { isRecord } from '@/domain/cali/records';
import { CALI_FOCUS_LABEL, CALI_FOCUS_SHORT, dayScope, workoutLabel } from '@/domain/cali/focus';
import { formatDateWeekday, pluralize } from '@/domain/format';
import { PHOTO_INTERVAL_DEFAULT, photoReminderDue } from '@/domain/photos';
import { homeRecapMonth, monthLabel } from '@/domain/recap';
import { buildWeeklyReport } from '@/domain/weekly';
import { isoDateLocal } from '@/domain/time';

/** "This week": a small front-and-back volume heat map and how many workouts so far. Tap it for the weekly report (spec Home item 3). */
export function ThisWeekCard({ kind = 'gym' }: { kind?: 'gym' | 'cali' }) {
  const data = useProgressInputs();
  const { byId } = useExercises();
  const suggestions = useSuggestions();
  const { profile } = useProfile();
  const regions = useRegions();
  const personal = usePersonalWeights(data);
  const today = isoDateLocal(new Date());
  const monday = weekStartMonday(today);
  const report = useMemo(
    () => (data ? buildWeeklyReport({ stats: data.stats, sessions: data.sessions, pain: data.pain, logs: data.logs, exById: byId, regions, profile, suggestions, today, personal }, monday) : null),
    [data, byId, profile, suggestions, today, monday, regions, personal],
  );
  const focusCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of data?.sessions ?? []) if (x.day === 'cali' && x.date >= monday && x.date <= today) m.set(x.caliFocus ?? 'custom', (m.get(x.caliFocus ?? 'custom') ?? 0) + 1);
    return [...m.entries()].map(([f, n]) => `${CALI_FOCUS_LABEL[f as keyof typeof CALI_FOCUS_LABEL]} ${n}`);
  }, [data, monday, today]);
  if (!report) return null;
  const s = report.sessions;
  // Gym Home: the gym days, then calisthenics as one count. Calisthenics Home: per focus, then the gym as one count (spec 4.1).
  const parts =
    kind === 'cali'
      ? [...focusCounts, s.total - s.cali > 0 && `Gym ${s.total - s.cali}`]
      : [s.push && `Push ${s.push}`, s.pull && `Pull ${s.pull}`, s.legs && `Legs ${s.legs}`, s.other && `Other ${s.other}`, s.cali && `Calisthenics ${s.cali}`];
  return (
    <Link to={`/report/${monday}`} data-testid="this-week" className="block rounded-2xl bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-[22px] font-bold leading-none">This week</h2>
          <p className="mt-1 text-[13px] text-muted">
            {s.total === 0 ? 'No workouts yet' : `${pluralize(s.total, 'workout')} so far`}
            {s.total > 0 && ` · ${parts.filter(Boolean).join(' · ')}`}
          </p>
        </div>
        <span className="flex items-center gap-1 text-[14px] font-semibold">Report<IconChevron size={16} /></span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1" aria-label="Sets this week on the body, front and back">
        <BodyMap view="front" mode="heatmap" heat={report.levels} readOnly />
        <BodyMap view="back" mode="heatmap" heat={report.levels} readOnly />
      </div>
      <p className="mt-1 text-[12px] text-muted">Grey: no sets yet. Pale: below target. Medium: in target. Dark: above.</p>
    </Link>
  );
}

/** "Last session": date, day type, the exercises, and any records. Each Home shows its own kind of workout (calisthenics spec 2.2). */
export function LastSessionCard({ kind = 'gym' }: { kind?: 'gym' | 'cali' }) {
  const data = useProgressInputs();
  const { byId } = useExercises();
  const last = useMemo(() => {
    const mine = (data?.sessions ?? []).filter((x) => (kind === 'cali') === (x.day === 'cali'));
    if (!data || mine.length === 0) return null;
    const s = [...mine].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const entryIds = new Set(data.entries.filter((e) => e.sessionId === s.id).map((e) => e.id));
    const stats = data.stats.filter((x) => entryIds.has(x.entryId));
    return { s, stats, prs: stats.filter((x) => isRecord(x, s.day === 'cali')) };
  }, [data, kind]);
  if (!last) return null;
  const names = last.stats.map((x) => byId.get(x.exerciseId)?.name).filter((n): n is string => !!n);
  return (
    <Link to={`/session/${last.s.id}/summary`} data-testid="last-session" data-day={dayScope(last.s.day, last.s.caliFocus)} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
      {isDay(last.s.day) ? <DayDisc day={last.s.day} size="sm" /> : last.s.day === 'cali' ? <DayDisc day={dayScope('cali', last.s.caliFocus)} label={CALI_FOCUS_SHORT[last.s.caliFocus ?? 'custom']} size="sm" /> : <span className="size-11 shrink-0 rounded-full bg-day" />}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-muted">Last session · {formatDateWeekday(last.s.date)}</p>
        <p className="font-semibold">{workoutLabel(last.s.day, last.s.caliFocus, (d) => DAY_LABEL[d])} · {pluralize(names.length, 'exercise')}</p>
        <p className="truncate text-[13px] text-muted">{names.slice(0, 3).join(', ')}{names.length > 3 ? ` +${names.length - 3}` : ''}</p>
        {last.prs.length > 0 && <p className="mt-0.5 text-[13px] font-semibold text-ok">{pluralize(last.prs.length, 'new record')}</p>}
      </div>
      <IconChevron size={18} className="shrink-0 text-muted" />
    </Link>
  );
}

/** After BACKUP_REMINDER_DAYS without a backup: a card with a one-tap save (the share sheet where the phone has one, else a download). */
export function BackupReminder({ lastBackupAt, hasWorkouts, now }: { lastBackupAt?: string; hasWorkouts: boolean; now: number }) {
  const [state, setState] = useState<{ busy: boolean; text: string | null }>({ busy: false, text: null });
  const { due, days } = backupDue(lastBackupAt, now, hasWorkouts);
  if (!due && !state.text) return null;
  const save = async () => {
    setState({ busy: true, text: null });
    try {
      const r = await saveBackupFile();
      setState({ busy: false, text: r.method === 'cancelled' ? null : `Backup saved: ${r.workouts} workouts.` });
    } catch (e) {
      console.error('Gym App: backup failed', e);
      setState({ busy: false, text: 'The backup could not be saved. Try again from Settings.' });
    }
  };
  if (!due) return <p role="status" data-testid="backup-saved" className="mt-3 rounded-2xl bg-ok/15 px-4 py-3 text-[14px] font-semibold">{state.text}</p>;
  return (
    <div data-testid="backup-reminder" className="mt-3 flex items-center gap-3 rounded-2xl border border-line p-3 pl-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{days == null ? 'No backup yet' : `Last backup ${days} days ago`}</p>
        <p className="text-[13px] text-muted">Your workouts live only on this phone. Save a backup file now and then.</p>
        {state.text && <p role="status" className="mt-1 text-[13px] font-semibold">{state.text}</p>}
      </div>
      <button onClick={() => void save()} disabled={state.busy} className="h-12 shrink-0 rounded-xl bg-btn px-4 font-bold text-on-btn disabled:opacity-50">Save a backup</button>
    </div>
  );
}

/** Time for another set of photos: a card inside the app, never a notification. Not shown before the first set. */
export function PhotoReminder() {
  const last = useLastPhotoDate() ?? null;
  const settings = useSettings();
  const today = isoDateLocal(new Date());
  const { due, weeksSince } = photoReminderDue(last, today, settings.photoIntervalWeeks ?? PHOTO_INTERVAL_DEFAULT);
  if (!due) return null;
  return (
    <Link to="/progress/photos" data-testid="photo-reminder" className="mt-3 flex items-center gap-3 rounded-2xl border border-line p-3 pl-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Time for new photos</p>
        <p className="text-[13px] text-muted">Your last set was {weeksSince} weeks ago. Same spot, same light.</p>
      </div>
      <span className="flex items-center gap-1 text-[15px] font-semibold">Add<IconChevron size={16} /></span>
    </Link>
  );
}

/** From the 1st to the 7th: the month just ended, if you trained in it. */
export function RecapCard() {
  const data = useProgressInputs();
  const today = isoDateLocal(new Date());
  const month = data ? homeRecapMonth(today, data.sessions) : null;
  if (!month) return null;
  return (
    <Link to={`/recap/${month}`} data-testid="recap-card" className="mt-3 flex items-center gap-3 rounded-2xl bg-ink p-4 text-bg">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-bold uppercase tracking-[0.18em] opacity-70">Month in review</p>
        <p className="font-display text-[30px] font-bold uppercase leading-none">{monthLabel(month)}</p>
      </div>
      <span className="flex items-center gap-1 text-[15px] font-semibold">See it<IconChevron size={16} /></span>
    </Link>
  );
}

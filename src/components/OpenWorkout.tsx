// The open workout, shared by the gym and calisthenics Homes: the resume card, "finish it first" and the stale-workout question.
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DayDisc } from './DayDisc';
import { SessionDisc } from './SessionDisc';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { IconChevron } from './ui/Icons';
import { useActiveSession, useNow, useSessionEntries } from '@/data/hooks';
import { repo } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';
import { dayScope, workoutLabel, workoutPath } from '@/domain/cali/focus';
import { resumeCardLine, staleDayWord, timeOf } from '@/domain/format';
import { isDay, isStaleSession } from '@/domain/session';
import type { SessionDay } from '@/types';

/** The open workout, shared by both Homes: its resume card line, the "finish it first" dialog and the stale-workout question. */
export function useOpenWorkout() {
  const { session: active } = useActiveSession();
  const { entries: activeEntries, ready: entriesReady } = useSessionEntries(active?.id);
  const now = useNow(30_000);
  const [blocked, setBlocked] = useState(false);
  const [staleDismissed, setStaleDismissed] = useState(false);
  const lastSetAt = useMemo(
    () => activeEntries.flatMap((e) => e.sets).reduce<string | null>((m, s) => (m === null || Date.parse(s.completedAt) > Date.parse(m) ? s.completedAt : m), null),
    [activeEntries],
  );
  const stale = !!active && entriesReady && !staleDismissed && isStaleSession(active.startedAt, lastSetAt, now);
  const activeSets = activeEntries.reduce((n, e) => n + e.sets.length, 0);
  return { active, activeEntries, activeSets, now, blocked, setBlocked, stale, setStaleDismissed, lastSetAt };
}
export type OpenWorkout = ReturnType<typeof useOpenWorkout>;

/** "Workout in progress · Resume" on either Home. A calisthenics workout shows its focus plate. */
export function ResumeCard({ w }: { w: OpenWorkout }) {
  const { active, activeEntries, activeSets, now } = w;
  if (!active) return null;
  return (
    <Link
      to={workoutPath(active)}
      data-day={dayScope(active.day, active.caliFocus)}
      className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-day bg-surface p-3"
    >
      {active.day === 'cali' ? <SessionDisc session={active} /> : isDay(active.day) ? <DayDisc day={active.day} size="sm" /> : <span className="size-11 rounded-full bg-day" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Workout in progress</p>
        <p className="text-sm text-muted">
          {resumeCardLine(active.day, activeEntries.length, activeSets, now - Date.parse(active.startedAt), workoutLabel(active.day, active.caliFocus, (d) => DAY_LABEL[d]))}
        </p>
      </div>
      <span className="flex items-center gap-1 text-[15px] font-semibold">Resume<IconChevron size={18} /></span>
    </Link>
  );
}

/** "Finish your open workout first" and the stale-workout question, on either Home. */
export function OpenWorkoutDialogs({ w, today }: { w: OpenWorkout; today: string }) {
  const nav = useNavigate();
  const { active, blocked, setBlocked, stale, setStaleDismissed, lastSetAt } = w;
  const label = (d: SessionDay) => (active ? workoutLabel(d, active.caliFocus, (x) => DAY_LABEL[x]) : DAY_LABEL[d]);
  return (
    <>
      <ConfirmDialog
        open={blocked}
        title="Finish your open workout first"
        confirmLabel="Resume workout"
        cancelLabel="Not now"
        onCancel={() => setBlocked(false)}
        onConfirm={() => {
          setBlocked(false);
          if (active) nav(workoutPath(active));
        }}
      >
        You have a {active?.day === 'cali' ? 'calisthenics' : active ? label(active.day).toLowerCase() : ''} workout open. Resume it, and tap Finish workout when you are done.
      </ConfirmDialog>

      {active && lastSetAt && (
        <ConfirmDialog
          open={stale}
          title={`Finish ${staleDayWord(lastSetAt.slice(0, 10), today)} ${label(active.day)} at ${timeOf(lastSetAt)}?`}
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
          title={`Discard ${staleDayWord(active.startedAt.slice(0, 10), today)} ${label(active.day)}?`}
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
    </>
  );
}

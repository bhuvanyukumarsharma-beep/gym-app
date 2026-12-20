// The calisthenics parts of the workout screen (spec 7.2, 7.5): warm-up and timer above the exercises, cool-down below them.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SuggestionCard } from '@/components/SuggestionCard';
import { IconPlay } from '@/components/ui/Icons';
import { useKit, useTimerRun } from '@/data/caliHooks';
import { COOLDOWN, WARMUPS } from '@/data/caliSeed';
import { useSuggestions } from '@/data/hooks';
import { repo, type EntryWithSets } from '@/data/repo';
import { FORMATS, amrapResultText, formatLine, formatPlanOf } from '@/domain/cali/formats';
import { isTimed } from '@/domain/cali/schedule';
import { buildWarmup, cooldownItems } from '@/domain/cali/warmup';
import { isSnoozed } from '@/domain/rules/engine';
import { isoDateLocal } from '@/domain/time';
import type { Exercise, Session } from '@/types';
import { WarmupCard } from './WarmupCard';

interface Props {
  session: Session;
  entries: EntryWithSets[];
  exercises: ReadonlyMap<string, Exercise>;
}

export function CaliSessionTop({ session, entries, exercises }: Props) {
  const { kit } = useKit();
  const blocks = useMemo(() => buildWarmup(WARMUPS, entries.flatMap((e) => exercises.get(e.exerciseId) ?? []), kit), [entries, exercises, kit]);
  const open = session.status === 'active';
  const back = useSuggestions().find((s) => s.ruleId === 'C12' && s.targetId === session.id && !isSnoozed(s, isoDateLocal(new Date())));
  if (!open && !isTimed(session.format)) return null;
  return (
    <div className="space-y-3 px-4 pt-4">
      {open && back && <SuggestionCard suggestion={back} compact />}
      {open && (
        <WarmupCard
          testId="warmup-card" title="Warm-up" doneTitle="Warm-up done" playLabel="Start warm-up timer" groups={blocks} exercises={exercises}
          done={session.warmupDone ?? []} startClosed={entries.some((e) => e.sets.length > 0)} onTicks={(ids) => void repo.cali.setTicks(session.id, 'warmupDone', ids)}
        />
      )}
      {isTimed(session.format) && <FormatCard session={session} canStart={open && entries.length > 0} again={entries.some((e) => e.sets.some((s) => s.type !== 'warmup'))} />}
    </div>
  );
}

function FormatCard({ session, canStart, again }: { session: Session; canStart: boolean; again: boolean }) {
  const run = useTimerRun(session.id);
  const about = FORMATS.find((f) => f.id === session.format)?.about;
  return (
    <section className="rounded-2xl border-2 border-day bg-surface p-4" data-testid="format-card">
      <h2 className="font-display text-[22px] font-bold leading-tight">{formatLine(session.format, formatPlanOf(session))}</h2>
      {session.amrapRounds != null && <p className="font-semibold" data-testid="amrap-line">You did {amrapResultText(session.amrapRounds, session.amrapExtraReps ?? 0)}</p>}
      <p className="text-[14px] text-muted">{about}</p>
      {canStart && (
        <>
          <Link to={`/session/${session.id}/timer`} className="mt-3 flex h-16 items-center justify-center gap-2 rounded-2xl bg-day text-[20px] font-bold text-on-day"><IconPlay size={22} /> {run ? 'Continue timer' : again ? 'Start timer again' : 'Start timer'}</Link>
          <p className="mt-2 text-center text-[13px] text-muted">Or tap an exercise to log it yourself.</p>
        </>
      )}
    </section>
  );
}

export function CaliCooldown({ session, exercises }: Omit<Props, 'entries'>) {
  const { kit } = useKit();
  if (session.status !== 'active') return null;
  return (
    <div className="px-4 pt-3">
      <WarmupCard
        testId="cooldown-card" title="Cool-down" doneTitle="Cool-down done" playLabel="Start cool-down timer" startClosed groups={[{ id: 'cooldown', items: cooldownItems(COOLDOWN, kit) }]}
        exercises={exercises} done={session.cooldownDone ?? []} onTicks={(ids) => void repo.cali.setTicks(session.id, 'cooldownDone', ids)}
      />
    </div>
  );
}

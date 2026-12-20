import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BodyMapSheet } from '@/components/bodymap/BodyMapSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DayDisc } from '@/components/DayDisc';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { BodyWeightSheet } from '@/components/BodyWeightSheet';
import { NextTarget } from '@/components/NextTarget';
import { SuggestionCard } from '@/components/SuggestionCard';
import { PageHeader } from '@/components/PageHeader';
import { useBodyLogs, useEntryStats, useExercises, usePainMarks, useSession, useSessionEntries, useSuggestions } from '@/data/hooks';
import { exerciseSuggestions, isSnoozed } from '@/domain/rules/engine';
import { repo } from '@/data/repo';
import { DAY_LABEL, DEFAULT_BODY_WEIGHT_KG } from '@/domain/constants';
import { jointLabel } from '@/domain/pain';
import { muscleLabel } from '@/data/seed';
import type { JointId } from '@/types';
import { bodyweightOn, latestBodyweight } from '@/domain/body';
import { formatDateLong, formatDuration, formatSet, formatVolume, prBadge, timeOf } from '@/domain/format';
import { isDay, sessionStats } from '@/domain/session';
import { isoDateLocal } from '@/domain/time';
import { SessionDisc } from '@/components/SessionDisc';
import { useCaliSummary, useKit, usePlanSessionInfo } from '@/data/caliHooks';
import { caliBadges } from '@/domain/cali/records';
import { nextLine } from '@/domain/cali/prescribe';
import { amrapResultText, formatLine, formatPlanOf, formatTargetText } from '@/domain/cali/formats';
import { isTimed } from '@/domain/cali/schedule';
import type { Exercise, Ladder } from '@/types';
import { dayScope, workoutLabel } from '@/domain/cali/focus';
import { caliSetText, exercisePhrase, formatHold } from '@/domain/cali/format';
import { caliTotals } from '@/domain/cali/summary';

/** After you finish, and when you open an old workout from History. */
export function SummaryScreen() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const location = useLocation();
  const navState = location.state as { from?: string; weighed?: boolean } | null;
  const fromFinish = navState?.from === 'finish';
  const { logs, ready: logsReady } = useBodyLogs();
  const { session, ready } = useSession(sessionId);
  const { entries } = useSessionEntries(sessionId);
  const { byId } = useExercises();
  const [deleting, setDeleting] = useState(false);
  const [bm, setBm] = useState<{ entryId?: string; mode: 'felt' | 'pain' } | null>(null);
  const painMarks = usePainMarks(sessionId);
  const suggestions = useSuggestions();
  const { kit } = useKit();
  // A greasing the groove day has no targets or ladder progress (spec 15).
  const isGtg = session?.caliFocus === 'gtg';
  const caliSum = useCaliSummary(sessionId, session?.day === 'cali' && !isGtg && session.status === 'finished');

  const planInfo = usePlanSessionInfo(sessionId, !!session?.planId);

  const entryStats = useEntryStats(entries.map((e) => e.id));
  const sessionDate = session?.startedAt.slice(0, 10);
  const stats = useMemo(
    () => sessionStats(entries, byId, sessionDate ? bodyweightOn(sessionDate, logs) : null),
    [entries, byId, logs, sessionDate],
  );

  if (ready && !session) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">This workout is not on this phone.</p>
        <Link to="/history" className="mt-4 inline-block font-semibold underline">Go to history</Link>
      </div>
    );
  }
  if (!session) return null;

  // The body weight question comes once, right after Finish. Answering (or skipping) is remembered in the page state.
  const latest = latestBodyweight(logs, isoDateLocal(new Date()));
  const answered = (weight?: number) => {
    if (weight !== undefined) void repo.saveBodyWeight(weight);
    nav(location.pathname, { replace: true, state: { from: 'finish', weighed: true } });
  };

  const start = Date.parse(session.startedAt);
  const duration = session.endedAt ? formatDuration(Date.parse(session.endedAt) - start) : 'Open';
  const withSets = entries.filter((e) => e.sets.length > 0);
  // Calisthenics (spec 10): total hold time, and volume only when sets carried added weight.
  const isCali = session.day === 'cali';
  const caliT = isCali ? caliTotals(entries, byId) : null;
  const bandLabel = (id: string) => kit.bands.find((b) => b.id === id)?.label ?? 'Band';

  return (
    <div className="pb-32" data-day={dayScope(session.day, session.caliFocus)}>
      <PageHeader title={fromFinish ? 'Workout saved' : planInfo ? planInfo.name : isGtg ? 'GTG practice' : isCali ? workoutLabel(session.day, session.caliFocus, (d) => DAY_LABEL[d]) : `${DAY_LABEL[session.day]} day`} back={fromFinish ? '/' : '/history'} subtitle={`${formatDateLong(session.startedAt.slice(0, 10))} · ${timeOf(session.startedAt)}`} />

      <section className="px-4 pt-4">
        <div className="flex items-center gap-3">
          {isDay(session.day) && <div className="w-16"><DayDisc day={session.day} /></div>}
          {isCali && <SessionDisc session={session} />}
          <div className="grid flex-1 grid-cols-2 gap-2" data-testid="summary-tiles">
            {!isGtg && <Tile label="Time" value={duration} />}
            <Tile label="Exercises" value={String(stats.exercises)} />
            <Tile label="Sets" value={String(stats.workingSets)} />
            {!caliT && <Tile label="Volume" value={formatVolume(stats.volumeKg)} />}
            {caliT && caliT.holdSeconds > 0 && <Tile label="Hold time" value={formatHold(caliT.holdSeconds)} />}
            {caliT && caliT.addedVolumeKg != null && <Tile label="Added-weight volume" value={formatVolume(caliT.addedVolumeKg)} />}
          </div>
        </div>
      </section>

      {isTimed(session.format) && (
        <p className="mx-4 mt-4 rounded-xl bg-surface px-3 py-3 text-[15px] font-semibold" data-testid="summary-format">
          {[formatLine(session.format, formatPlanOf(session)), session.amrapRounds != null ? amrapResultText(session.amrapRounds, session.amrapExtraReps ?? 0) : null].filter(Boolean).join(' · ')}
        </p>
      )}

      {fromFinish && planInfo?.next && (
        <p className="mx-4 mt-4 rounded-xl bg-surface px-3 py-3 text-[15px]" data-testid="summary-next-up"><span className="text-muted">Next up:</span> <span className="font-semibold">{planInfo.next}</span></p>
      )}

      {caliSum && caliSum.progress.length > 0 && (
        <section className="mt-6 px-4" data-testid="ladder-progress">
          <h2 className="mb-2 font-display text-[22px] font-bold">Ladders</h2>
          <ul className="space-y-1.5">
            {caliSum.progress.map((l) => (
              <li key={l.ladderId} className={`rounded-xl px-3 py-2 text-[15px] ${l.newStep ? 'bg-ok/15 font-semibold' : 'bg-surface'}`}>{l.text}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 px-4">
        <h2 className="mb-2 font-display text-[22px] font-bold">What you did</h2>
        <ul className="space-y-2">
          {withSets.map((e) => {
            const ex = byId.get(e.exerciseId);
            if (!ex) return null;
            const stat = entryStats.get(e.id);
            // Calisthenics workouts show the calisthenics records (logic 8); gym workouts keep the gym badge.
            const badges = isCali && ex.cali ? caliBadges(stat?.cali, newStepName(stat?.cali?.newStep, caliSum?.ladders, byId)) : stat && prBadge(stat) ? [prBadge(stat)!] : [];
            const next = caliSum?.next.get(e.id);
            return (
              <li key={e.id} data-day={ex.day} className="rounded-2xl bg-surface p-3">
                <div className="flex items-start gap-3">
                  <ExerciseThumb exercise={ex} width={56} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/progress/exercise/${ex.id}`} className="inline-flex min-h-11 items-center font-semibold leading-snug underline-offset-2 hover:underline">{ex.name}</Link>
                    {e.swappedFromId && <p className="text-[12px] text-muted">Swapped in for {byId.get(e.swappedFromId)?.name ?? 'another exercise'}</p>}
                    {caliSum?.startedStep.has(e.id) && <p className="text-[13px] font-semibold text-day" data-testid="started-step">Started a new step: {exercisePhrase(ex)}</p>}
                    {badges.length > 0 && (
                      <p className="mt-1 flex flex-wrap gap-1.5" data-testid="record-badges">
                        {badges.map((b) => <Link key={b} to={`/progress/exercise/${ex.id}`} className="inline-flex min-h-11 items-center rounded-full bg-ok px-3 text-[12px] font-bold text-on-ok">{b}</Link>)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {e.sets.map((s) => (
                    <span key={s.id} className={`num rounded-lg px-2.5 py-1 text-[18px] font-bold ${s.type === 'warmup' ? 'border border-line text-muted' : 'bg-raised'}`}>
                      {s.side ? `${s.side === 'l' ? 'L' : 'R'} ` : ''}{isCali && ex.cali ? caliSetText(s, ex) : formatSet(s, ex)}
                      {isCali && s.band && <span className="ml-1.5 font-sans text-[12px] font-semibold text-muted">{bandLabel(s.band)}</span>}
                      {isCali && s.formBroke && <span className="ml-1.5 font-sans text-[12px] font-semibold text-muted">form broke</span>}
                    </span>
                  ))}
                  <button onClick={() => setBm({ entryId: e.id, mode: 'felt' })} className="ml-auto h-12 rounded-xl border border-line px-4 text-[14px] font-semibold">Felt</button>
                </div>
                {session.status === 'finished' && e.sets.length > 0 && !isCali && <NextTarget exercise={ex} />}
                {next && (
                  <p className="num mt-2 text-[14px] font-semibold" data-testid="next-line">
                    {isTimed(session.format) && next.ruleId === 'FORMAT' ? `Next: ${formatTargetText(session.format, next)}` : nextLine(next, next.exerciseId !== ex.id ? exercisePhrase(byId.get(next.exerciseId) ?? ex) : null)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-6 px-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-[22px] font-bold">Pain</h2>
          <button onClick={() => setBm({ mode: 'pain' })} className="h-12 rounded-xl border border-line px-4 text-[14px] font-semibold">Mark pain</button>
        </div>
        {painMarks.length === 0 ? (
          <p className="text-[15px] text-muted">No pain marked in this workout.</p>
        ) : (
          <ul className="space-y-1.5">
            {painMarks.map((m) => (
              <li key={m.id} className="rounded-xl bg-surface px-3 py-2 text-[15px]">
                <span className="font-semibold">{m.kind === 'joint' ? jointLabel(m.locationId as JointId, m.side) : `${muscleLabel(m.locationId)}${m.side && m.side !== 'both' ? `, ${m.side === 'l' ? 'left' : 'right'}` : ''}`}</span>
                {' · '}{['Mild', 'Moderate', 'Sharp'][m.severity - 1]}{m.note ? ` · ${m.note}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(() => {
        const today = isoDateLocal(new Date());
        const ids = new Set(entries.map((e) => e.exerciseId));
        const notes = [
          ...suggestions.filter((x) => x.ruleId === 'S2' && !isSnoozed(x, today)),
          ...[...ids].flatMap((id) => exerciseSuggestions(suggestions, id, today)),
        ];
        const records = suggestions.filter((x) => x.ruleId === 'I1' && x.exerciseId && ids.has(x.exerciseId) && !isSnoozed(x, today));
        if (notes.length === 0 && records.length === 0) return null;
        return (
          <section className="mt-6 space-y-2 px-4" data-testid="summary-suggestions">
            <h2 className="font-display text-[22px] font-bold">Worth knowing</h2>
            {records.map((x) => <p key={x.id} className="rounded-2xl bg-ok/15 px-3 py-2.5 text-[15px] font-semibold">{x.message}</p>)}
            {notes.map((x) => <SuggestionCard key={x.id} suggestion={x} compact />)}
          </section>
        );
      })()}

      <div className="mt-6 flex gap-3 px-4">
        <Link to={`/session/${session.id}`} className="grid h-12 flex-1 place-items-center rounded-xl border border-line font-semibold">Edit workout</Link>
        <button onClick={() => setDeleting(true)} className="h-12 rounded-xl border border-danger px-5 font-semibold text-danger">Delete</button>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          <button onClick={() => nav(fromFinish ? '/' : '/history')} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Done</button>
        </div>
      </div>

      <BodyMapSheet
        open={bm !== null}
        onClose={() => setBm(null)}
        sessionId={session.id}
        exercise={bm?.entryId ? byId.get(entries.find((x) => x.id === bm.entryId)?.exerciseId ?? '') : undefined}
        entryId={bm?.entryId}
        initialMode={bm?.mode}
      />
      <BodyWeightSheet
        open={fromFinish && !navState?.weighed && logsReady}
        initial={latest ?? DEFAULT_BODY_WEIGHT_KG}
        fromHistory={latest != null}
        onSave={answered}
        onSkip={() => answered()}
      />

      <ConfirmDialog
        open={deleting}
        danger
        title="Delete this workout?"
        confirmLabel="Delete"
        onCancel={() => setDeleting(false)}
        onConfirm={async () => {
          await repo.deleteSession(session.id);
          nav('/history', { replace: true });
        }}
      >
        {stats.totalSets === 1 ? 'The 1 set' : `All ${stats.totalSets} sets`} in it will be deleted. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

/** The step a "New step" record unlocks: the next step's name, or the step itself when it was the top one. */
function newStepName(rec: { ladderId: string; stepExerciseId: string } | undefined, ladders: readonly Ladder[] | undefined, byId: ReadonlyMap<string, Exercise>): string | null {
  if (!rec || !ladders) return null;
  const ladder = ladders.find((l) => l.id === rec.ladderId);
  const idx = ladder ? ladder.steps.findIndex((s) => s.exerciseId === rec.stepExerciseId) : -1;
  if (!ladder || idx < 0) return null;
  const next = ladder.steps[idx + 1];
  const ex = byId.get(next ? next.exerciseId : rec.stepExerciseId);
  if (!ex) return null;
  return next ? exercisePhrase(ex) : `${exercisePhrase(ex)} (top step done)`;
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="num text-[26px] font-bold leading-tight">{value}</p>
    </div>
  );
}

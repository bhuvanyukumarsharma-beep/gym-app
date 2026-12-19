import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BodyMapSheet } from '@/components/bodymap/BodyMapSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DayDisc } from '@/components/DayDisc';
import { SessionDisc } from '@/components/SessionDisc';
import { StepSwitchSheet } from '@/components/cali/StepSwitchSheet';
import { dayScope, workoutLabel, workoutPath } from '@/domain/cali/focus';
import type { StepDirection } from '@/domain/cali/stepSwitch';
import { caliSetText, exercisePhrase } from '@/domain/cali/format';
import { cardBlocks, pairRestS } from '@/domain/cali/pairs';
import { placeOn, planStatusLine, stepChange } from '@/domain/cali/plan';
import { cardTargetLine } from '@/domain/cali/prescribe';
import { useLadderStatuses, usePlanSessionInfo, useRefreshSessionRx } from '@/data/caliHooks';
import { EntryCard } from '@/components/EntryCard';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { SwapSheet } from '@/components/SwapSheet';
import { Sheet } from '@/components/ui/Sheet';
import { useDragReorder } from '@/components/useDragReorder';
import { IconBack, IconPlus } from '@/components/ui/Icons';
import { useExercises, useNow, useSession, useSessionEntries, useSettings, useWakeLock } from '@/data/hooks';
import { DEFAULT_CALI_SETTINGS, repo, type EntryWithSets } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';
import { isDay } from '@/domain/session';
import { formatDuration, pluralize } from '@/domain/format';
import { reviewAfterWorkout } from '@/state/coach';
import type { Exercise } from '@/types';

/** The open workout: the list of exercises you picked, with their sets so far. */
export function SessionScreen() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const { session, ready } = useSession(sessionId);
  const { entries } = useSessionEntries(sessionId);
  const { byId } = useExercises();
  const settings = useSettings();
  const now = useNow();
  const [swapFor, setSwapFor] = useState<EntryWithSets | undefined>();
  const [info, setInfo] = useState<Exercise | undefined>();
  const [removing, setRemoving] = useState<EntryWithSets | undefined>();
  const [menuFor, setMenuFor] = useState<EntryWithSets | undefined>();
  const [discard, setDiscard] = useState(false);
  const [markPain, setMarkPain] = useState(false);
  const [stepFor, setStepFor] = useState<{ entry: EntryWithSets; direction: StepDirection } | undefined>();
  const ids = entries.map((e) => e.id);
  const dnd = useDragReorder(ids, (next) => void repo.reorderEntries(sessionId ?? '', next));
  useWakeLock(settings.keepAwake && session?.status === 'active');
  const isCaliSession = session?.day === 'cali';
  const ladderData = useLadderStatuses();
  useRefreshSessionRx(isCaliSession ? sessionId : undefined, session?.status === 'active', `${session?.isDeload ? 'd' : ''}${entries.map((e) => `${e.id}:${e.exerciseId}`).join(',')}`);
  const planInfo = usePlanSessionInfo(sessionId, isCaliSession && !!session?.planId);
  const pairRest = settings.cali?.pairRest ?? DEFAULT_CALI_SETTINGS.pairRest;
  const location = useLocation();
  const [note, setNote] = useState<string | null>(((location.state as { note?: string } | null)?.note) ?? null);

  if (ready && !session) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">This workout is not on this phone.</p>
        <Link to="/" className="mt-4 inline-block font-semibold underline">Go home</Link>
      </div>
    );
  }
  if (!session) return null;
  // A level test runs in its own flow (calisthenics spec 13.2).
  if (session.caliFocus === 'test') return <Navigate to={workoutPath(session)} replace />;

  const active = session.status === 'active';
  const isCali = session.day === 'cali';
  const totalSets = entries.reduce((n, e) => n + e.sets.length, 0);
  const elapsed = (session.endedAt ? Date.parse(session.endedAt) : now) - Date.parse(session.startedAt);
  const menuIndex = menuFor ? ids.indexOf(menuFor.id) : -1;

  const finish = async () => {
    if (totalSets === 0) return setDiscard(true);
    const kept = await repo.finishSession(session.id);
    nav(`/session/${session.id}/summary`, { replace: true, state: { from: 'finish' } });
    // "Review after each workout": one request in the background. It never holds up the summary.
    if (kept) void reviewAfterWorkout();
  };
  const blocks = isCali ? cardBlocks(entries) : [];
  /** Cards of one pair join up, labelled A1 and A2, with "Alternate: A1, rest 45 s, A2, rest 45 s" on top (spec 7.3). */
  const pairExtras = (entry: EntryWithSets) => {
    const block = blocks.find((b) => b.group && b.entries.includes(entry));
    if (!block) return {};
    const at = block.entries.indexOf(entry);
    const label = (e: EntryWithSets) => e.slotKey ?? block.group ?? '';
    const turns = block.entries.filter((e) => !e.transitionOf).map((e) => `${label(e)}, rest ${pairRestS(e.prescription?.restS ?? e.slot?.restS ?? 0, pairRest)} s`);
    return {
      pair: {
        label: entry.transitionOf ? null : label(entry),
        at: at === 0 ? ('first' as const) : at === block.entries.length - 1 ? ('last' as const) : ('middle' as const),
        ...(at === 0 ? { line: `Alternate: ${turns.join(', ')}` } : {}),
      },
    };
  };
  /** Step badge, target line and the transition line of a calisthenics card (spec 7.3). */
  const caliCardExtras = (entry: EntryWithSets) => {
    const place = ladderData ? placeOn(entry.exerciseId, ladderData.ladders, entry.ladderId) : null;
    const status = place ? ladderData?.statuses.get(place.ladder.id) : undefined;
    const main = entry.transitionOf ? entries.find((e) => e.id === entry.transitionOf) : undefined;
    const linked = entries.find((e) => e.transitionOf === entry.id);
    const phrase = (id: string) => {
      const ex = byId.get(id);
      return ex ? exercisePhrase(ex) : id;
    };
    const lp = linked?.prescription;
    // Only in an open plan workout: once it is finished, its own sets are part of your history.
    const change = active && entry.slot && !entry.slot.hold && place && ladderData ? stepChange(place.ladder, place.index, ladderData.ctx) : null;
    return {
      ...(change ? { tag: change === 'up' ? 'New step' : 'Easier step for now' } : {}),
      ...pairExtras(entry),
      ...(place ? { step: { ladder: place.ladder, idx: place.index, ready: !!status?.readyToMoveUp && status.workingIdx === place.index } } : {}),
      ...(entry.prescription ? { target: cardTargetLine(entry.prescription, entry.exerciseId, phrase) } : {}),
      ...(linked && lp ? { transition: `Finish with: ${phrase(linked.exerciseId)} × ${lp.targets[0]}${lp.unit === 's' ? ' s' : ''}` } : {}),
      ...(main ? { transition: `Finishes ${phrase(main.exerciseId)}` } : {}),
    };
  };
  const remove = (entry: EntryWithSets) => (entry.sets.length === 0 ? void repo.removeEntry(entry.id) : setRemoving(entry));

  return (
    <div className="pb-44" data-day={dayScope(session.day, session.caliFocus)}>
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="flex min-h-[60px] items-center gap-2 px-3">
          <button onClick={() => nav(active ? '/' : `/session/${session.id}/summary`)} aria-label="Back" className="grid size-11 place-items-center rounded-full"><IconBack /></button>
          {isDay(session.day) && <DayDisc day={session.day} size="sm" />}
          {isCali && <SessionDisc session={session} />}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] font-bold leading-none">{planInfo?.name ?? (isCali ? workoutLabel(session.day, session.caliFocus, (d) => DAY_LABEL[d]) : `${DAY_LABEL[session.day]} day`)}</h1>
            <p className="text-[13px] text-muted">{active ? (planInfo ? planStatusLine(planInfo) : 'In progress') : 'Editing a finished workout'} · {formatDuration(elapsed)} · {pluralize(totalSets, 'set')}</p>
          </div>
        </div>
      </header>

      {note && (
        <div className="mx-4 mt-4 flex items-start gap-3 rounded-2xl bg-raised p-3" role="status" data-testid="moved-up-note">
          <p className="flex-1 text-[15px]">{note}</p>
          <button onClick={() => setNote(null)} className="h-10 shrink-0 rounded-xl border border-line px-3 text-[14px] font-semibold">OK</button>
        </div>
      )}

      <ul className="space-y-3 px-4 pt-4">
        {entries.map((entry, i) => {
          const ex = byId.get(entry.exerciseId);
          if (!ex) return null;
          const dragging = dnd.drag?.id === entry.id;
          return (
            <EntryCard
              key={entry.id}
              sessionId={session.id}
              entry={entry}
              exercise={ex}
              swappedFrom={entry.swappedFromId ? byId.get(entry.swappedFromId) : undefined}
              liRef={dnd.register(entry.id)}
              dragDy={dragging ? dnd.drag?.dy : undefined}
              dropHere={!!dnd.drag && !dragging && dnd.drag.to === i}
              handleProps={dnd.handleProps(entry.id)}
              onSwap={() => setSwapFor(entry)}
              onInfo={() => setInfo(ex)}
              onMenu={() => setMenuFor(entry)}
              onRemove={() => remove(entry)}
              cali={isCali && ex.cali ? {
                setsText: entry.sets.filter((s) => s.type !== 'warmup').map((s) => `${s.side ? `${s.side.toUpperCase()} ` : ''}${caliSetText(s, ex)}`).join(' · ') || 'Warm-up only',
                onEasier: () => setStepFor({ entry, direction: 'easier' }),
                onHarder: () => setStepFor({ entry, direction: 'harder' }),
                ...caliCardExtras(entry),
              } : undefined}
            />
          );
        })}
      </ul>

      <div className="px-4 pt-4">
        <Link to={`/session/${session.id}/add`} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-ink/40 font-semibold">
          <IconPlus size={20} /> Add exercise
        </Link>
        <button onClick={() => setMarkPain(true)} className="mt-3 h-12 w-full rounded-2xl border border-line font-semibold">Mark pain</button>
        <label className="mt-3 flex min-h-12 items-center gap-3 text-[15px]">
          <input type="checkbox" checked={session.isDeload} onChange={(e) => void repo.setSessionDeload(session.id, e.target.checked)} className="size-5 accent-[var(--ink)]" />
          This is a deload week
        </label>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          {active ? (
            <button onClick={finish} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Finish workout</button>
          ) : (
            <Link to={`/session/${session.id}/summary`} className="grid h-14 w-full place-items-center rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Back to summary</Link>
          )}
        </div>
      </div>

      <BodyMapSheet open={markPain} onClose={() => setMarkPain(false)} sessionId={session.id} />
      <SwapSheet cali={isCali} open={!!swapFor} onClose={() => setSwapFor(undefined)} entry={swapFor} sessionEntries={entries} onSwapped={() => setSwapFor(undefined)} />
      {isCali && <StepSwitchSheet request={stepFor} sessionEntries={entries} onClose={() => setStepFor(undefined)} onSwitched={() => setStepFor(undefined)} />}
      <ExerciseInfoSheet exercise={info} open={!!info} onClose={() => setInfo(undefined)} />

      <Sheet open={!!menuFor} onClose={() => setMenuFor(undefined)} title="Move exercise" subtitle={menuFor ? byId.get(menuFor.exerciseId)?.name : undefined}>
        <div className="space-y-2">
          <button
            disabled={menuIndex <= 0}
            onClick={async () => { if (menuFor) await repo.moveEntry(menuFor.id, -1); setMenuFor(undefined); }}
            className="h-14 w-full rounded-xl border border-line text-[16px] font-semibold disabled:opacity-40"
          >
            Move up
          </button>
          <button
            disabled={menuIndex < 0 || menuIndex >= ids.length - 1}
            onClick={async () => { if (menuFor) await repo.moveEntry(menuFor.id, 1); setMenuFor(undefined); }}
            className="h-14 w-full rounded-xl border border-line text-[16px] font-semibold disabled:opacity-40"
          >
            Move down
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={!!removing}
        danger
        title="Remove this exercise?"
        confirmLabel="Remove"
        onCancel={() => setRemoving(undefined)}
        onConfirm={async () => {
          if (removing) await repo.removeEntry(removing.id);
          setRemoving(undefined);
        }}
      >
        {removing && `Its ${pluralize(removing.sets.length, 'logged set')} will be deleted too.`}
      </ConfirmDialog>

      <ConfirmDialog
        open={discard}
        danger
        title="No sets logged"
        confirmLabel="Discard workout"
        cancelLabel="Keep going"
        onCancel={() => setDiscard(false)}
        onConfirm={async () => {
          await repo.deleteSession(session.id);
          nav('/', { replace: true });
        }}
      >
        Finishing now will throw this workout away. Log at least one set to keep it.
      </ConfirmDialog>
    </div>
  );
}

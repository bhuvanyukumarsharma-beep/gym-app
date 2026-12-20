import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { PickerRow } from '@/components/PickerRow';
import { IconBack, IconChevron, IconPlus, IconSearch } from '@/components/ui/Icons';
import { FormatSheet } from '@/components/cali/FormatSheet';
import { LadderScopeList } from '@/components/cali/LadderScopeList';
import { useActiveSession, useExercises, useSession, useSessionEntries, useSettings } from '@/data/hooks';
import { useCaliLastSets, useCaliUsual, useKit, useLadderStatuses, useSkillVisibility } from '@/data/caliHooks';
import { kitLabel } from '@/data/caliSeed';
import { repo } from '@/data/repo';
import { muscleLabel } from '@/data/seed';
import { CALI_FOCUS_LABEL, CALI_FOCUS_SCOPE } from '@/domain/cali/focus';
import { caliLastLine } from '@/domain/cali/format';
import { formatLine, type FormatChoice } from '@/domain/cali/formats';
import { needsText } from '@/domain/cali/kit';
import { isTimed } from '@/domain/cali/schedule';
import { FOCUS_FAMILIES, caliPickerGroups, isHomeFocus, type CaliPickerRow, type HomeFocus } from '@/domain/cali/picker';
import { placeOf } from '@/domain/cali/ladderEdits';
import { ladderPickRows, stepStatusText } from '@/domain/cali/ladderView';
import { pluralize } from '@/domain/format';
import { toggleUsual } from '@/domain/session';
import { isoDateLocal } from '@/domain/time';
import { peekPickerDraft, peekPickerFormat, pickerDraftKey, usePickerDraft } from '@/state/pickerDraft';
import type { Exercise } from '@/types';

/** A group with more rows than this starts collapsed (the gym rule, spec 6.1). */
const COLLAPSE_OVER = 8;
/** The picker in calisthenics mode (spec 6): a free workout for a focus (`/cali/start/:focus`) or adding to an open one. */
export function CaliPickerScreen({ mode }: { mode: 'start' | 'add' }) {
  const params = useParams();
  const nav = useNavigate();
  const sessionId = mode === 'add' ? params.sessionId : undefined;
  const { session } = useSession(sessionId);
  const { entries } = useSessionEntries(sessionId);
  const { session: active } = useActiveSession();
  const { all, byId, ready } = useExercises();
  const { kit } = useKit();
  const settings = useSettings();
  const lastSets = useCaliLastSets();
  const today = isoDateLocal(new Date());

  const focus: HomeFocus = mode === 'start' ? (isHomeFocus(params.focus) ? params.focus : 'full') : isHomeFocus(session?.caliFocus) ? session.caliFocus : 'full';
  const [scope, setScope] = useState<'focus' | 'all' | 'ladders'>(focus === 'full' ? 'all' : 'focus');
  const ladderData = useLadderStatuses();
  const skills = useSkillVisibility(ladderData?.open);
  const [onlyKit, setOnlyKit] = useState(true);
  const [query, setQuery] = useState('');
  const draftKey = pickerDraftKey(mode, mode === 'start' ? `cali-${focus}` : sessionId);
  const [picked, setPicked] = useState<string[]>(() => peekPickerDraft(draftKey));
  useEffect(() => {
    usePickerDraft.getState().clear();
  }, []);
  const [info, setInfo] = useState<Exercise | undefined>();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<FormatChoice>(() => peekPickerFormat(draftKey) ?? { format: 'straight', plan: {} });
  const [choosing, setChoosing] = useState(false);
  const usualIds = useCaliUsual(focus);

  // Already running a workout? Starting another from the address bar goes back to it. Not while this screen starts one itself:
  // it opens that workout when its targets are ready, and a second jump could pull you back out of the timer.
  useEffect(() => {
    if (mode === 'start' && active && !busy) nav(`/session/${active.id}`, { replace: true });
  }, [mode, active, busy, nav]);

  const inWorkout = useMemo(() => new Set(entries.map((e) => e.exerciseId)), [entries]);
  const q = query.trim();
  const groups = useMemo(
    () =>
      caliPickerGroups({
        exercises: all,
        focus,
        scope: scope === 'ladders' ? 'focus' : scope,
        kit,
        onlyKit,
        showAdvanced: settings.cali?.showAdvanced ?? false,
        advancedSkillIds: skills.hidden,
        shownIds: skills.shown,
        query: q,
        searchText: (e) => [...e.primary, ...e.secondary].map(muscleLabel).join(' '),
        stepRank: (e) => {
          const p = ladderData ? placeOf(e.id, ladderData.ladders) : null;
          return p && p.ladder.family === e.cali?.family ? p.index : null;
        },
      }),
    [all, focus, scope, kit, onlyKit, settings.cali?.showAdvanced, skills, q, ladderData],
  );
  // The Ladders scope (spec 6.3): one row per ladder, ticking adds its working step (or the next one when you are ready).
  const ladderRows = useMemo(
    () =>
      ladderData && scope === 'ladders' && q === ''
        ? ladderPickRows({ ladders: ladderData.ladders, statuses: ladderData.statuses, ctx: ladderData.ctx, families: FOCUS_FAMILIES[focus], showAdvanced: settings.cali?.showAdvanced ?? false, open: ladderData.open, onlyKit })
        : [],
    [ladderData, scope, q, focus, settings.cali?.showAdvanced, onlyKit],
  );
  const stepTextOf = (e: Exercise) => {
    const p = ladderData ? placeOf(e.id, ladderData.ladders) : null;
    return p ? `${p.ladder.name.replace(/ ladder$/i, '')} · ${stepStatusText(ladderData!.statuses.get(p.ladder.id), p.ladder, p.index)}` : undefined;
  };
  const usual = useMemo(() => usualIds.map((id) => byId.get(id)).filter((e): e is Exercise => !!e && !e.hidden && !inWorkout.has(e.id)), [usualIds, byId, inWorkout]);
  const showUsual = scope === 'focus' && q === '' && usual.length > 0;
  const ladderView = scope === 'ladders' && q === '';
  const usualSet = new Set(showUsual ? usual.map((u) => u.id) : []);
  const allUsualPicked = usual.length > 0 && usual.every((u) => picked.includes(u.id));
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  const isOpen = (id: string, size: number) => q !== '' || (toggled[id] ?? size <= COLLAPSE_OVER);
  const kitIsDefault = kit.items.every((i) => i === 'floor' || i === 'wall');

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const addNew = () => {
    usePickerDraft.getState().save(draftKey, picked, choice);
    nav(`/exercise/new?mode=cali&focus=${focus}&name=${encodeURIComponent(q)}`);
  };
  const go = async () => {
    if (busy || picked.length === 0) return;
    setBusy(true);
    try {
      if (mode === 'start') {
        const id = await repo.cali.startCaliSession(focus, picked, new Date(), isTimed(choice.format) ? { format: choice.format, formatPlan: choice.plan } : {});
        nav(`/session/${id}`, { replace: true });
      } else if (sessionId) {
        await repo.addExercises(sessionId, picked);
        nav(`/session/${sessionId}`, { replace: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const row = (r: Pick<CaliPickerRow, 'exercise' | 'available' | 'missing' | 'gymOnly'>) => {
    const e = r.exercise;
    const last = lastSets.get(e.id);
    const tags = [r.gymOnly && 'Gym', e.cali?.skill && 'Skill'].filter((t): t is string => !!t);
    const lastText = !r.available && !r.gymOnly && r.missing.length > 0 ? needsText(r.missing, kitLabel) : caliLastLine(last?.sets ?? null, e, last?.date ?? null, today);
    return (
      <PickerRow
        key={e.id}
        exercise={e}
        scope={CALI_FOCUS_SCOPE[focus]}
        selected={picked.includes(e.id)}
        inWorkout={inWorkout.has(e.id)}
        hasNote={false}
        lastText={lastText}
        showDay={false}
        tags={tags}
        stepText={r.gymOnly ? undefined : stepTextOf(e)}
        dimmed={!r.available}
        onToggle={() => toggle(e.id)}
        onInfo={() => setInfo(e)}
      />
    );
  };

  const back = mode === 'start' ? '/' : `/session/${sessionId}`;
  const label = CALI_FOCUS_LABEL[focus];

  return (
    <div className={mode === 'start' ? 'pb-44' : 'pb-28'}>
      <div className="safe-top sticky top-0 z-20 border-b border-line bg-bg" data-day={CALI_FOCUS_SCOPE[focus]}>
        <div className="flex items-center gap-2 px-3 pb-2 pt-2">
          <button onClick={() => nav(back)} aria-label="Back" className="grid size-11 shrink-0 place-items-center rounded-full"><IconBack /></button>
          <DayDisc day={CALI_FOCUS_SCOPE[focus]} size="sm" label={label === 'Skills' ? 'Skill' : label} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] font-bold leading-none">{mode === 'start' ? `${label} · Calisthenics` : 'Add exercises'}</h1>
            <p className="text-[13px] text-muted">Tick what you are doing today</p>
          </div>
        </div>
        <div className="px-4 pb-2">
          <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3">
            <IconSearch size={18} className="text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search exercise or muscle" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" aria-label="Search exercises" />
          </label>
        </div>
        <div className="scroll-x flex gap-2 px-4 pb-2.5">
          {focus !== 'full' && <Chip on={scope === 'focus'} onClick={() => setScope('focus')}>This focus</Chip>}
          <Chip on={scope === 'ladders'} onClick={() => setScope('ladders')}>Ladders</Chip>
          <Chip on={scope === 'all'} onClick={() => setScope('all')}>Everything</Chip>
          <span className="mx-1 w-px shrink-0 bg-line" />
          <Chip on={onlyKit} onClick={() => setOnlyKit((v) => !v)}>Only what I have</Chip>
        </div>
      </div>

      {kitIsDefault && (
        <p className="mx-4 mt-3 rounded-2xl bg-surface p-3 text-[14px] text-muted">
          Showing exercises for the floor and a wall. <Link to="/settings/kit" className="font-semibold text-ink underline underline-offset-2">Tick your equipment</Link> to see more.
        </p>
      )}

      {!ready ? (
        <p className="p-6 text-center text-muted">Loading exercises…</p>
      ) : ladderView ? (
        <LadderScopeList rows={ladderRows} loading={!ladderData} picked={picked} inWorkout={inWorkout} lockedReason={(r) => ladderData?.statuses.get(r.ladder.id)?.lockedReasons[r.stepIdx] ?? null} onToggle={toggle} />
      ) : total === 0 && !showUsual ? (
        <div className="p-8 text-center text-[15px] text-muted">
          <p>{q ? 'Nothing matches. Try a different word.' : 'Nothing here with your equipment. Turn off Only what I have, or switch to Everything.'}</p>
          {q !== '' && (
            <button onClick={addNew} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-line px-4 font-semibold text-ink">
              <IconPlus size={18} /> Add “{q}” as a new exercise
            </button>
          )}
        </div>
      ) : (
        <div>
          {showUsual && (
            <section>
              <div className="flex items-center justify-between bg-raised pl-4">
                <h2 className="py-1.5 font-display text-[18px] font-bold">Your usual</h2>
                <button onClick={() => setPicked((p) => toggleUsual(p, usual.map((u) => u.id)))} className="min-h-12 px-4 text-[14px] font-semibold underline underline-offset-2">
                  {allUsualPicked ? 'Clear usual' : 'Select usual'}
                </button>
              </div>
              <ul>{usual.map((e) => row({ exercise: e, available: true, missing: [], gymOnly: !e.cali }))}</ul>
            </section>
          )}
          {groups.map(({ id, label: groupLabel, rows }) => {
            const list = rows.filter((r) => !usualSet.has(r.exercise.id));
            if (list.length === 0) return null;
            const open = isOpen(id, list.length);
            return (
              <section key={id}>
                <h2 className="bg-raised font-display text-[18px] font-bold">
                  <button onClick={() => setToggled((t) => ({ ...t, [id]: !open }))} aria-expanded={open} className="flex min-h-12 w-full items-center gap-2 px-4 text-left">
                    <span className="flex-1">{groupLabel} <span className="font-sans text-[14px] font-normal text-muted">({list.length})</span></span>
                    <IconChevron size={18} className={`text-muted transition-transform ${open ? 'rotate-90' : ''}`} />
                  </button>
                </h2>
                {open && <ul>{list.map(row)}</ul>}
              </section>
            );
          })}
          <div className="p-4 text-center">
            <button onClick={addNew} className="inline-flex min-h-12 items-center gap-2 rounded-xl px-4 font-semibold text-muted underline underline-offset-2">
              <IconPlus size={18} /> Can’t find it? Add your own exercise
            </button>
          </div>
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] space-y-2 p-3">
          {mode === 'start' && (
            <button onClick={() => setChoosing(true)} data-testid="format-choice" className="flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-line px-4 text-[15px]">
              <span className="text-muted">Format</span>
              <span className="flex min-w-0 items-center gap-1 font-semibold"><span className="truncate">{formatLine(choice.format, choice.plan) ?? 'Straight sets'}</span><IconChevron size={18} className="shrink-0 text-muted" /></span>
            </button>
          )}
          <button onClick={go} disabled={picked.length === 0 || busy} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">
            {picked.length === 0 ? 'Tick exercises to start' : mode === 'start' ? `Start workout · ${pluralize(picked.length, 'exercise')}` : `Add ${picked.length} to workout`}
          </button>
        </div>
      </div>

      <FormatSheet open={choosing} choice={choice} onChange={setChoice} onClose={() => setChoosing(false)} />
      <ExerciseInfoSheet exercise={info} open={!!info} onClose={() => setInfo(undefined)} />
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`h-11 shrink-0 rounded-full px-3.5 text-[14px] font-semibold ${on ? 'bg-btn text-on-btn' : 'border border-line bg-surface'}`}>
      {children}
    </button>
  );
}

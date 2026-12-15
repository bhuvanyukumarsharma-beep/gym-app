import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { PickerRow } from '@/components/PickerRow';
import { IconBack, IconChevron, IconPlus, IconSearch } from '@/components/ui/Icons';
import { useActiveSession, useExercises, useMachineNoteIds, usePickerStats, useSession, useSessionEntries, useUsual } from '@/data/hooks';
import { repo } from '@/data/repo';
import { MUSCLE_BY_ID, SEED, muscleLabel } from '@/data/seed';
import { DAYS, DAY_LABEL, EQUIPMENT_LABEL, GROUP_LABEL } from '@/domain/constants';
import { lastLine, pluralize } from '@/domain/format';
import { initialOpenGroups, sortForPicker, toggleUsual } from '@/domain/session';
import { isoDateLocal } from '@/domain/time';
import { peekPickerDraft, pickerDraftKey, usePickerDraft } from '@/state/pickerDraft';
import type { Day, Equipment, Exercise, SessionDay } from '@/types';

type Scope = 'day' | 'core' | 'all';
const isDay = (d: string | undefined): d is Day => DAYS.includes(d as Day);
const LIBRARY_INDEX = new Map(SEED.exercises.map((e, i) => [e.id, i]));

const GROUP_ORDER: Record<string, string[]> = {
  push: ['chest', 'shoulders', 'arms', 'back', 'legs', 'core'],
  pull: ['back', 'arms', 'shoulders', 'chest', 'legs', 'core'],
  legs: ['legs', 'core', 'back', 'shoulders', 'chest', 'arms'],
  other: ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'],
};

/** Pick the exercises for a new workout (mode "start") or add more to the open one (mode "add"). */
export function PickerScreen({ mode }: { mode: 'start' | 'add' }) {
  const params = useParams();
  const nav = useNavigate();
  const sessionId = mode === 'add' ? params.sessionId : undefined;
  const { session } = useSession(sessionId);
  const { entries } = useSessionEntries(sessionId);
  const { session: active } = useActiveSession();
  // The gym picker lists gym and shared exercises only; calisthenics-only ones arrive with the calisthenics picker (C1).
  const { gymAll: all, gymVisible: visible, byId, ready } = useExercises();
  const stats = usePickerStats();
  const noteIds = useMachineNoteIds();
  const today = isoDateLocal(new Date());

  const day: SessionDay = mode === 'start' ? (isDay(params.day) ? params.day : 'other') : session?.day ?? 'other';
  const usualScope: Scope = isDay(day) ? 'day' : 'all';
  const [scope, setScope] = useState<Scope>(usualScope);
  const [query, setQuery] = useState('');
  const [equip, setEquip] = useState<Equipment | 'all'>('all');
  // Ticks come back when you return from the Add exercise form (state/pickerDraft.ts), and are cleared once read.
  const draftKey = pickerDraftKey(mode, mode === 'start' ? params.day : sessionId);
  const [picked, setPicked] = useState<string[]>(() => peekPickerDraft(draftKey));
  useEffect(() => {
    usePickerDraft.getState().clear();
  }, []);
  const [info, setInfo] = useState<Exercise | undefined>();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const usualIds = useUsual(day);

  // In add mode the day is only known once the workout has loaded.
  useEffect(() => {
    if (mode === 'add' && session) setScope(isDay(session.day) ? 'day' : 'all');
  }, [mode, session?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Already running a workout? Starting another from the address bar goes back to it.
  useEffect(() => {
    if (mode === 'start' && active) nav(`/session/${active.id}`, { replace: true });
  }, [mode, active, nav]);

  const inWorkout = useMemo(() => new Set(entries.map((e) => e.exerciseId)), [entries]);
  const q = query.trim().toLowerCase();
  const filtering = q !== '' || equip !== 'all';

  // Searching also finds hidden exercises (tagged "Hidden"); the lists do not.
  // A search looks at every day (spec 1.2), whatever chip is selected.
  const pool = q ? all : visible;
  const effScope: Scope = q ? 'all' : scope;
  const inScope = useMemo(() => pool.filter((e) => (effScope === 'all' ? true : effScope === 'core' ? e.day === 'core' : e.day === day)), [pool, effScope, day]);
  const equipmentChips = useMemo(() => [...new Set(inScope.map((e) => e.equipment))].sort(), [inScope]);
  const filtered = useMemo(
    () =>
      inScope.filter(
        (e) =>
          (equip === 'all' || e.equipment === equip) &&
          (q === '' || e.name.toLowerCase().includes(q) || e.primary.some((m) => muscleLabel(m).toLowerCase().includes(q)) || EQUIPMENT_LABEL[e.equipment].toLowerCase().includes(q)),
      ),
    [inScope, equip, q],
  );

  // "Your usual" can include exercises from other days (face pulls on Push), so it reads the whole library.
  const usual = useMemo(
    () => usualIds.map((id) => byId.get(id)).filter((e): e is Exercise => !!e && !e.hidden && !inWorkout.has(e.id)),
    [usualIds, byId, inWorkout],
  );
  const showUsual = scope === usualScope && !filtering && usual.length > 0;
  const usualSet = useMemo(() => new Set(showUsual ? usual.map((u) => u.id) : []), [showUsual, usual]);
  const allUsualPicked = usual.length > 0 && usual.every((u) => picked.includes(u.id));

  const groups = useMemo(() => {
    const order = GROUP_ORDER[day] ?? GROUP_ORDER.other;
    const map = new Map<string, Exercise[]>();
    for (const e of filtered) {
      if (usualSet.has(e.id)) continue;
      const g = MUSCLE_BY_ID.get(e.primary[0])?.group ?? 'other';
      map.set(g, [...(map.get(g) ?? []), e]);
    }
    return [...map.entries()]
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([id, list]) => ({ id, list: sortForPicker(list, stats, LIBRARY_INDEX) }));
  }, [filtered, usualSet, day, stats]);

  const defaultOpen = useMemo(() => initialOpenGroups(groups.map((g) => ({ id: g.id, ids: g.list.map((e) => e.id) })), stats), [groups, stats]);
  const isOpen = (id: string) => filtering || (toggled[id] ?? defaultOpen.has(id));

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const addNew = () => {
    usePickerDraft.getState().save(draftKey, picked);
    nav(`/exercise/new?day=${isDay(day) ? day : ''}&name=${encodeURIComponent(query.trim())}`);
  };

  const go = async () => {
    if (busy || picked.length === 0) return;
    setBusy(true);
    try {
      if (mode === 'start') {
        const id = await repo.startSession(day, picked);
        nav(`/session/${id}`, { replace: true });
      } else if (sessionId) {
        await repo.addExercises(sessionId, picked);
        nav(`/session/${sessionId}`, { replace: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const back = mode === 'start' ? '/' : `/session/${sessionId}`;
  const title = mode === 'start' ? `${DAY_LABEL[day]} day` : 'Add exercises';

  const row = (e: Exercise) => {
    const s = stats.get(e.id);
    return (
      <PickerRow
        key={e.id}
        exercise={e}
        selected={picked.includes(e.id)}
        inWorkout={inWorkout.has(e.id)}
        hasNote={noteIds.has(e.id)}
        lastText={lastLine(s?.lastTop ?? null, e, s?.lastDate ?? null, today)}
        showDay={effScope === 'all'}
        onToggle={() => toggle(e.id)}
        onInfo={() => setInfo(e)}
      />
    );
  };

  return (
    <div className="pb-28">
      <div className="safe-top sticky top-0 z-20 border-b border-line bg-bg" data-day={isDay(day) ? day : 'other'}>
        <div className="flex items-center gap-2 px-3 pb-2 pt-2">
          <button onClick={() => nav(back)} aria-label="Back" className="grid size-11 shrink-0 place-items-center rounded-full"><IconBack /></button>
          {isDay(day) && <DayDisc day={day} size="sm" />}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] font-bold leading-none">{title}</h1>
            <p className="text-[13px] text-muted">Tick what you are doing today</p>
          </div>
        </div>
        <div className="px-4 pb-2">
          <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3">
            <IconSearch size={18} className="text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search exercise, muscle or machine" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" aria-label="Search exercises" />
          </label>
        </div>
        <div className="scroll-x flex gap-2 px-4 pb-2.5">
          {isDay(day) && <Chip on={scope === 'day'} onClick={() => setScope('day')}>{DAY_LABEL[day]}</Chip>}
          <Chip on={scope === 'core'} onClick={() => setScope('core')}>Core</Chip>
          <Chip on={scope === 'all'} onClick={() => setScope('all')}>Everything</Chip>
          <span className="mx-1 w-px shrink-0 bg-line" />
          <Chip on={equip === 'all'} onClick={() => setEquip('all')}>Any equipment</Chip>
          {equipmentChips.map((e) => (
            <Chip key={e} on={equip === e} onClick={() => setEquip(e)}>{EQUIPMENT_LABEL[e]}</Chip>
          ))}
        </div>
      </div>

      {!ready ? (
        <p className="p-6 text-center text-muted">Loading exercises…</p>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center text-[15px] text-muted">
          <p>Nothing matches. Try a different word, or switch to Everything.</p>
          {q !== '' && (
            <button onClick={addNew} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-line px-4 font-semibold text-ink">
              <IconPlus size={18} /> Add “{query.trim()}” as a new exercise
            </button>
          )}
        </div>
      ) : (
        <div>
          {showUsual && (
            <section>
              <div className="flex items-center justify-between bg-raised pl-4">
                <h2 className="py-1.5 font-display text-[18px] font-bold">Your usual</h2>
                <button
                  onClick={() => setPicked((p) => toggleUsual(p, usual.map((u) => u.id)))}
                  className="min-h-12 px-4 text-[14px] font-semibold underline underline-offset-2"
                >
                  {allUsualPicked ? 'Clear usual' : 'Select usual'}
                </button>
              </div>
              <ul>{usual.map(row)}</ul>
            </section>
          )}
          {groups.map(({ id, list }) => (
            <section key={id}>
              <h2 className="bg-raised font-display text-[18px] font-bold">
                <button onClick={() => setToggled((t) => ({ ...t, [id]: !isOpen(id) }))} aria-expanded={isOpen(id)} className="flex min-h-12 w-full items-center gap-2 px-4 text-left">
                  <span className="flex-1">{GROUP_LABEL[id] ?? id} <span className="font-sans text-[14px] font-normal text-muted">({list.length})</span></span>
                  <IconChevron size={18} className={`text-muted transition-transform ${isOpen(id) ? 'rotate-90' : ''}`} />
                </button>
              </h2>
              {isOpen(id) && <ul>{list.map(row)}</ul>}
            </section>
          ))}
          <div className="p-4 text-center">
            <button onClick={addNew} className="inline-flex min-h-12 items-center gap-2 rounded-xl px-4 font-semibold text-muted underline underline-offset-2">
              <IconPlus size={18} /> Can’t find it? Add your own exercise
            </button>
          </div>
        </div>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          <button
            onClick={go}
            disabled={picked.length === 0 || busy}
            className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40"
          >
            {picked.length === 0
              ? 'Tick exercises to start'
              : mode === 'start'
                ? `Start workout · ${pluralize(picked.length, 'exercise')}`
                : `Add ${picked.length} to workout`}
          </button>
        </div>
      </div>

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

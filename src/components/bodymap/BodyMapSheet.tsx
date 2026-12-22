import { useEffect, useMemo, useState } from 'react';
import { BodyMap } from './BodyMap';
import { MuscleList } from './MuscleList';
import { PainSheet, type PainTarget } from './PainSheet';
import type { BodyView } from './shapes';
import { Sheet } from '@/components/ui/Sheet';
import { useFelt, usePainMarks } from '@/data/hooks';
import { repo } from '@/data/repo';
import { cycleFelt, defaultFelt } from '@/domain/felt';
import type { Exercise, FeltLevel, FeltMap, MuscleId } from '@/types';

interface Props {
  open: boolean;
  /** Called after Looks right, Save, Skip, Done or the X. Nothing else tells you the sheet is gone. */
  onClose: () => void;
  sessionId: string;
  /** The exercise this is about. Without it only pain mode is offered (the session-level Mark pain button). */
  exercise?: Exercise;
  entryId?: string;
  initialMode?: 'felt' | 'pain';
  /** The set in progress, offered on the pain sheet. */
  setOrder?: number;
  /** Joint dots win a tap over the muscles around them (calisthenics since C7, gym since C10). On unless turned off. */
  jointsOnTop?: boolean;
}

const seg = (on: boolean) => `h-12 flex-1 rounded-xl text-[15px] font-semibold ${on ? 'bg-btn text-on-btn' : 'text-muted'}`;

/**
 * The body map in a sheet: Felt and Pain modes, Front / Back, List, and Looks right / Save / Skip (spec 3.2, 2.5).
 * Felt starts from what the exercise should work. Skip saves nothing and costs nothing.
 */
export function BodyMapSheet({ open, onClose, sessionId, exercise, entryId, initialMode = 'felt', setOrder, jointsOnTop = true }: Props) {
  const canFelt = !!exercise && !!entryId;
  const saved = useFelt(open && canFelt ? entryId : undefined);
  const marks = usePainMarks(open ? sessionId : undefined);
  const expected = useMemo(() => ({ primary: exercise?.primary ?? [], secondary: exercise?.secondary ?? [] }), [exercise]);

  const [mode, setMode] = useState<'felt' | 'pain'>('felt');
  const [view, setView] = useState<BodyView>('front');
  const [list, setList] = useState(false);
  const [felt, setFelt] = useState<FeltMap>({});
  const [touched, setTouched] = useState(false);
  const [pain, setPain] = useState<PainTarget | null>(null);
  const [loadedFor, setLoadedFor] = useState('');

  // Start from the saved marks, or from what the exercise should work. Once per opening.
  const key = open ? `${entryId ?? sessionId}:${initialMode}` : '';
  useEffect(() => {
    if (!open) return setLoadedFor('');
    if (loadedFor === key || (canFelt && !saved.ready)) return;
    setMode(canFelt ? initialMode : 'pain');
    setView('front');
    setList(false);
    setTouched(false);
    setFelt(saved.felt ? saved.felt.map : defaultFelt(expected));
    setLoadedFor(key);
  }, [open, key, loadedFor, canFelt, saved.ready, saved.felt, expected, initialMode]);

  if (!open) return null;

  const hasSaved = saved.felt !== null;
  const edit = (id: MuscleId, level: FeltLevel | undefined) => {
    setTouched(true);
    setFelt((m) => {
      const next = { ...m };
      if (level === undefined) delete next[id];
      else next[id] = level;
      return next;
    });
  };
  const save = async () => {
    if (entryId) await repo.saveFelt(entryId, felt, touched ? 'edited' : hasSaved ? saved.felt!.source : 'default');
    onClose();
  };
  const entryMarks = marks.filter((m) => !entryId || m.entryId === entryId || m.entryId === null);
  const sideOf = (side: 'l' | 'r') => side;

  const title = !canFelt ? 'Mark pain' : mode === 'felt' ? `Where did you feel it?` : 'Where does it hurt?';
  const subtitle = canFelt ? `${exercise!.name} · ${mode === 'felt' ? 'Tap a muscle: light, strong, off' : 'Tap a muscle or joint'}` : 'Tap a muscle or joint';

  return (
    <>
      <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle} day={exercise?.day}>
        <div className="space-y-3">
          {canFelt && (
            <div role="tablist" aria-label="Mode" className="flex gap-1 rounded-2xl bg-raised p-1">
              <button role="tab" aria-selected={mode === 'felt'} onClick={() => setMode('felt')} className={seg(mode === 'felt')}>Felt</button>
              <button role="tab" aria-selected={mode === 'pain'} onClick={() => setMode('pain')} className={seg(mode === 'pain')}>Pain</button>
            </div>
          )}
          <div className="flex gap-2">
            <div role="tablist" aria-label="View" className="flex flex-1 gap-1 rounded-2xl bg-raised p-1">
              <button role="tab" aria-selected={!list && view === 'front'} onClick={() => { setList(false); setView('front'); }} className={seg(!list && view === 'front')}>Front</button>
              <button role="tab" aria-selected={!list && view === 'back'} onClick={() => { setList(false); setView('back'); }} className={seg(!list && view === 'back')}>Back</button>
              <button role="tab" aria-selected={list} onClick={() => setList(true)} className={seg(list)}>List</button>
            </div>
          </div>

          {list ? (
            <MuscleList mode={mode} felt={felt} onFelt={edit} onPain={(kind, id) => setPain({ mode: 'new', kind, locationId: id, side: null })} />
          ) : (
            <BodyMap
              view={view}
              mode={mode}
              expected={expected}
              felt={felt}
              pain={entryMarks}
              jointsOnTop={jointsOnTop}
              onMuscleTap={(id, side) => (mode === 'felt' ? (setTouched(true), setFelt((m) => cycleFelt(m, id))) : setPain({ mode: 'new', kind: 'muscle', locationId: id, side: sideOf(side) }))}
              onMuscleLongPress={mode === 'felt' ? (id, side) => setPain({ mode: 'new', kind: 'muscle', locationId: id, side: sideOf(side) }) : undefined}
              onJointTap={(id, side) => setPain({ mode: 'new', kind: 'joint', locationId: id, side })}
              onPainTap={(mark) => setPain({ mode: 'edit', mark })}
            />
          )}

          {mode === 'pain' && entryMarks.length === 0 && <p className="text-center text-[13px] text-muted">No pain marked. Tap where it hurts, or close this if nothing does.</p>}

          {mode === 'felt' && canFelt ? (
            <div className="flex gap-2 pt-1">
              <button onClick={onClose} className="h-14 rounded-2xl border border-line px-5 text-[16px] font-semibold">Skip</button>
              <button onClick={() => void save()} className="h-14 flex-1 rounded-2xl bg-btn text-[17px] font-bold text-on-btn">
                {!touched && !hasSaved ? 'Looks right' : 'Save'}
              </button>
            </div>
          ) : (
            <button onClick={onClose} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Done</button>
          )}
        </div>
      </Sheet>
      <PainSheet target={pain} onClose={() => setPain(null)} sessionId={sessionId} entryId={entryId ?? null} setOrder={setOrder} />
    </>
  );
}

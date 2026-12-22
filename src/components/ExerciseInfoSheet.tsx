import { Sheet } from './ui/Sheet';
import { EquipmentGraphic } from './equipment/EquipmentGraphic';
import { MovementPictogram } from './movement/pictograms';
import { FormNotes } from './FormNotes';
import { RepRangeEditor } from './RepRangeEditor';
import { HowToLink } from './HowToLink';
import { CaliInfo } from './cali/CaliInfo';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BodyMap } from './bodymap/BodyMap';
import type { BodyView } from './bodymap/shapes';
import { getApparatus } from '@/data/apparatus';
import { useExercises, useMachineNote, useRecentPerformances, useSettings } from '@/data/hooks';
import { resolveMovement } from './movement/resolve';
import { usesCaliDrawings } from '@/domain/cali/mode';
import { repo } from '@/data/repo';
import { muscleLabel } from '@/data/seed';
import { EQUIPMENT_LABEL } from '@/domain/constants';
import { formatDateWeekday, formatSetsCompact } from '@/domain/format';
import type { Exercise } from '@/types';

interface Props {
  exercise: Exercise | undefined;
  open: boolean;
  onClose: () => void;
}

/** Everything you need to find the equipment and do the lift: pictures, what to look for, set-up, muscles, form notes. */
export function ExerciseInfoSheet({ exercise: given, open, onClose: close }: Props) {
  const nav = useNavigate();
  const { byId } = useExercises();
  // The calisthenics ladder chips (C2) open the easier or harder step in this same sheet, until it closes.
  const [jump, setJump] = useState<{ from: string; to: string } | null>(null);
  const shownId = jump && jump.from === given?.id ? jump.to : given?.id;
  const recent = useRecentPerformances(shownId, 3);
  const machineNote = useMachineNote(shownId);
  const [mapView, setMapView] = useState<BodyView>('front');
  const settings = useSettings();
  if (!given) return null;
  const onClose = () => { setJump(null); close(); };
  const exercise = (shownId ? byId.get(shownId) : undefined) ?? given; // the live row, so Hide shows its new state straight away
  const [main, ...rest] = exercise.apparatus;
  const mainApp = getApparatus(main);
  // Calisthenics on (C8): the skill poses and the exercises' own drawings, and the coaching straight after the pictures.
  const caliOn = settings.trainingMode === 'cali' || settings.trainingMode === 'both';
  const caliFirst = !!exercise.cali && caliOn;
  const drawingProps = usesCaliDrawings(exercise, settings) ? { iconKey: exercise.iconKey, exerciseId: exercise.id } : {};
  const isHold = resolveMovement({ pattern: exercise.pattern, ...drawingProps }).def.hold;
  const equipmentText = (
    <>
      <h3 className={`${caliFirst ? '' : 'mt-3 '}font-display text-[22px] font-bold leading-tight`}>{mainApp.name}</h3>
      {mainApp.aka && <p className="text-sm text-muted">Also called: {mainApp.aka}</p>}
      <p className="mt-2 text-[15px]"><span className="font-semibold">How to spot it. </span>{mainApp.spot}</p>
      <p className="mt-1.5 text-[15px]"><span className="font-semibold">Set it up. </span>{mainApp.setup}</p>
    </>
  );
  return (
    <Sheet open={open} onClose={onClose} title={exercise.name} subtitle={`${EQUIPMENT_LABEL[exercise.equipment]} · ${exercise.category}`} day={exercise.day}>
      <div className="space-y-6">
        <section>
          <div className="grid grid-cols-2 gap-2" data-testid="info-tiles">
            <figure className="rounded-2xl bg-raised p-2">
              <EquipmentGraphic id={main} day={exercise.day} className="mx-auto w-full" />
              <figcaption className="pb-0.5 text-center text-[12px] font-semibold text-muted">The equipment</figcaption>
            </figure>
            <figure className="rounded-2xl bg-raised p-2" data-testid="how-it-moves">
              <MovementPictogram pattern={exercise.pattern} {...drawingProps} primary={exercise.primary} day={exercise.day} className="mx-auto w-full" />
              <figcaption className="pb-0.5 text-center text-[12px] font-semibold text-muted">How it moves</figcaption>
            </figure>
          </div>
          <p className="mt-1.5 text-center text-[12px] text-muted" data-testid="pictogram-caption">
            {isHold ? 'The figure shows the position to hold. Coloured: the working muscles.' : 'Solid figure: the end of the rep. Faint: the start. Coloured: the working muscles.'}
          </p>
          {!caliFirst && equipmentText}
        </section>

        {exercise.cali && <CaliInfo exercise={exercise} onOpen={(id) => setJump({ from: given.id, to: id })} />}
        {caliFirst && <section data-testid="equipment-text">{equipmentText}</section>}

        {rest.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-muted">You also need</h3>
            {rest.map((id) => {
              const a = getApparatus(id);
              return (
                <div key={id} className="flex gap-3 rounded-2xl bg-raised p-3">
                  <EquipmentGraphic id={id} day={exercise.day} className="w-24 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold">{a.name}</p>
                    <p className="text-sm text-muted">{a.spot}</p>
                    <p className="mt-1 text-sm">{a.setup}</p>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        <section>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">Muscles</h3>
          <div className="flex flex-wrap gap-1.5">
            {exercise.primary.map((m) => (
              <span key={m} className="rounded-full bg-day px-3 py-1 text-sm font-semibold text-on-day">{muscleLabel(m)}</span>
            ))}
            {exercise.secondary.map((m) => (
              <span key={m} className="rounded-full border border-line px-3 py-1 text-sm text-muted">{muscleLabel(m)}</span>
            ))}
          </div>
          <p className="mt-3 text-[15px]">{exercise.cue}</p>
        </section>

        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted">Where it works</h3>
            <div role="tablist" aria-label="View" className="flex gap-1 rounded-xl bg-raised p-1">
              {(['front', 'back'] as const).map((v) => (
                <button key={v} role="tab" aria-selected={mapView === v} onClick={() => setMapView(v)} className={`h-10 rounded-lg px-4 text-[14px] font-semibold ${mapView === v ? 'bg-btn text-on-btn' : 'text-muted'}`}>{v === 'front' ? 'Front' : 'Back'}</button>
              ))}
            </div>
          </div>
          <BodyMap view={mapView} mode="display" expected={{ primary: exercise.primary, secondary: exercise.secondary }} onMuscleTap={(id) => { onClose(); nav(`/muscle/${id}`); }} />
          <p className="text-center text-[13px] text-muted">Solid outline: main muscles. Dashed: helpers. Tap a muscle to open it.</p>
          {/* M5 puts the target card here. */}
        </section>

        {machineNote && (
          <section>
            <h3 className="mb-1.5 text-sm font-semibold text-muted">Your machine note</h3>
            <p className="rounded-xl bg-raised px-3 py-2 text-[15px]">{machineNote}</p>
          </section>
        )}

        <section>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">Your last sessions</h3>
          {recent.length === 0 ? (
            <p className="text-[15px] text-muted">Not done yet.</p>
          ) : (
            <ul className="space-y-1">
              {recent.map((r) => (
                <li key={r.sessionId + r.date} className="text-[15px]">
                  <span className="font-semibold">{formatDateWeekday(r.date)}</span> · <span className="num text-[17px]">{formatSetsCompact(r.sets, exercise)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4">
          <HowToLink name={exercise.name} />
          <FormNotes key={exercise.id} exerciseId={exercise.id} />
        </section>

        <RepRangeEditor exercise={exercise} />

        <section className="flex flex-wrap gap-2 border-t border-line pt-4">
          {exercise.source === 'custom' && (
            <button onClick={() => { onClose(); nav(`/exercise/${exercise.id}/edit`); }} className="h-12 rounded-xl border border-line px-4 font-semibold">
              Edit this exercise
            </button>
          )}
          <button onClick={() => void repo.setHidden(exercise.id, !exercise.hidden)} className="h-12 rounded-xl border border-line px-4 font-semibold">
            {exercise.hidden ? 'Show in lists again' : 'Hide from lists'}
          </button>
          {exercise.hidden && <p className="w-full text-[13px] text-muted">Hidden exercises keep their history and still show up in search. Unhide them here or in Settings.</p>}
        </section>
      </div>
    </Sheet>
  );
}

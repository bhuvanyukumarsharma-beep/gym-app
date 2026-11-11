import { Sheet } from './ui/Sheet';
import { EquipmentGraphic } from './equipment/EquipmentGraphic';
import { FormNotes } from './FormNotes';
import { HowToLink } from './HowToLink';
import { useNavigate } from 'react-router-dom';
import { getApparatus } from '@/data/apparatus';
import { useExercises, useRecentPerformances } from '@/data/hooks';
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
export function ExerciseInfoSheet({ exercise: given, open, onClose }: Props) {
  const nav = useNavigate();
  const { byId } = useExercises();
  const recent = useRecentPerformances(given?.id, 3);
  if (!given) return null;
  const exercise = byId.get(given.id) ?? given; // the live row, so Hide shows its new state straight away
  const [main, ...rest] = exercise.apparatus;
  const mainApp = getApparatus(main);
  return (
    <Sheet open={open} onClose={onClose} title={exercise.name} subtitle={`${EQUIPMENT_LABEL[exercise.equipment]} · ${exercise.category}`} day={exercise.day}>
      <div className="space-y-6">
        <section>
          <div className="rounded-2xl bg-raised p-4">
            <EquipmentGraphic id={main} day={exercise.day} className="mx-auto w-[min(260px,100%)]" />
          </div>
          <h3 className="mt-3 font-display text-[22px] font-bold leading-tight">{mainApp.name}</h3>
          {mainApp.aka && <p className="text-sm text-muted">Also called: {mainApp.aka}</p>}
          <p className="mt-2 text-[15px]"><span className="font-semibold">How to spot it. </span>{mainApp.spot}</p>
          <p className="mt-1.5 text-[15px]"><span className="font-semibold">Set it up. </span>{mainApp.setup}</p>
        </section>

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

        {/* M3 puts the expected body map here and M5 the target. Nothing is drawn until those exist. */}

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

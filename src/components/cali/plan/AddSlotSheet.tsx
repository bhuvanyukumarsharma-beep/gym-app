// "Add exercise" in the plan editor (calisthenics spec 14.4): follow a ladder, one step easier than a ladder, or one fixed exercise.
import { useMemo, useState } from 'react';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { IconSearch } from '@/components/ui/Icons';
import { useKit, useLadderStatuses, useSkillVisibility } from '@/data/caliHooks';
import { kitLabel } from '@/data/caliSeed';
import { useExercises, useSettings } from '@/data/hooks';
import { needsText } from '@/domain/cali/kit';
import { caliPickerGroups, isAdvanced } from '@/domain/cali/picker';
import type { SlotChoice } from '@/domain/cali/planEdit';
import type { Ladder } from '@/types';

type Kind = SlotChoice['kind'];
const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: 'ladder', label: 'Ladder', hint: 'The exercise follows your step: when you move up, the plan moves up too.' },
  { id: 'easier', label: 'One easier', hint: 'One step below the one you are working on. Good for extra practice.' },
  { id: 'exercise', label: 'Exercise', hint: 'Always the same exercise, whatever your step.' },
];

interface Props {
  ladders: readonly Ladder[];
  /** Ladders you can't train yet, with the reason. */
  locks: ReadonlyMap<string, string>;
  onAdd: (c: SlotChoice) => void;
}

export function AddSlotSheet({ ladders, locks, onAdd }: Props) {
  const [kind, setKind] = useState<Kind>('ladder');
  return (
    <div data-testid="add-slot">
      <div role="radiogroup" aria-label="What to add" className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1">
        {KINDS.map((k) => (
          <button key={k.id} role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)} className={`h-12 rounded-lg text-[14px] font-semibold ${kind === k.id ? 'bg-btn text-on-btn' : ''}`}>{k.label}</button>
        ))}
      </div>
      <p className="my-3 text-[14px] text-muted">{KINDS.find((k) => k.id === kind)!.hint}</p>
      {kind === 'exercise' ? <FixedList onAdd={onAdd} /> : <LadderList kind={kind} ladders={ladders} locks={locks} onAdd={onAdd} />}
    </div>
  );
}

function LadderList({ kind, ladders, locks, onAdd }: Props & { kind: 'ladder' | 'easier' }) {
  const { byId } = useExercises();
  const showAdvanced = useSettings().cali?.showAdvanced ?? false;
  const data = useLadderStatuses();
  const statuses = data?.statuses;
  const rows = ladders
    .filter((l) => showAdvanced || !l.advanced || data?.open.has(l.id))
    .map((ladder) => {
      const idx = statuses?.get(ladder.id)?.workingIdx ?? 0;
      const step = ladder.steps[kind === 'easier' ? idx - 1 : idx];
      const why = locks.get(ladder.id) ?? (step ? null : 'You are on the first step, so there is no easier one yet.');
      return { ladder, why, now: step ? byId.get(step.exerciseId)?.name : undefined };
    });
  return (
    <ul className="space-y-2">
      {rows.map(({ ladder, why, now }) => (
        <li key={ladder.id}>
          <button disabled={!!why} data-ladder={ladder.id} onClick={() => onAdd({ kind, ladder })} className="block min-h-14 w-full rounded-2xl bg-raised px-4 py-2 text-left">
            <span className={`block font-semibold ${why ? 'text-muted' : ''}`}>{ladder.name}</span>
            <span className="block text-[13px] text-muted">{why ?? (now && `Now: ${now}`)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function FixedList({ onAdd }: Pick<Props, 'onAdd'>) {
  const { all } = useExercises();
  const { kit } = useKit();
  const showAdvanced = useSettings().cali?.showAdvanced ?? false;
  const skills = useSkillVisibility(useLadderStatuses()?.open);
  const [query, setQuery] = useState('');
  const groups = useMemo(
    () =>
      caliPickerGroups({ exercises: all, focus: 'full', scope: 'all', kit, onlyKit: false, showAdvanced, advancedSkillIds: skills.hidden, shownIds: skills.shown, query })
        // A search looks through everything; a plan takes only calisthenics exercises that your lists show.
        .map((g) => ({ ...g, rows: g.rows.filter((r) => !r.gymOnly && !r.exercise.hidden && (showAdvanced || !isAdvanced(r.exercise, skills.hidden, skills.shown))) }))
        .filter((g) => g.rows.length > 0),
    [all, kit, showAdvanced, skills, query],
  );
  return (
    <>
      <label className="flex h-12 items-center gap-2 rounded-xl border border-line px-3">
        <IconSearch size={20} className="shrink-0 text-muted" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search exercises" aria-label="Search exercises" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
      </label>
      {groups.length === 0 && <p className="py-6 text-center text-muted">Nothing found.</p>}
      {groups.map((g) => (
        <section key={g.id} className="mt-4">
          <h3 className="text-[14px] font-semibold text-muted">{g.label}</h3>
          <ul>
            {g.rows.map((r) => (
              <li key={r.exercise.id} className="border-b border-line">
                <button disabled={!r.available} data-exercise={r.exercise.id} onClick={() => onAdd({ kind: 'exercise', exercise: r.exercise })} className={`flex min-h-16 w-full items-center gap-3 py-2 text-left ${r.available ? '' : 'opacity-60'}`}>
                  <ExerciseThumb exercise={r.exercise} width={56} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{r.exercise.name}</span>
                    {!r.available && <span className="block text-[13px] text-muted">{needsText(r.missing, kitLabel)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

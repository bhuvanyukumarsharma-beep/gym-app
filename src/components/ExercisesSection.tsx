import { Link, useNavigate } from 'react-router-dom';
import { ExerciseThumb } from './ExerciseThumb';
import { IconChevron, IconPlus } from './ui/Icons';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';

/** Settings → Exercises: your own exercises, and the ones you have hidden from the lists. */
export function ExercisesSection() {
  const nav = useNavigate();
  const { all } = useExercises();
  const mine = all.filter((e) => e.source === 'custom').sort((a, b) => a.name.localeCompare(b.name));
  const hidden = all.filter((e) => e.hidden).sort((a, b) => a.name.localeCompare(b.name));
  const ranged = all.filter((e) => e.repRangeOverride).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section>
      <h2 className="mb-2 font-display text-[20px] font-bold">Exercises</h2>

      <h3 className="mb-1 text-sm font-semibold text-muted">Your own</h3>
      {mine.length === 0 ? (
        <p className="mb-2 text-[14px] text-muted">Nothing yet. Add an exercise the library does not have.</p>
      ) : (
        <ul className="mb-2 overflow-hidden rounded-2xl bg-surface">
          {mine.map((e) => (
            <li key={e.id} data-day={e.day} className="border-b border-line last:border-b-0">
              <Link to={`/exercise/${e.id}/edit`} className="flex min-h-14 items-center gap-3 px-3 py-1.5">
                <ExerciseThumb exercise={e} width={52} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{e.name}</span>
                  <span className="text-[13px] text-muted">{DAY_LABEL[e.day]}{e.hidden ? ' · Hidden' : ''}</span>
                </span>
                <IconChevron size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <button onClick={() => nav('/exercise/new')} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line font-semibold">
        <IconPlus size={18} /> Add exercise
      </button>

      <h3 className="mb-1 mt-5 text-sm font-semibold text-muted">Rep ranges you changed</h3>
      {ranged.length === 0 ? (
        <p className="text-[14px] text-muted">None. Change one from an exercise's info sheet (the i button in the picker or the logger).</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl bg-surface" data-testid="ranged-list">
          {ranged.map((e) => (
            <li key={e.id} data-day={e.day} className="flex items-center gap-3 border-b border-line px-3 py-1.5 last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                <span className="text-[13px] text-muted">{e.repRangeOverride?.min}–{e.repRangeOverride?.max} (library {e.repMin}–{e.repMax})</span>
              </span>
              <button onClick={() => void repo.setRepRange(e.id, null)} aria-label={`Reset the rep range of ${e.name}`} className="h-12 rounded-xl border border-line px-4 font-semibold">Reset</button>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mb-1 mt-5 text-sm font-semibold text-muted">Hidden from lists</h3>
      {hidden.length === 0 ? (
        <p className="text-[14px] text-muted">Nothing hidden. Hide an exercise from its info sheet (the i button in the picker).</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl bg-surface">
          {hidden.map((e) => (
            <li key={e.id} data-day={e.day} className="flex items-center gap-3 border-b border-line px-3 py-1.5 last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                <span className="text-[13px] text-muted">{DAY_LABEL[e.day]}</span>
              </span>
              <button onClick={() => void repo.setHidden(e.id, false)} aria-label={`Show ${e.name} in lists again`} className="h-12 rounded-xl border border-line px-4 font-semibold">Unhide</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

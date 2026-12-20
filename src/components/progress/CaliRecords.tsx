import { Link } from 'react-router-dom';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { bandKeyText, type CaliRecordCard, type CaliRecords, type StepGained } from '@/domain/cali/progress';
import { formatDateShort, formatKg, pluralize } from '@/domain/format';
import type { Exercise, IsoDate, Ladder } from '@/types';

const FROM = { from: '/progress/records' };
const New = () => <span className="shrink-0 rounded-full bg-ok px-2.5 py-0.5 text-[12px] font-bold text-on-ok" data-testid="pr-new">New</span>;

/** The records a calisthenics exercise can have: reps and added weight, or a hold (calisthenics logic 8). */
export function caliRecordTiles(r: CaliRecords, hold: boolean, bandLabel: (id: string) => string): { label: string; value: string; date: IsoDate | null }[] {
  if (hold) return [{ label: 'Longest hold', value: r.hold ? `${r.hold.seconds} s` : '–', date: r.hold?.date ?? null }];
  const helped = r.reps && r.reps.key !== '0|' ? `, ${bandKeyText(r.reps.key, bandLabel).replace(/^[A-Z]/, (c) => c.toLowerCase())}` : '';
  return [
    { label: `Most reps${helped}`, value: r.reps ? String(r.reps.value) : '–', date: r.reps?.date ?? null },
    { label: 'Added weight', value: r.added ? `+${formatKg(r.added.kg)} kg × ${r.added.reps}` : '–', date: r.added?.date ?? null },
  ];
}

/** One calisthenics exercise on the record wall. */
export function CaliRecordCardRow({ card, exercise: ex, to, bandLabel }: { card: CaliRecordCard; exercise: Exercise | undefined; to: string; bandLabel: (id: string) => string }) {
  if (!ex) return null;
  const tiles = caliRecordTiles(card.records, ex.measure === 'time_s', bandLabel);
  return (
    <li data-day={ex.day} data-testid="pr-card" data-kind="cali">
      <Link to={to} className="block rounded-2xl bg-surface p-3">
        <div className="flex items-center gap-3">
          <ExerciseThumb exercise={ex} width={48} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-snug">{ex.name}</p>
            <p className="text-[12px] text-muted">{pluralize(card.workouts, 'workout')}</p>
          </div>
          {card.isNew && <New />}
        </div>
        <dl className={`mt-2 grid gap-2 text-center ${tiles.length > 1 ? 'grid-cols-2' : ''}`}>
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl bg-raised px-1 py-2">
              <dt className="text-[11px] text-muted">{t.label}</dt>
              <dd className="num text-[22px] font-bold leading-none">{t.value}</dd>
              <dd className="text-[11px] text-muted">{t.date ? formatDateShort(t.date) : ''}</dd>
            </div>
          ))}
        </dl>
      </Link>
    </li>
  );
}

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One line per finished step: the step it opened, its ladder and the date. */
export function StepList({ steps, ladders, from }: { steps: readonly StepGained[]; ladders: readonly Ladder[]; from: string }) {
  return (
    <ul className="space-y-1.5">
      {steps.map((s) => (
        <li key={`${s.ladderId}${s.date}${s.name}`} data-day={ladders.find((l) => l.id === s.ladderId)?.area}>
          <Link to={`/cali/ladder/${s.ladderId}`} state={{ from }} className="flex min-h-12 items-center gap-3 rounded-xl bg-surface px-3 py-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-day" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-snug">{upper(s.name)}</span>
              <span className="block text-[13px] text-muted">{s.ladderName} · {formatDateShort(s.date)}</span>
            </span>
            {s.isNew && <New />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The top of the record wall: the newest step of each ladder. */
export function NewestSteps({ steps, ladders }: { steps: readonly StepGained[]; ladders: readonly Ladder[] }) {
  if (steps.length === 0) return null;
  return (
    <section className="mb-5 px-4" data-testid="newest-steps">
      <h2 className="mb-2 font-display text-[22px] font-bold">Newest steps</h2>
      <StepList steps={steps} ladders={ladders} from={FROM.from} />
    </section>
  );
}

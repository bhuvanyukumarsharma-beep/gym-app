import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CaliRecordCardRow, NewestSteps } from './CaliRecords';
import { KindChips, kindQuery, useKind } from './KindChips';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { useKit, useLaddersAndTests } from '@/data/caliHooks';
import { useExercises, useProgressInputs } from '@/data/hooks';
import { buildCaliRecordCards, caliEntryIds, newestSteps, statsOfKind, trainedInCali, type CaliRecordCard } from '@/domain/cali/progress';
import { formatDateShort, formatKg } from '@/domain/format';
import { buildRecordCards, type RecordCard } from '@/domain/records';
import { isoDateLocal } from '@/domain/time';

type Card = { gym: RecordCard; cali?: undefined } | { cali: CaliRecordCard; gym?: undefined };
const latest = (c: Card) => (c.gym ?? c.cali).latestRecord;

/**
 * The PR wall (spec 7.6): every exercise you have trained, with its heaviest set, best estimated 1RM and most reps, newest record first.
 * With calisthenics on, also your newest step on each ladder and cards with reps, holds and added weight (calisthenics spec 16.4).
 */
export function RecordsTab({ cali }: { cali: boolean | undefined }) {
  const data = useProgressInputs();
  const caliData = useLaddersAndTests(cali);
  const { kit } = useKit();
  const { byId } = useExercises();
  const today = isoDateLocal(new Date());
  const { kind, chips, setKind } = useKind(cali, data?.sessions);
  const view = useMemo(() => {
    if (!data || cali === undefined || caliData === undefined) return null;
    const ids = caliEntryIds(data);
    const stats = cali ? statsOfKind(data.stats, ids, kind) : data.stats;
    const mine = cali && kind !== 'gym' ? trainedInCali(stats, ids) : new Set<string>();
    const cards: Card[] = [
      ...buildRecordCards(stats.filter((s) => !mine.has(s.exerciseId)), byId, today).map((gym) => ({ gym })),
      ...buildCaliRecordCards(stats.filter((s) => mine.has(s.exerciseId)), byId, ids, today).map((c) => ({ cali: c })),
    ];
    if (mine.size > 0) cards.sort((a, b) => (latest(a) < latest(b) ? 1 : latest(a) > latest(b) ? -1 : 0));
    return { cards, steps: caliData && kind !== 'gym' ? newestSteps(stats, caliData.ladders, byId, today) : [] };
  }, [data, cali, caliData, kind, byId, today]);

  if (!view) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  if (view.cards.length === 0 && !chips) return <p className="px-6 py-16 text-center text-[15px] text-muted">Your records appear here after your first finished workout: {cali ? 'most reps, longest hold and heaviest set' : 'heaviest set, best estimated 1RM and most reps'} for every exercise.</p>;

  return (
    <div className="pb-8 pt-3">
      {chips && <KindChips kind={kind} onChange={setKind} className="px-4 pb-3" />}
      <NewestSteps steps={view.steps} ladders={caliData?.ladders ?? []} />
      <ul className="space-y-2 px-4" data-testid="pr-wall">
        {view.cards.map((card) => {
          if (card.cali) return <CaliRecordCardRow key={card.cali.exerciseId} card={card.cali} exercise={byId.get(card.cali.exerciseId)} to={`/progress/exercise/${card.cali.exerciseId}${kindQuery(kind)}`} bandLabel={(id) => kit.bands.find((b) => b.id === id)?.label ?? id} />;
          const c = card.gym;
          const ex = byId.get(c.exerciseId);
          if (!ex) return null;
          const unit = ex.measure === 'time_s' ? 's' : ex.measure === 'distance_m' ? 'm' : 'reps';
          return (
            <li key={c.exerciseId} data-day={ex.day} data-testid="pr-card">
              <Link to={`/progress/exercise/${ex.id}${kindQuery(kind)}`} className="block rounded-2xl bg-surface p-3">
                <div className="flex items-center gap-3">
                  <ExerciseThumb exercise={ex} width={48} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{ex.name}</p>
                    <p className="text-[12px] text-muted">{c.workouts} {c.workouts === 1 ? 'workout' : 'workouts'}</p>
                  </div>
                  {c.isNew && <span className="shrink-0 rounded-full bg-ok px-2.5 py-0.5 text-[12px] font-bold text-on-ok" data-testid="pr-new">New</span>}
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-raised px-1 py-2">
                    <dt className="text-[11px] text-muted">Heaviest set</dt>
                    <dd className="num text-[22px] font-bold leading-none">{c.heaviest ? `${formatKg(c.heaviest.kg)}` : '–'}<span className="text-[12px] font-normal text-muted"> kg</span></dd>
                    <dd className="text-[11px] text-muted">{c.heaviest ? formatDateShort(c.heaviest.date) : ''}</dd>
                  </div>
                  <div className="rounded-xl bg-raised px-1 py-2">
                    <dt className="text-[11px] text-muted">Best est. 1RM</dt>
                    <dd className="num text-[22px] font-bold leading-none">{c.e1rm ? `${formatKg(c.e1rm.kg)}` : '–'}<span className="text-[12px] font-normal text-muted"> kg</span></dd>
                    <dd className="text-[11px] text-muted">{c.e1rm ? formatDateShort(c.e1rm.date) : ''}</dd>
                  </div>
                  <div className="rounded-xl bg-raised px-1 py-2">
                    <dt className="text-[11px] text-muted">{c.reps?.loadKg != null ? `Most reps at ${formatKg(c.reps.loadKg)} kg` : 'Most reps'}</dt>
                    <dd className="num text-[22px] font-bold leading-none">{c.reps ? c.reps.value : '–'}<span className="text-[12px] font-normal text-muted"> {unit}</span></dd>
                    <dd className="text-[11px] text-muted">{c.reps ? formatDateShort(c.reps.date) : ''}</dd>
                  </div>
                </dl>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

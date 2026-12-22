import { useState } from 'react';
import { BodyMap } from '@/components/bodymap/BodyMap';
import type { BodyView } from '@/components/bodymap/shapes';
import { muscleLabel } from '@/data/seed';
import type { PastPerformance } from '@/data/repo';
import { repRecords, type Records } from '@/domain/chart';
import { formatDateShort, formatDateWeekday, formatKg, formatSetsCompact, formatVolume } from '@/domain/format';
import { jointLabel } from '@/domain/pain';
import type { EntryStat, Exercise, FeltMap, JointId, PainMark } from '@/types';

const h2 = 'mb-2 font-display text-[22px] font-bold';

/** The four record types, each with its value and date (spec 4.2 item 4). */
export function RecordsSection({ records, exercise }: { records: Records; exercise: Exercise }) {
  const unit = exercise.measure === 'time_s' ? 's' : exercise.measure === 'distance_m' ? 'm' : 'reps';
  const cards: { label: string; value: string; date?: string }[] = [
    { label: 'Heaviest set', value: records.weight ? `${formatKg(records.weight.value)} kg` : '–', date: records.weight?.date },
    { label: 'Best est. 1RM', value: records.e1rm ? `${formatKg(records.e1rm.value)} kg` : '–', date: records.e1rm?.date },
    { label: `Most ${unit}`, value: records.reps ? `${records.reps.value}${records.reps.loadKg != null ? ` × ${formatKg(records.reps.loadKg)} kg` : ` ${unit}`}` : '–', date: records.reps?.date },
    { label: 'Most volume', value: records.volume ? formatVolume(records.volume.value) : '–', date: records.volume?.date },
  ];
  return (
    <section>
      <h2 className={h2}>Records</h2>
      <div className="grid grid-cols-2 gap-2">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl bg-surface px-3 py-2">
            <p className="text-[12px] text-muted">{c.label}</p>
            <p className="num text-[24px] font-bold leading-tight">{c.value}</p>
            <p className="text-[12px] text-muted">{c.date ? formatDateShort(c.date) : 'Not yet'}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Best reps at every load you have used. */
export function RepRecordsSection({ stats }: { stats: EntryStat[] }) {
  const rows = repRecords(stats);
  if (rows.length === 0) return null;
  return (
    <section>
      <h2 className={h2}>Rep records</h2>
      <table className="w-full overflow-hidden rounded-2xl bg-surface text-left text-[15px]">
        <thead>
          <tr className="text-[12px] text-muted"><th className="px-3 py-2 font-semibold">Load</th><th className="px-3 py-2 font-semibold">Best reps</th><th className="px-3 py-2 text-right font-semibold">When</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.loadKg} className="border-t border-line">
              <td className="num px-3 py-2 text-[18px] font-bold">{formatKg(r.loadKg)} kg</td>
              <td className="num px-3 py-2 text-[18px] font-bold">{r.reps}</td>
              <td className="px-3 py-2 text-right text-[13px] text-muted">{formatDateShort(r.date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** The last 10 workouts of this exercise: "Tue 4 Nov · 60 × 10, 10, 9", with RIR when you logged it. */
export function RecentSection({ recent, exercise }: { recent: PastPerformance[]; exercise: Exercise }) {
  return (
    <section>
      <h2 className={h2}>Recent sessions</h2>
      {recent.length === 0 ? (
        <p className="text-[15px] text-muted">Nothing logged yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {recent.map((r) => {
            const rir = r.sets.filter((s) => s.rir != null).map((s) => s.rir);
            return (
              <li key={r.sessionId + r.date} className="rounded-xl bg-surface px-3 py-2 text-[15px]">
                <span className="font-semibold">{formatDateWeekday(r.date)}</span> · <span className="num text-[17px]">{formatSetsCompact(r.sets, exercise)}</span>
                {rir.length > 0 && <span className="text-[13px] text-muted"> · RIR {rir.join(', ')}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** "How it feels": where the exercise should work, next to where you actually feel it (average of your last edited marks). */
export function FeelSection({ exercise, personal, count }: { exercise: Exercise; personal: FeltMap; count: number }) {
  const [view, setView] = useState<BodyView>('front');
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-[22px] font-bold">How it feels</h2>
        <div role="tablist" aria-label="View" className="flex gap-1 rounded-xl bg-raised p-1">
          {(['front', 'back'] as const).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`h-12 rounded-lg px-4 text-[14px] font-semibold ${view === v ? 'bg-btn text-on-btn' : 'text-muted'}`}>{v === 'front' ? 'Front' : 'Back'}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <figure className="rounded-2xl bg-surface p-2">
          <BodyMap view={view} mode="display" readOnly expected={{ primary: exercise.primary, secondary: exercise.secondary }} />
          <figcaption className="text-center text-[13px] text-muted">Should work</figcaption>
        </figure>
        <figure className="rounded-2xl bg-surface p-2">
          <BodyMap view={view} mode="felt" readOnly felt={personal} />
          <figcaption className="text-center text-[13px] text-muted">{count > 0 ? `You feel (last ${count})` : 'You feel'}</figcaption>
        </figure>
      </div>
      {count === 0 && <p className="mt-2 text-[14px] text-muted">Your own map fills in once you change the felt marks after this exercise. Marks you did not change do not count.</p>}
      {count > 0 && Object.keys(personal).length > 0 && (
        <p className="mt-2 text-[14px] text-muted">
          Mostly: {Object.entries(personal).sort((a, b) => b[1] - a[1]).map(([m]) => muscleLabel(m)).join(', ')}.
        </p>
      )}
      {/* The felt-rule message (target missed, unexpected muscle) shows here once M5 adds those rules. */}
    </section>
  );
}

const SEVERITY = ['Mild', 'Moderate', 'Sharp'];

/** Pain marked while doing this exercise. */
export function PainHistorySection({ marks }: { marks: PainMark[] }) {
  return (
    <section>
      <h2 className={h2}>Pain history</h2>
      {marks.length === 0 ? (
        <p className="text-[15px] text-muted">No pain marked on this exercise.</p>
      ) : (
        <ul className="space-y-1.5">
          {marks.map((m) => (
            <li key={m.id} className="rounded-xl bg-surface px-3 py-2 text-[15px]">
              <span className="font-semibold">{formatDateShort(m.createdAt.slice(0, 10))}</span> · {m.kind === 'joint' ? jointLabel(m.locationId as JointId, m.side) : `${muscleLabel(m.locationId)}${m.side && m.side !== 'both' ? `, ${m.side === 'l' ? 'left' : 'right'}` : ''}`} · {SEVERITY[m.severity - 1]}
              {m.note ? ` · ${m.note}` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

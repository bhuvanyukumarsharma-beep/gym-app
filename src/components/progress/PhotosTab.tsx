import { useMemo, useState } from 'react';
import { AddPhotosSheet } from './AddPhotosSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Sheet } from '@/components/ui/Sheet';
import { useObjectUrls, usePhotos } from '@/data/hooks';
import { repo } from '@/data/repo';
import { formatDateWeekday, formatKg } from '@/domain/format';
import { POSES, POSE_LABEL, comparePair, datesWithPose, photoSets, type Pose } from '@/domain/photos';
import type { ProgressPhoto } from '@/types';

/** Progress → Photos: your timeline, a compare view for two dates, and Add photos. Photos only ever show on this screen. */
export function PhotosTab() {
  const photos = usePhotos();
  const urls = useObjectUrls(photos);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null);
  const [deleting, setDeleting] = useState<ProgressPhoto | null>(null);
  const [pose, setPose] = useState<Pose>('front');
  const [a, setA] = useState<string>('');
  const [b, setB] = useState<string>('');

  const sets = useMemo(() => photoSets(photos ?? []), [photos]);
  const dates = useMemo(() => datesWithPose(photos ?? [], pose), [photos, pose]);
  // The two newest dates for this pose until you pick others.
  const dateA = a && dates.includes(a) ? a : dates[1] ?? '';
  const dateB = b && dates.includes(b) ? b : dates[0] ?? '';
  const pair = useMemo(() => (photos && dateA && dateB ? comparePair(photos, dateA, dateB, pose) : null), [photos, dateA, dateB, pose]);

  if (!photos) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;

  return (
    <div className="space-y-6 px-4 pb-8 pt-4">
      <section>
        <button onClick={() => setAdding(true)} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Add photos</button>
        {message && <p role="status" className="mt-2 rounded-xl bg-ok/15 px-3 py-2 text-[14px] font-semibold">{message}</p>}
        <p className="mt-2 text-[13px] text-muted">Front and side every 2 to 4 weeks shows changes the scale does not. Photos stay on this phone: they are never uploaded, shared, or put in your recap.</p>
      </section>

      {sets.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[15px] text-muted" data-testid="photos-empty">No photos yet. Tap Add photos to take your first set. Same spot and light each time works best.</p>
      ) : (
        <>
          <section>
            <h2 className="mb-2 font-display text-[22px] font-bold">Compare</h2>
            <div role="radiogroup" aria-label="Pose" className="mb-2 grid grid-cols-3 gap-1 rounded-2xl bg-raised p-1">
              {POSES.map((p) => (
                <button key={p} role="radio" aria-checked={pose === p} onClick={() => { setPose(p); setA(''); setB(''); }} className={`h-12 rounded-xl text-[15px] font-semibold ${pose === p ? 'bg-btn text-on-btn' : 'text-muted'}`}>{POSE_LABEL[p]}</button>
              ))}
            </div>
            {dates.length < 2 ? (
              <p className="rounded-2xl bg-surface p-3 text-[14px] text-muted" data-testid="compare-need-two">Two dates with a {POSE_LABEL[pose].toLowerCase()} photo are needed to compare.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-sm font-semibold text-muted">
                    Earlier
                    <select value={dateA} onChange={(e) => setA(e.target.value)} className="mt-1 h-12 w-full rounded-xl border border-line bg-surface px-2 text-[15px] font-normal text-ink" aria-label="Earlier date">
                      {dates.map((d) => <option key={d} value={d}>{formatDateWeekday(d)}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-muted">
                    Later
                    <select value={dateB} onChange={(e) => setB(e.target.value)} className="mt-1 h-12 w-full rounded-xl border border-line bg-surface px-2 text-[15px] font-normal text-ink" aria-label="Later date">
                      {dates.map((d) => <option key={d} value={d}>{formatDateWeekday(d)}</option>)}
                    </select>
                  </label>
                </div>
                {pair ? (
                  <div className="mt-2" data-testid="compare">
                    <div className="grid grid-cols-2 gap-2">
                      {[pair.before, pair.after].map((p) => (
                        <figure key={p.id} className="overflow-hidden rounded-2xl bg-surface">
                          {urls.get(p.id) ? <img src={urls.get(p.id)} alt={`${POSE_LABEL[p.pose]} on ${formatDateWeekday(p.date)}`} className="aspect-[3/4] w-full object-cover" /> : <div className="aspect-[3/4]" />}
                          <figcaption className="px-2 py-1.5 text-center text-[13px]"><span className="font-semibold">{formatDateWeekday(p.date)}</span>{p.bodyweightKg != null && <span className="block text-muted">{formatKg(p.bodyweightKg)} kg</span>}</figcaption>
                        </figure>
                      ))}
                    </div>
                    <p className="mt-2 text-center text-[14px] text-muted" data-testid="compare-summary">
                      {pair.days} days apart{pair.weightDiffKg != null ? ` · ${pair.weightDiffKg > 0 ? '+' : pair.weightDiffKg < 0 ? '−' : ''}${formatKg(Math.abs(pair.weightDiffKg))} kg` : ' · no weight saved with both'}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[14px] text-muted">Pick two different dates.</p>
                )}
              </>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-display text-[22px] font-bold">Timeline</h2>
            <ul className="space-y-3" data-testid="photo-timeline">
              {sets.map((s) => (
                <li key={s.date} className="rounded-2xl bg-surface p-2.5" data-testid="photo-set">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 px-0.5">
                    <p className="font-semibold">{formatDateWeekday(s.date)}</p>
                    <p className="text-[13px] text-muted">{s.bodyweightKg != null ? `${formatKg(s.bodyweightKg)} kg` : ''}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {POSES.map((p) => {
                      const ph = s.photos[p];
                      return ph ? (
                        <button key={p} onClick={() => setViewing(ph)} aria-label={`Open ${POSE_LABEL[p]} photo from ${formatDateWeekday(s.date)}`} className="relative overflow-hidden rounded-xl">
                          {urls.get(ph.id) ? <img src={urls.get(ph.id)} alt="" className="aspect-[3/4] w-full object-cover" /> : <div className="aspect-[3/4] bg-raised" />}
                          <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[11px] font-semibold text-white">{POSE_LABEL[p]}</span>
                        </button>
                      ) : (
                        <div key={p} className="grid aspect-[3/4] place-items-center rounded-xl border border-dashed border-line text-[11px] text-muted">{POSE_LABEL[p]}</div>
                      );
                    })}
                  </div>
                  {Object.values(s.photos).find((x) => x?.note) && <p className="mt-1.5 px-0.5 text-[13px] text-muted">{Object.values(s.photos).find((x) => x?.note)?.note}</p>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <AddPhotosSheet open={adding} onClose={() => setAdding(false)} onSaved={(n) => { setAdding(false); setMessage(`Saved ${n} ${n === 1 ? 'photo' : 'photos'}.`); }} />

      <Sheet open={viewing !== null} onClose={() => setViewing(null)} title={viewing ? `${POSE_LABEL[viewing.pose]} · ${formatDateWeekday(viewing.date)}` : ''} subtitle={viewing?.bodyweightKg != null ? `${formatKg(viewing.bodyweightKg)} kg` : undefined}>
        {viewing && urls.get(viewing.id) && <img src={urls.get(viewing.id)} alt={`${POSE_LABEL[viewing.pose]} photo`} className="mx-auto max-h-[60dvh] w-auto rounded-xl" />}
        {viewing?.note && <p className="mt-2 text-[14px]">{viewing.note}</p>}
        <button onClick={() => { setDeleting(viewing); setViewing(null); }} className="mt-3 h-12 w-full rounded-xl border border-danger font-semibold text-danger">Delete this photo</button>
      </Sheet>
      <ConfirmDialog open={deleting !== null} danger title="Delete this photo?" confirmLabel="Delete" onCancel={() => setDeleting(null)} onConfirm={async () => { if (deleting) await repo.deletePhoto(deleting.id); setDeleting(null); }}>
        The photo is removed from this phone. If it is in a photo backup you saved, that copy stays.
      </ConfirmDialog>
    </div>
  );
}

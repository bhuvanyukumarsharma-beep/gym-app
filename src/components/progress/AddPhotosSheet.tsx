import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useBodyLogs } from '@/data/hooks';
import { repo } from '@/data/repo';
import { latestBodyweight } from '@/domain/body';
import { POSES, POSE_LABEL, type Pose } from '@/domain/photos';
import { isoDateLocal } from '@/domain/time';
import { resizePhoto } from '@/state/photoImage';

type Taken = Partial<Record<Pose, { blob: Blob; url: string }>>;

/**
 * Add a set of photos: front, side and an optional back, taken with the phone camera (or chosen from the gallery). Each photo is
 * shrunk here before it is stored. The date can be changed; body weight starts from your 7-day average. Nothing leaves the phone.
 */
export function AddPhotosSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (n: number) => void }) {
  const { logs } = useBodyLogs();
  const today = isoDateLocal(new Date());
  const [date, setDate] = useState(today);
  const [taken, setTaken] = useState<Taken>({});
  const [camera, setCamera] = useState<'user' | 'environment'>('user');
  const [withWeight, setWithWeight] = useState(true);
  const [kg, setKg] = useState(70);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<Pose | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputs = useRef<Partial<Record<Pose, HTMLInputElement | null>>>({});
  const galleries = useRef<Partial<Record<Pose, HTMLInputElement | null>>>({});

  useEffect(() => {
    if (!open) return;
    setDate(isoDateLocal(new Date()));
    setTaken((old) => {
      for (const t of Object.values(old)) if (t) URL.revokeObjectURL(t.url);
      return {};
    });
    setNote('');
    setError(null);
    setBusy(null);
    const avg = latestBodyweight(logs, isoDateLocal(new Date()));
    setWithWeight(avg != null);
    setKg(avg ?? 70);
    // Only when the sheet opens: later weigh-ins must not change what you are filling in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Revoke the preview URLs when the sheet goes away (not on every change: the ones still on screen must keep working).
  const latest = useRef(taken);
  latest.current = taken;
  useEffect(() => () => Object.values(latest.current).forEach((t) => t && URL.revokeObjectURL(t.url)), []);

  const pick = async (pose: Pose, file: File | undefined) => {
    if (!file) return;
    setBusy(pose);
    setError(null);
    try {
      const blob = await resizePhoto(file);
      setTaken((old) => {
        if (old[pose]) URL.revokeObjectURL((old[pose] as { url: string }).url);
        return { ...old, [pose]: { blob, url: URL.createObjectURL(blob) } };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be used.');
    } finally {
      setBusy(null);
    }
  };

  const count = POSES.filter((p) => taken[p]).length;
  const save = async () => {
    setBusy('save');
    const r = await repo.addPhotos({
      date,
      bodyweightKg: withWeight ? kg : undefined,
      note,
      photos: POSES.flatMap((p) => (taken[p] ? [{ pose: p, blob: taken[p]!.blob }] : [])),
    });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    onSaved(r.ids.length);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add photos" subtitle="Stays on this phone. Never uploaded or shared.">
      <div className="space-y-4">
        <p className="rounded-xl bg-raised px-3 py-2 text-[14px]">Same spot, same light, relaxed, phone at chest height.</p>

        <div role="radiogroup" aria-label="Camera" className="grid grid-cols-2 gap-1 rounded-2xl bg-raised p-1">
          {([['user', 'Front camera'], ['environment', 'Back camera']] as const).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={camera === k} onClick={() => setCamera(k)} className={`h-12 rounded-xl text-[15px] font-semibold ${camera === k ? 'bg-btn text-on-btn' : 'text-muted'}`}>{label}</button>
          ))}
        </div>

        <ul className="space-y-2">
          {POSES.map((pose) => (
            <li key={pose} className="flex items-center gap-3 rounded-2xl border border-line p-2" data-testid={`slot-${pose}`}>
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-raised text-[12px] text-muted">
                {taken[pose] ? <img src={taken[pose]!.url} alt={`${POSE_LABEL[pose]} photo`} className="size-full object-cover" /> : busy === pose ? 'Saving…' : POSE_LABEL[pose]}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{POSE_LABEL[pose]}{pose === 'back' && <span className="ml-1 text-[13px] font-normal text-muted">(optional)</span>}</p>
                <div className="mt-1 flex gap-2">
                  <button onClick={() => inputs.current[pose]?.click()} className="h-12 rounded-xl border border-line px-3 text-[14px] font-semibold">{taken[pose] ? 'Retake' : 'Take photo'}</button>
                  <button onClick={() => galleries.current[pose]?.click()} className="h-12 rounded-xl border border-line px-3 text-[14px] font-semibold">Gallery</button>
                </div>
              </div>
              <input ref={(el) => { inputs.current[pose] = el; }} data-testid={`camera-${pose}`} type="file" accept="image/*" capture={camera} hidden onChange={(e) => { void pick(pose, e.target.files?.[0]); e.target.value = ''; }} />
              <input ref={(el) => { galleries.current[pose] = el; }} data-testid={`gallery-${pose}`} type="file" accept="image/*" hidden onChange={(e) => { void pick(pose, e.target.files?.[0]); e.target.value = ''; }} />
            </li>
          ))}
        </ul>

        <label className="block text-sm font-semibold text-muted">
          Date
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-3 text-[16px] font-normal text-ink" />
        </label>

        <div>
          <label className="flex min-h-12 items-center gap-3 text-[15px]">
            <input type="checkbox" checked={withWeight} onChange={(e) => setWithWeight(e.target.checked)} className="size-5 accent-[var(--ink)]" />
            Save my body weight with these photos
          </label>
          {withWeight && <NumberStepper label="Body weight" value={kg} step={0.1} onChange={setKg} unit="kg" max={400} />}
        </div>

        <label className="block text-sm font-semibold text-muted">
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-3 text-[16px] font-normal text-ink" placeholder="Week 8 of the bulk" />
        </label>

        {error && <p role="alert" className="rounded-xl bg-danger/15 px-3 py-2 text-[14px]">{error}</p>}
        <div className="flex gap-3">
          <button onClick={onClose} className="h-14 rounded-2xl border border-line px-6 text-[16px] font-semibold">Cancel</button>
          <button onClick={() => void save()} disabled={count === 0 || busy !== null} className="h-14 flex-1 rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">
            {busy === 'save' ? 'Saving…' : count === 0 ? 'Add a photo first' : `Save ${count} ${count === 1 ? 'photo' : 'photos'}`}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

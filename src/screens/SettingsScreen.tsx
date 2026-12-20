import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExercisesSection } from '@/components/ExercisesSection';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconChevron, IconDownload, IconUpload } from '@/components/ui/Icons';
import { usePhotos, useSettings } from '@/data/hooks';
import { db } from '@/data/db';
import { repo } from '@/data/repo';
import { SEED } from '@/data/seed';
import { useTheme } from '@/state/theme';
import { isoDateLocal } from '@/domain/time';
import { CALI_SAFETY_TEXT } from '@/domain/cali/constants';
import { backupCounts, validateBackup, type BackupFile } from '@/domain/backup';
import { setsCsv } from '@/domain/csv';
import { clampRest, REST_DEFAULT_SECONDS, REST_STEP_SECONDS } from '@/domain/pwa';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { Toggle } from '@/components/ui/Toggle';
import { CoachSettings } from '@/components/coach/CoachSettings';
import { TrainingModeSection } from '@/components/cali/TrainingModeSection';
import { UpdateCard } from '@/components/PwaCards';
import { PHOTO_INTERVAL_CHOICES, PHOTO_INTERVAL_DEFAULT } from '@/domain/photos';
import { download, saveBackupFile, shareOrDownload } from '@/state/saveBackup';
import type { ProgressPhoto, ThemeChoice } from '@/types';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'Phone setting' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function SettingsScreen() {
  const { theme, setTheme } = useTheme();
  const settings = useSettings();
  const [lastBackup, setLastBackup] = useState<string | undefined>();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [wiping, setWiping] = useState(false);
  const [typed, setTyped] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void repo.getSettings().then((s) => setLastBackup(s.lastBackupAt));
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => {
      const fmt = (n: number) => (n >= 1_000_000_000 ? `${(n / 1_000_000_000).toFixed(1)} GB` : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.round(n / 1000)} KB`);
      if (e.usage != null) setUsage(e.quota ? `${fmt(e.usage)} of ${fmt(e.quota)} available to this app` : fmt(e.usage));
    });
  }, []);

  const exportBackup = async () => {
    try {
      const r = await saveBackupFile();
      if (r.method === 'cancelled') return;
      setLastBackup((await repo.getSettings()).lastBackupAt);
      setMessage({ kind: 'ok', text: `Backup ${r.method === 'shared' ? 'shared' : 'saved'}: ${r.workouts} workouts, ${r.sets} sets.` });
    } catch (e) {
      console.error('Gym App: backup failed', e);
      setMessage({ kind: 'error', text: 'The backup could not be saved. Nothing was changed.' });
    }
  };

  const exportCsv = async () => {
    const rows = await repo.setsCsvRows();
    if (rows.length === 0) return setMessage({ kind: 'error', text: 'There are no sets to export yet.' });
    download(new Blob([setsCsv(rows)], { type: 'text/csv;charset=utf-8' }), `gym-sets-${isoDateLocal(new Date())}.csv`);
    setMessage({ kind: 'ok', text: `Exported ${rows.length.toLocaleString('en-US')} sets as a spreadsheet file.` });
  };

  const [sampling, setSampling] = useState<{ weeks: number; caliWeeks?: number } | null>(null);
  const loadSample = async () => {
    if (!import.meta.env.DEV) return;
    const { loadSampleData } = await import('@/dev/loadSample');
    const n = await loadSampleData(db, repo, new Date(), sampling?.weeks, sampling?.caliWeeks);
    setSampling(null);
    setMessage({ kind: 'ok', text: `Sample data loaded: ${n} workouts, weigh-ins and marks from the sample history.` });
  };

  const photos = usePhotos();
  const photoInput = useRef<HTMLInputElement>(null);
  const [pendingPhotos, setPendingPhotos] = useState<{ photos: ProgressPhoto[]; skipped: number } | null>(null);

  const savePhotos = async () => {
    const all = await repo.listPhotos();
    if (all.length === 0) return setMessage({ kind: 'error', text: 'There are no photos to save yet.' });
    try {
      const { buildPhotoZip } = await import('@/data/photoZip');
      const zip = await buildPhotoZip(all, new Date().toISOString());
      const r = await shareOrDownload(new Blob([zip as BlobPart], { type: 'application/zip' }), `gym-photos-${isoDateLocal(new Date())}.zip`, 'application/zip', 'Gym App photos');
      if (r !== 'cancelled') setMessage({ kind: 'ok', text: `${r === 'shared' ? 'Shared' : 'Saved'} ${all.length} ${all.length === 1 ? 'photo' : 'photos'}. Keep the file somewhere private.` });
    } catch (e) {
      console.error('Gym App: saving photos failed', e);
      setMessage({ kind: 'error', text: 'The photos could not be saved. Nothing was changed.' });
    }
  };

  const choosePhotoZip = async (f: File | undefined) => {
    if (!f) return;
    const { readPhotoZip } = await import('@/data/photoZip');
    const r = readPhotoZip(new Uint8Array(await f.arrayBuffer()));
    if (!r.ok) return setMessage({ kind: 'error', text: r.error });
    if (r.photos.length === 0) return setMessage({ kind: 'error', text: 'There are no usable photos in that file.' });
    setMessage(null);
    setPendingPhotos({ photos: r.photos, skipped: r.skipped });
  };

  const rebuildStats = async () => {
    const count = await repo.rebuildAllStats();
    setMessage({ kind: 'ok', text: `Statistics rebuilt for ${count} ${count === 1 ? 'exercise entry' : 'exercise entries'}.` });
  };

  const chooseFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const check = validateBackup(JSON.parse(await f.text()));
      if (!check.ok) return setMessage({ kind: 'error', text: check.error });
      setMessage(null);
      setPending(check.data);
    } catch {
      setMessage({ kind: 'error', text: 'That file could not be read. Pick a backup made by this app.' });
    }
  };

  const askPersist = async () => {
    const ok = (await navigator.storage?.persist?.()) ?? false;
    setPersisted(ok);
    setMessage(ok ? { kind: 'ok', text: 'Done. The phone will not clear your data to free up space.' } : { kind: 'error', text: 'The browser said no. Installing the app to your home screen usually fixes this.' });
  };

  return (
    <div className="pb-6">
      <PageHeader title="Settings" />
      <div className="space-y-7 px-4 pt-5">
        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Appearance</h2>
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">
            {THEMES.map((t) => (
              <button key={t.id} role="radio" aria-checked={theme === t.id} onClick={() => setTheme(t.id)} className={`h-11 rounded-xl text-[14px] font-semibold ${theme === t.id ? 'bg-btn text-on-btn' : ''}`}>
                {t.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[13px] text-muted">Phone setting switches to dark in dim rooms and when your phone does.</p>
        </section>

        <TrainingModeSection />

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Workout</h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            <Toggle label="Reps in reserve" hint="After each set, show RIR 0 to 4+ chips. Optional to tap." on={settings.rirEnabled} onChange={(rirEnabled) => void repo.saveSettings({ rirEnabled })} />
            <Toggle label="Keep screen awake" hint="Stops the screen turning off during a workout, where your phone allows it." on={settings.keepAwake} onChange={(keepAwake) => void repo.saveSettings({ keepAwake })} />
          </div>
          <div className="mt-3 rounded-2xl bg-surface p-3">
            <NumberStepper
              label="Rest timer"
              hint="the logger says when rest is over"
              value={settings.restSeconds ?? REST_DEFAULT_SECONDS}
              step={REST_STEP_SECONDS}
              stepFn={(v, dir) => clampRest(v + dir * REST_STEP_SECONDS)}
              integer
              unit="s"
              max={300}
              onChange={(v) => void repo.saveSettings({ restSeconds: clampRest(v) })}
            />
            <p className="mt-1 text-[13px] text-muted">From 60 to 300 seconds. {Math.floor((settings.restSeconds ?? REST_DEFAULT_SECONDS) / 60)} min {(settings.restSeconds ?? REST_DEFAULT_SECONDS) % 60} s now.</p>
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Me</h2>
          <Link to="/settings/profile" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
            <span>
              <span className="block font-semibold">Me and my goal</span>
              <span className="block text-[13px] text-muted">Gain, lose or maintain: sets the body weight band.</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">My gym</h2>
          <Link to="/settings/gym" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
            <span>
              <span className="block font-semibold">Bar, plates and dumbbells</span>
              <span className="block text-[13px] text-muted">So targets and the + and − buttons use weights you can load.</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
        </section>

        <ExercisesSection />

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Muscle targets</h2>
          <Link to="/settings/targets" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
            <span>
              <span className="block font-semibold">Weekly sets per muscle</span>
              <span className="block text-[13px] text-muted">{Object.keys(settings.targetOverrides ?? {}).length > 0 ? `${Object.keys(settings.targetOverrides ?? {}).length} changed from the library.` : 'The library defaults. Change any of the 23.'}</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Count volume by what I feel</h2>
          <div className="overflow-hidden rounded-2xl bg-surface">
            <Toggle
              label="Use my own felt map"
              hint="Weekly sets follow where you marked each exercise as felt (strong 1 set, light ½), for exercises where you have edited at least 3 felt maps. Others keep the library's split."
              on={settings.countVolumeByFelt === true}
              onChange={(countVolumeByFelt) => void repo.saveSettings({ countVolumeByFelt }).then(() => repo.refreshSuggestions(['W1', 'W2', 'W3', 'W4', 'G1']))}
            />
          </div>
        </section>

        <CoachSettings />

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Your data</h2>
          <p className="mb-3 text-[14px] text-muted">
            Everything stays on this phone. Nothing is uploaded{' '}(the Coach, when you turn it on, sends only the text summary it shows you). Save a backup file now and then and keep it somewhere safe (Drive, email to yourself).
          </p>
          <div className="space-y-2">
            <button onClick={exportBackup} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-btn font-semibold text-on-btn"><IconDownload size={20} /> Save a backup</button>
            <button onClick={() => fileInput.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line font-semibold"><IconUpload size={20} /> Restore from a backup</button>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => { void chooseFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <button onClick={() => void exportCsv()} className="mt-2 h-12 w-full rounded-xl border border-line font-semibold">Export sets as CSV</button>
          <p className="mt-1 text-[13px] text-muted">One row per set, for a spreadsheet.</p>
          <button onClick={rebuildStats} className="mt-2 h-12 w-full rounded-xl border border-line font-semibold">Rebuild statistics</button>
          <p className="mt-1 text-[13px] text-muted">Works your records and trends out again from your workouts. Nothing you logged changes.</p>
          <p className="mt-2 text-[13px] text-muted">{lastBackup ?`Last backup: ${new Date(lastBackup).toLocaleString('en-IN')}` : 'No backup yet.'}</p>
          {message && <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-[14px] ${message.kind === 'ok' ? 'bg-ok/15' : 'bg-danger/15'}`}>{message.text}</p>}
        </section>

        {import.meta.env.DEV && (
          <section>
            <h2 className="mb-2 font-display text-[20px] font-bold">Developer</h2>
            <button onClick={() => setSampling({ weeks: 12 })} className="h-12 w-full rounded-xl border border-line font-semibold">Load sample data (dev only)</button>
            <button onClick={() => setSampling({ weeks: 214 })} className="mt-2 h-12 w-full rounded-xl border border-line font-semibold">Load 750 sessions (dev only)</button>
            <button onClick={() => setSampling({ weeks: 12, caliWeeks: 14 })} className="mt-2 h-12 w-full rounded-xl border border-line font-semibold">Load sample data with calisthenics (dev only)</button>
            <button onClick={() => setSampling({ weeks: 214, caliWeeks: 82 })} className="mt-2 h-12 w-full rounded-xl border border-line font-semibold">Load 750 gym and 250 calisthenics (dev only)</button>
            <p className="mt-1 text-[13px] text-muted">Fills the app with 12 weeks of made-up training so the Progress tabs have something to show. Only in the dev build.</p>
          </section>
        )}

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Photos</h2>
          <p className="mb-2 text-[14px] text-muted">
            {photos == null ? '' : photos.length === 0 ? 'No progress photos yet.' : `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} on this phone.`} Photos are not in the backup file above: they have their own backup.
          </p>
          <div className="rounded-2xl bg-surface p-3">
            <p className="mb-1.5 text-[15px] font-semibold">Remind me to take new photos every</p>
            <div role="radiogroup" aria-label="Photo reminder" className="grid grid-cols-3 gap-1 rounded-2xl bg-raised p-1">
              {PHOTO_INTERVAL_CHOICES.map((w) => (
                <button key={w} role="radio" aria-checked={(settings.photoIntervalWeeks ?? PHOTO_INTERVAL_DEFAULT) === w} onClick={() => void repo.saveSettings({ photoIntervalWeeks: w })} className={`h-12 rounded-xl text-[15px] font-semibold ${(settings.photoIntervalWeeks ?? PHOTO_INTERVAL_DEFAULT) === w ? 'bg-btn text-on-btn' : ''}`}>{w} weeks</button>
              ))}
            </div>
            <p className="mt-1.5 text-[13px] text-muted">A card on Home, never a notification.</p>
          </div>
          <div className="mt-2 space-y-2">
            <button onClick={() => void savePhotos()} className="h-12 w-full rounded-xl border border-line font-semibold">Save photos</button>
            <button onClick={() => photoInput.current?.click()} className="h-12 w-full rounded-xl border border-line font-semibold">Restore photos</button>
            <input ref={photoInput} type="file" accept=".zip,application/zip" hidden data-testid="photo-zip-input" onChange={(e) => { void choosePhotoZip(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Storage</h2>
          <div className="rounded-2xl bg-surface p-3 text-[14px]">
            <p>Protected from automatic clean-up: <strong>{persisted == null ? 'unknown' : persisted ? 'yes' : 'no'}</strong></p>
            {usage && <p className="text-muted">Used by this app: {usage}</p>}
            {persisted === false && <button onClick={askPersist} className="mt-2 h-12 rounded-lg border border-line px-3 font-semibold">Protect my data</button>}
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">About</h2>
          <p className="text-[14px] text-muted">Gym App version {__APP_VERSION__}</p>
          <p className="text-[14px] text-muted">Exercise library {SEED.seedVersion} · {SEED.exercises.length} exercises · {SEED.muscleRegions.length} muscle regions</p>
          <UpdateCard />
          <div className="mt-3 space-y-2 rounded-2xl bg-surface p-4 text-[14px]" data-testid="about-privacy">
            <p>Your data stays on this phone. There’s no account. Backups are files you save and keep.</p>
            <p>The app works offline. The only things that use the internet are the How to do it links and, if you have a passcode, the AI review.</p>
          </div>
          <h3 className="mb-1 mt-4 text-[15px] font-semibold">Safety</h3>
          <p className="rounded-2xl bg-surface p-4 text-[14px]" data-testid="about-safety">{CALI_SAFETY_TEXT}</p>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold text-danger">Danger zone</h2>
          <button onClick={() => { setTyped(''); setWiping(true); }} className="h-12 w-full rounded-xl border border-danger font-semibold text-danger">Delete everything: workouts, photos and settings</button>
        </section>
      </div>

      <ConfirmDialog
        open={!!pending}
        danger
        title="Replace everything with this backup?"
        confirmLabel="Replace"
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return;
          const res = await repo.importBackup(pending);
          setPending(null);
          setMessage(res.ok ? { kind: 'ok', text: `Restored ${backupCounts(pending).text}.` } : { kind: 'error', text: res.error });
        }}
      >
        {pending && (
          <>
            <strong data-testid="restore-counts">{backupCounts(pending).text}</strong>
            {pending.exportedAt ? `, saved ${new Date(pending.exportedAt).toLocaleDateString('en-IN')}` : ''}. What is on this phone now will be replaced. Your records and findings are worked out again afterwards.
          </>
        )}
      </ConfirmDialog>

      {import.meta.env.DEV && (
        <ConfirmDialog open={sampling !== null} danger title="Replace everything with sample data?" confirmLabel="Replace with sample data" onCancel={() => setSampling(null)} onConfirm={loadSample}>
          <p>This deletes the workouts, felt and pain marks and body weights on this phone and puts made-up ones in their place. Your exercises, notes and settings stay.{sampling?.caliWeeks ? ' The calisthenics sample also replaces your plans and equipment and turns on Both.' : ''}</p>
          <button onClick={exportBackup} className="mt-3 h-11 w-full rounded-xl border border-line font-semibold">Save a backup first</button>
        </ConfirmDialog>
      )}

      <ConfirmDialog
        open={pendingPhotos !== null}
        title="Restore these photos?"
        confirmLabel="Restore"
        onCancel={() => setPendingPhotos(null)}
        onConfirm={async () => {
          if (!pendingPhotos) return;
          const n = await repo.restorePhotos(pendingPhotos.photos);
          setMessage({ kind: 'ok', text: `Restored ${n} ${n === 1 ? 'photo' : 'photos'}${pendingPhotos.skipped > 0 ? `. ${pendingPhotos.skipped} could not be read and were left out` : ''}.` });
          setPendingPhotos(null);
        }}
      >
        {pendingPhotos && <><strong data-testid="restore-photo-count">{pendingPhotos.photos.length} {pendingPhotos.photos.length === 1 ? 'photo' : 'photos'}</strong> will be added to the ones on this phone. A photo with the same id is replaced. Your workouts do not change.</>}
      </ConfirmDialog>

      <ConfirmDialog
        open={wiping}
        danger
        title="Delete everything?"
        confirmLabel="Delete everything"
        confirmDisabled={typed.trim().toUpperCase() !== 'DELETE'}
        onCancel={() => setWiping(false)}
        onConfirm={async () => {
          if (typed.trim().toUpperCase() !== 'DELETE') return;
          await repo.wipe();
          setWiping(false);
          setLastBackup(undefined);
          setMessage({ kind: 'ok', text: 'Everything deleted, photos included. The exercise library is still here.' });
        }}
      >
        <p>This removes every workout, set, note, <strong>and every progress photo ({photos?.length ?? 0})</strong> on this phone. Save a backup, and save your photos, first if you might want them back.</p>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Type DELETE to confirm"
          aria-label="Type DELETE to confirm"
          className="mt-3 h-11 w-full rounded-xl border border-line bg-bg px-3 text-ink outline-none focus:border-ink"
        />
      </ConfirmDialog>
    </div>
  );
}

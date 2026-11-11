import { useEffect, useRef, useState } from 'react';
import { ExercisesSection } from '@/components/ExercisesSection';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconDownload, IconUpload } from '@/components/ui/Icons';
import { repo } from '@/data/repo';
import { SEED } from '@/data/seed';
import { useTheme } from '@/state/theme';
import { isoDateLocal } from '@/domain/time';
import { validateBackup, type BackupFile } from '@/domain/backup';
import type { ThemeChoice } from '@/types';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'Phone setting' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function SettingsScreen() {
  const { theme, setTheme } = useTheme();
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
      if (e.usage != null) setUsage(e.usage > 1_000_000 ? `${(e.usage / 1_000_000).toFixed(1)} MB` : `${Math.round(e.usage / 1000)} KB`);
    });
  }, []);

  const exportBackup = async () => {
    const file = await repo.exportBackup();
    const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-backup-${isoDateLocal(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    const saved = await repo.saveSettings({ lastBackupAt: file.exportedAt });
    setLastBackup(saved.lastBackupAt);
    setMessage({ kind: 'ok', text: `Backup saved: ${file.tables.sessions.length} workouts.` });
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

        <ExercisesSection />

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Your data</h2>
          <p className="mb-3 text-[14px] text-muted">
            Everything stays on this phone. Nothing is uploaded. Save a backup file now and then and keep it somewhere safe (Drive, email to yourself).
          </p>
          <div className="space-y-2">
            <button onClick={exportBackup} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-btn font-semibold text-on-btn"><IconDownload size={20} /> Save a backup</button>
            <button onClick={() => fileInput.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line font-semibold"><IconUpload size={20} /> Restore from a backup</button>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => { void chooseFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <p className="mt-2 text-[13px] text-muted">{lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString('en-IN')}` : 'No backup yet.'}</p>
          {message && <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-[14px] ${message.kind === 'ok' ? 'bg-ok/15' : 'bg-danger/15'}`}>{message.text}</p>}
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Storage</h2>
          <div className="rounded-2xl bg-surface p-3 text-[14px]">
            <p>Protected from automatic clean-up: <strong>{persisted == null ? 'unknown' : persisted ? 'yes' : 'no'}</strong></p>
            {usage && <p className="text-muted">Used by this app: {usage}</p>}
            {persisted === false && <button onClick={askPersist} className="mt-2 h-10 rounded-lg border border-line px-3 font-semibold">Protect my data</button>}
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">About</h2>
          <p className="text-[14px] text-muted">Exercise library {SEED.seedVersion} · {SEED.exercises.length} exercises · {SEED.muscleRegions.length} muscle regions</p>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold text-danger">Danger zone</h2>
          <button onClick={() => { setTyped(''); setWiping(true); }} className="h-12 w-full rounded-xl border border-danger font-semibold text-danger">Delete all my workouts</button>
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
          setMessage(res.ok ? { kind: 'ok', text: `Restored ${res.sessions} workouts.` } : { kind: 'error', text: res.error });
        }}
      >
        {pending && `This backup has ${pending.tables.sessions.length} workouts${pending.exportedAt ? ` and was saved ${new Date(pending.exportedAt).toLocaleDateString('en-IN')}` : ''}. What is on this phone now will be replaced.`}
      </ConfirmDialog>

      <ConfirmDialog
        open={wiping}
        danger
        title="Delete all workouts?"
        confirmLabel="Delete everything"
        confirmDisabled={typed.trim().toUpperCase() !== 'DELETE'}
        onCancel={() => setWiping(false)}
        onConfirm={async () => {
          if (typed.trim().toUpperCase() !== 'DELETE') return;
          await repo.wipe();
          setWiping(false);
          setLastBackup(undefined);
          setMessage({ kind: 'ok', text: 'All workouts deleted. The exercise library is still here.' });
        }}
      >
        <p>This removes every workout, set and note on this phone. Save a backup first if you might want them back.</p>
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

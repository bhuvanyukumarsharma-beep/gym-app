// "I already have a backup" on the welcome screen (calisthenics spec 3.2 step 1). The phone is empty, so nothing is replaced.
import { useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { repo } from '@/data/repo';
import { backupCounts, validateBackup, type BackupFile } from '@/domain/backup';

export function RestoreBackup({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<BackupFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (f: File | undefined) => {
    if (!f) return;
    try {
      const check = validateBackup(JSON.parse(await f.text()));
      setError(check.ok ? null : check.error);
      setFile(check.ok ? check.data : null);
    } catch {
      setError('That file could not be read. Pick a backup made by this app.');
    }
  };
  const restore = async () => {
    if (!file) return;
    const r = await repo.importBackup(file);
    setFile(null);
    if (!r.ok) return setError(r.error);
    await repo.cali.applyStartupMode(); // a backup from before calisthenics has no training mode
    await repo.cali.markWelcomeSeen();
    onDone();
  };
  return (
    <>
      <button onClick={() => input.current?.click()} className="mt-1 h-12 w-full text-[15px] font-semibold underline underline-offset-2">I already have a backup</button>
      <input ref={input} type="file" accept="application/json,.json" hidden data-testid="welcome-backup" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
      {error && <p role="alert" className="mt-1 rounded-xl bg-danger/15 px-3 py-2 text-[14px]">{error}</p>}
      <ConfirmDialog open={file !== null} title="Restore this backup?" confirmLabel="Restore" onCancel={() => setFile(null)} onConfirm={() => void restore()}>
        {file && <><strong>{backupCounts(file).text}</strong>{file.exportedAt ? `, saved ${new Date(file.exportedAt).toLocaleDateString('en-IN')}` : ''}.</>}
      </ConfirmDialog>
    </>
  );
}

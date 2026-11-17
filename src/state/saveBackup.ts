import { repo } from '@/data/repo';
import { isoDateLocal } from '@/domain/time';

export type BackupResult = { method: 'shared' | 'downloaded'; workouts: number; sets: number } | { method: 'cancelled' };

/**
 * Hands a file to you: on a phone through the share sheet (Drive, email, Files) where it supports files, anywhere else as a download.
 * Closing the share sheet returns 'cancelled'.
 */
export async function shareOrDownload(blob: Blob, name: string, type: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    const shareable = typeof File !== 'undefined' ? new File([blob], name, { type }) : null;
    // The share sheet is for phones; on a computer a plain download is what you want.
    const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (phone && shareable && nav.canShare?.({ files: [shareable] }) && nav.share) {
      await nav.share({ files: [shareable], title });
      return 'shared';
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'; // you closed the share sheet
    // sharing failed for another reason: fall back to a download below
  }
  download(blob, name);
  return 'downloaded';
}

/**
 * Saves a backup file. `lastBackupAt` is updated only when a file was really saved.
 */
export async function saveBackupFile(now = new Date()): Promise<BackupResult> {
  const file = await repo.exportBackup(now);
  const name = `gym-backup-${isoDateLocal(now)}.json`;
  const method = await shareOrDownload(new Blob([JSON.stringify(file)], { type: 'application/json' }), name, 'application/json', 'Gym App backup');
  if (method === 'cancelled') return { method };
  await repo.saveSettings({ lastBackupAt: file.exportedAt });
  return { method, workouts: file.tables.sessions.length, sets: file.tables.sets.length };
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

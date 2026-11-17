// The photo backup: a zip with the photos as .jpg files and a small index.json. Loaded only when you save or restore photos.
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { PHOTO_ZIP_APP, PHOTO_ZIP_VERSION, parsePhotoIndex, type PhotoIndex } from '@/domain/photos';
import type { ProgressPhoto } from '@/types';

/** The most a photo inside a zip may weigh when restoring. A phone photo resized to 1280 px is far below this. */
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

/** Photos (already JPEG) are stored in the zip without compression: it would not make them smaller and costs time. */
export async function buildPhotoZip(photos: readonly ProgressPhoto[], exportedAt: string): Promise<Uint8Array> {
  const files: Record<string, [Uint8Array, { level: 0 }] | Uint8Array> = {};
  const index: PhotoIndex = { app: PHOTO_ZIP_APP, version: PHOTO_ZIP_VERSION, exportedAt, photos: [] };
  for (const p of photos) {
    const file = `photos/${p.id}.jpg`;
    files[file] = [new Uint8Array(await p.blob.arrayBuffer()), { level: 0 }];
    index.photos.push({ id: p.id, date: p.date, pose: p.pose, bodyweightKg: p.bodyweightKg, note: p.note, file });
  }
  files['index.json'] = strToU8(JSON.stringify(index));
  return zipSync(files);
}

export type PhotoZipResult = { ok: true; photos: ProgressPhoto[]; skipped: number } | { ok: false; error: string };

/** Reads a photo zip. Anything that is not a usable photo is skipped and counted; nothing else in the file is trusted. */
export function readPhotoZip(bytes: Uint8Array): PhotoZipResult {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: (f) => f.name === 'index.json' || (f.name.startsWith('photos/') && f.originalSize <= MAX_PHOTO_BYTES) });
  } catch {
    return { ok: false, error: 'That file could not be read. Pick a photo backup made by this app.' };
  }
  const raw = entries['index.json'];
  if (!raw) return { ok: false, error: 'This zip has no photo list (index.json). It was not made by this app.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(raw));
  } catch {
    return { ok: false, error: 'The photo list in this zip is damaged.' };
  }
  const idx = parsePhotoIndex(parsed);
  if (!idx.ok) return idx;
  const photos: ProgressPhoto[] = [];
  let skipped = idx.skipped;
  for (const p of idx.index.photos) {
    const data = entries[p.file];
    if (!data || data.length < 4) {
      skipped++;
      continue;
    }
    photos.push({ id: p.id, date: p.date, pose: p.pose, blob: new Blob([data as BlobPart], { type: 'image/jpeg' }), bodyweightKg: p.bodyweightKg, note: p.note });
  }
  return { ok: true, photos, skipped };
}

// Progress photos: sizes, the reminder, the timeline and the compare pairing. Pure; the canvas work is in state/photoImage.ts.
import { daysBetween } from './chart';
import type { IsoDate } from '@/types';

export type Pose = 'front' | 'side' | 'back';
export const POSES: Pose[] = ['front', 'side', 'back'];
export const POSE_LABEL: Record<Pose, string> = { front: 'Front', side: 'Side', back: 'Back' };

/** Photos are saved with their long edge at most this many pixels, as JPEG at this quality (about 150 to 300 KB each). */
export const PHOTO_LONG_EDGE = 1280;
export const PHOTO_QUALITY = 0.8;

/** The reminder interval choices in Settings (weeks) and the default. */
export const PHOTO_INTERVAL_CHOICES = [2, 3, 4] as const;
export const PHOTO_INTERVAL_DEFAULT = 4;

export interface PhotoMeta {
  id: string;
  date: IsoDate;
  pose: Pose;
  bodyweightKg?: number;
  note?: string;
}

/** The size to draw a photo at: scaled down so the long edge is at most `max`, never scaled up. */
export function fitWithin(width: number, height: number, max = PHOTO_LONG_EDGE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max || long <= 0) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const k = max / long;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/**
 * Is it time for another set of photos? Not before the first set (the Photos tab explains the feature; the app does not nag
 * someone who has not started). Due when the last set is `weeks` or more weeks old.
 */
export function photoReminderDue(lastPhotoDate: IsoDate | null, today: IsoDate, weeks: number): { due: boolean; weeksSince: number | null } {
  if (!lastPhotoDate) return { due: false, weeksSince: null };
  const days = daysBetween(lastPhotoDate, today);
  return { due: days >= weeks * 7, weeksSince: Math.max(0, Math.floor(days / 7)) };
}

export interface PhotoSet<T extends PhotoMeta> {
  date: IsoDate;
  photos: Partial<Record<Pose, T>>;
  bodyweightKg?: number;
}

/** One entry per date, newest first, with each pose's photo and the body weight saved with them. */
export function photoSets<T extends PhotoMeta>(photos: readonly T[]): PhotoSet<T>[] {
  const byDate = new Map<IsoDate, PhotoSet<T>>();
  for (const p of photos) {
    const set = byDate.get(p.date) ?? { date: p.date, photos: {} };
    set.photos[p.pose] = p;
    if (p.bodyweightKg != null && set.bodyweightKg == null) set.bodyweightKg = p.bodyweightKg;
    byDate.set(p.date, set);
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export interface ComparePair<T extends PhotoMeta> {
  pose: Pose;
  /** The earlier photo, then the later one. */
  before: T;
  after: T;
  days: number;
  /** Later minus earlier, when both have a body weight. */
  weightDiffKg: number | null;
}

/** Two photos of the same pose from two different dates, earlier first. Null when either is missing or the dates are the same. */
export function comparePair<T extends PhotoMeta>(photos: readonly T[], dateA: IsoDate, dateB: IsoDate, pose: Pose): ComparePair<T> | null {
  if (dateA === dateB) return null;
  const [d1, d2] = dateA < dateB ? [dateA, dateB] : [dateB, dateA];
  const before = photos.find((p) => p.date === d1 && p.pose === pose);
  const after = photos.find((p) => p.date === d2 && p.pose === pose);
  if (!before || !after) return null;
  const diff = before.bodyweightKg != null && after.bodyweightKg != null ? Math.round((after.bodyweightKg - before.bodyweightKg) * 10) / 10 : null;
  return { pose, before, after, days: daysBetween(d1, d2), weightDiffKg: diff };
}

/** The dates that have a photo of this pose, newest first: what the compare pickers offer. */
export const datesWithPose = (photos: readonly PhotoMeta[], pose: Pose): IsoDate[] =>
  [...new Set(photos.filter((p) => p.pose === pose).map((p) => p.date))].sort().reverse();

// ---------- the zip index ----------

export const PHOTO_ZIP_APP = 'gym-app-photos';
export const PHOTO_ZIP_VERSION = 1;

export interface PhotoIndexEntry extends PhotoMeta {
  /** The file name inside the zip. */
  file: string;
}

export interface PhotoIndex {
  app: typeof PHOTO_ZIP_APP;
  version: number;
  exportedAt: string;
  photos: PhotoIndexEntry[];
}

const isDate = (s: unknown): s is IsoDate => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Checks the small JSON index inside a photo zip. Entries that are not usable are skipped, and counted. */
export function parsePhotoIndex(raw: unknown): { ok: true; index: PhotoIndex; skipped: number } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'This file is not a photo backup.' };
  const r = raw as Partial<PhotoIndex>;
  if (r.app !== PHOTO_ZIP_APP) return { ok: false, error: 'This file was not made by this app.' };
  if (typeof r.version !== 'number' || r.version > PHOTO_ZIP_VERSION) return { ok: false, error: 'This photo backup is from a newer version of the app. Update the app first.' };
  if (!Array.isArray(r.photos)) return { ok: false, error: 'The photo backup has no list of photos.' };
  const photos: PhotoIndexEntry[] = [];
  let skipped = 0;
  for (const p of r.photos as Partial<PhotoIndexEntry>[]) {
    if (!p || typeof p.id !== 'string' || !isDate(p.date) || !POSES.includes(p.pose as Pose) || typeof p.file !== 'string' || p.file.includes('..') || p.file.startsWith('/')) {
      skipped++;
      continue;
    }
    photos.push({ id: p.id, date: p.date, pose: p.pose as Pose, file: p.file, bodyweightKg: typeof p.bodyweightKg === 'number' ? p.bodyweightKg : undefined, note: typeof p.note === 'string' ? p.note : undefined });
  }
  return { ok: true, index: { app: PHOTO_ZIP_APP, version: r.version, exportedAt: typeof r.exportedAt === 'string' ? r.exportedAt : '', photos }, skipped };
}

// The sets.csv export: one row per logged set, for spreadsheets.
import type { IsoDate } from '@/types';

export interface CsvSet {
  date: IsoDate;
  day: string;
  exercise: string;
  set: number;
  type: string;
  side?: string;
  weightKg: number | null;
  reps: number | null;
  seconds?: number | null;
  metres?: number | null;
  rir?: number | null;
  note?: string;
  // ---- calisthenics columns (calisthenics spec 18.7), appended so older spreadsheets still line up ----
  /** 'gym' or 'cali'. */
  mode?: string;
  /** The calisthenics focus: push, skill, test, gtg… */
  focus?: string;
  ladder?: string;
  /** Added weight on a bodyweight calisthenics exercise. */
  addedKg?: number | null;
  /** The band's name. */
  band?: string;
  formBroke?: boolean;
  gtg?: boolean;
  /** straight, pairs, circuit, emom, amrap or tabata. */
  format?: string;
}

export const CSV_HEADER = [
  'date', 'day', 'exercise', 'set', 'type', 'side', 'weight_kg', 'reps', 'seconds', 'metres', 'rir', 'note',
  'mode', 'focus', 'ladder', 'added_kg', 'band', 'form_broke', 'gtg', 'format',
] as const;

const yes = (b: boolean | undefined) => (b ? 'yes' : '');

/**
 * One CSV field: quoted when it holds a comma, a quote, a line break or edge spaces (quotes doubled). Text that a spreadsheet
 * would run as a formula (starts with = + - or @) gets a leading apostrophe so it stays text.
 */
export function csvField(value: string | number | null | undefined, opts: { text?: boolean } = {}): string {
  if (value == null) return '';
  let s = String(value);
  if (opts.text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The whole file. Lines end with CRLF (what spreadsheets expect) and it starts with a byte order mark so accents read correctly. */
export function setsCsv(rows: readonly CsvSet[]): string {
  const lines: string[] = [CSV_HEADER.join(',')];
  for (const r of rows) {
    lines.push(
      [
        csvField(r.date),
        csvField(r.day, { text: true }),
        csvField(r.exercise, { text: true }),
        csvField(r.set),
        csvField(r.type, { text: true }),
        csvField(r.side, { text: true }),
        csvField(r.weightKg),
        csvField(r.reps),
        csvField(r.seconds),
        csvField(r.metres),
        csvField(r.rir),
        csvField(r.note, { text: true }),
        csvField(r.mode, { text: true }),
        csvField(r.focus, { text: true }),
        csvField(r.ladder, { text: true }),
        csvField(r.addedKg),
        csvField(r.band, { text: true }),
        csvField(yes(r.formBroke)),
        csvField(yes(r.gtg)),
        csvField(r.format, { text: true }),
      ].join(','),
    );
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

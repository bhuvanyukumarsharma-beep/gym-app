import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// These build whole databases in fake IndexedDB: well inside 5 s alone, but over it when several suites run at once (C8).
vi.setConfig({ testTimeout: 20_000 });
import { GymDB } from '@/data/db';
import { buildPhotoZip, readPhotoZip } from '@/data/photoZip';
import { createRepo, type Repo } from '@/data/repo';
import { SEED } from '@/data/seed';
import { loadSampleData } from '@/dev/loadSample';
import { prBadge } from '@/domain/format';
import { photoSets } from '@/domain/photos';
import { buildRecordCards } from '@/domain/records';
import { buildMonthlyRecap } from '@/domain/recap';
import { round1 } from './helpers';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`m8-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, day: number, month = 10) => new Date(2026, month, day, h, 0);
const jpeg = (size = 2000, fill = 7) => new Blob([new Uint8Array(size).fill(fill)], { type: 'image/jpeg' });
const photosOf = (r: ReturnType<typeof readPhotoZip>) => {
  if (!r.ok) throw new Error(r.error);
  return r.photos;
};
const readBlob = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('database version 2', () => {
  /** The version 1 schema, exactly as it shipped before M8. */
  class V1 extends Dexie {
    constructor(name: string) {
      super(name);
      this.version(1).stores({
        exercises: 'id, day, equipment, hidden',
        exerciseNotes: 'exerciseId',
        sessions: 'id, startedAt, status, day',
        entries: 'id, sessionId, exerciseId, date, [exerciseId+date]',
        sets: 'id, entryId',
        felt: '[entryId+muscleId], entryId',
        pain: 'id, sessionId, entryId, locationId, createdAt',
        bodyLogs: 'id, date',
        entryStats: 'entryId, exerciseId, date, [exerciseId+date]',
        suggestions: 'id, ruleId, targetId, priority, fingerprint',
        kv: 'key',
      });
    }
  }

  it('upgrading a populated version 1 database keeps every row in every table and adds an empty photos table', async () => {
    const name = `upgrade-${++n}`;
    const old = new V1(name);
    const rows = {
      exercises: SEED.exercises.slice(0, 5).map((e) => ({ ...e, hidden: false })),
      exerciseNotes: [{ exerciseId: 'barbell_bench_press', machineNote: 'seat 4', formNote: 'elbows in', stackStepKg: 2.5, updatedAt: '2026-11-01T10:00:00+05:30' }],
      sessions: [{ id: 's1', day: 'push', startedAt: '2026-11-02T18:00:00+05:30', endedAt: '2026-11-02T19:00:00+05:30', status: 'finished', isDeload: false }],
      entries: [{ id: 'e1', sessionId: 's1', exerciseId: 'barbell_bench_press', order: 0, date: '2026-11-02' }],
      sets: [{ id: 'x1', entryId: 'e1', order: 0, type: 'working', typeSource: 'auto', weightKg: 60, reps: 10, completedAt: '2026-11-02T18:10:00+05:30' }],
      felt: [{ entryId: 'e1', muscleId: 'chest_lower', level: 2, source: 'edited' }],
      pain: [{ id: 'p1', sessionId: 's1', entryId: 'e1', kind: 'joint', locationId: 'knee', side: 'l', severity: 2, createdAt: '2026-11-02T18:30:00+05:30' }],
      bodyLogs: [{ id: 'b1', date: '2026-11-02', weightKg: 74.2, waistCm: 82 }],
      entryStats: [{ entryId: 'e1', exerciseId: 'barbell_bench_press', date: '2026-11-02', workingSets: 1, topLoadKg: 60, bestE1rm: 80, volumeKg: 600, bestReps: 10, repsBySet: [10], bestRepsByLoad: { '60': 10 }, prFlags: [] }],
      suggestions: [{ id: 'P2:barbell_bench_press', ruleId: 'P2', targetId: 'barbell_bench_press', priority: 2, fingerprint: 'f', message: 'm', why: [], createdAt: '2026-11-02T19:00:00+05:30' }],
      kv: [{ key: 'settings', value: { theme: 'dark', rirEnabled: true } }, { key: 'profile', value: { goal: 'gain', goalSetOn: '2026-11-01' } }, { key: 'gym', value: { barKg: 15 } }],
    };
    for (const [table, data] of Object.entries(rows)) await old.table(table).bulkPut(data);
    old.close();

    const upgraded = new GymDB(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(3); // C0 added version 3 (plans) on top
    for (const [table, data] of Object.entries(rows)) expect(await upgraded.table(table).toArray(), table).toEqual(expect.arrayContaining(data as never[]));
    for (const [table, data] of Object.entries(rows)) expect(await upgraded.table(table).count(), table).toBe(data.length);
    expect(await upgraded.progressPhotos.count()).toBe(0);
    const repo2 = createRepo(upgraded);
    const added = await repo2.addPhotos({ date: '2026-11-02', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12));
    expect(added.ok).toBe(true);
    expect(await upgraded.progressPhotos.count()).toBe(1);
    // the old data still works through the repo
    expect((await repo2.getProfile())?.goal).toBe('gain');
    expect((await repo2.getGym()).barKg).toBe(15);
    upgraded.close();
  });

  it('a brand new database starts at the latest version with the photos table', () => {
    expect(db.verno).toBe(3);
    expect(db.progressPhotos.schema.primKey.name).toBe('id');
    expect(db.progressPhotos.schema.indexes.map((i) => i.name).sort()).toEqual(['date', 'pose']);
  });
});

describe('progress photos', () => {
  it('saves a set of photos for a date and lists them newest first, with the weight saved with them', async () => {
    const a = await repo.addPhotos({ date: '2026-10-01', bodyweightKg: 78.46, note: ' first ', photos: [{ pose: 'front', blob: jpeg() }, { pose: 'side', blob: jpeg() }] }, at(12, 12));
    expect(a.ok).toBe(true);
    await repo.addPhotos({ date: '2026-11-01', photos: [{ pose: 'front', blob: jpeg() }, { pose: 'back', blob: jpeg() }] }, at(12, 12));
    const list = await repo.listPhotos();
    expect(list.map((p) => `${p.date} ${p.pose}`)).toEqual(['2026-11-01 back', '2026-11-01 front', '2026-10-01 front', '2026-10-01 side']);
    expect(list[2]).toMatchObject({ bodyweightKg: 78.5, note: 'first' });
    expect(photoSets(list).map((s) => s.date)).toEqual(['2026-11-01', '2026-10-01']);
    expect(await repo.lastPhotoDate()).toBe('2026-11-01');
  });
  it('a second photo of the same pose on the same day replaces the first', async () => {
    await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg(100, 1) }] }, at(12, 12));
    await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg(200, 2) }] }, at(12, 12));
    const list = await repo.listPhotos();
    expect(list).toHaveLength(1);
    expect(list[0].blob.size).toBe(200);
  });
  it('refuses a future date, a nonsense date, and an empty set', async () => {
    expect(await repo.addPhotos({ date: '2026-11-13', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12))).toMatchObject({ ok: false, error: expect.stringContaining('future') });
    expect(await repo.addPhotos({ date: 'yesterday', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12))).toMatchObject({ ok: false });
    expect(await repo.addPhotos({ date: '2026-11-01', photos: [] }, at(12, 12))).toMatchObject({ ok: false });
    expect(await repo.addPhotos({ date: '2026-11-01', photos: [{ pose: 'front', blob: new Blob([]) }] }, at(12, 12))).toMatchObject({ ok: false });
    expect(await repo.listPhotos()).toEqual([]);
  });
  it('deletes one photo or a whole date', async () => {
    const r = await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg() }, { pose: 'side', blob: jpeg() }] }, at(12, 12));
    await repo.deletePhoto((r as { ids: string[] }).ids[0]);
    expect(await repo.listPhotos()).toHaveLength(1);
    expect(await repo.deletePhotoSet('2026-10-01')).toBe(1);
    expect(await repo.lastPhotoDate()).toBeNull();
  });
});

describe('photos and backups', () => {
  it('are never part of the JSON backup', async () => {
    await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12));
    const file = await repo.exportBackup();
    expect(Object.keys(file.tables)).not.toContain('progressPhotos');
    expect(JSON.stringify(file)).not.toContain('progressPhotos');
    expect(JSON.stringify(file)).not.toContain('2026-10-01T');
  });
  it('a restore from the JSON backup leaves the photos alone', async () => {
    await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12));
    const file = await repo.exportBackup();
    expect((await repo.importBackup(file)).ok).toBe(true);
    expect(await repo.listPhotos()).toHaveLength(1);
  });
  it('Delete everything deletes the photos too', async () => {
    await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12));
    await repo.wipe();
    expect(await db.progressPhotos.count()).toBe(0);
  });
  it('the photo zip round-trips the pictures byte for byte, with dates, poses, weights and notes', async () => {
    await repo.addPhotos({ date: '2026-10-01', bodyweightKg: 78, note: 'a, "quoted" note', photos: [{ pose: 'front', blob: jpeg(3000, 5) }, { pose: 'side', blob: jpeg(1500, 9) }] }, at(12, 12));
    await repo.addPhotos({ date: '2026-11-01', photos: [{ pose: 'front', blob: jpeg(2500, 3) }] }, at(12, 12));
    const before = await repo.listPhotos();
    const zip = await buildPhotoZip(before, '2026-11-12T10:00:00+05:30');
    expect(zip.length).toBeGreaterThan(7000);
    await repo.wipe();
    expect(await repo.listPhotos()).toEqual([]);
    const read = readPhotoZip(zip);
    expect(read.ok && read.skipped).toBe(0);
    expect(await repo.restorePhotos(photosOf(read))).toBe(3);
    const after = await repo.listPhotos();
    expect(after.map((p) => ({ id: p.id, date: p.date, pose: p.pose, bodyweightKg: p.bodyweightKg, note: p.note }))).toEqual(before.map((p) => ({ id: p.id, date: p.date, pose: p.pose, bodyweightKg: p.bodyweightKg, note: p.note })));
    for (let i = 0; i < before.length; i++) expect(await readBlob(after[i].blob)).toEqual(await readBlob(before[i].blob));
  });
  it('a restore of the photo zip does not touch workouts, and an unrelated zip is refused', async () => {
    await repo.saveBodyWeight(70, at(8, 12));
    await repo.addPhotos({ date: '2026-10-01', photos: [{ pose: 'front', blob: jpeg() }] }, at(12, 12));
    const zip = await buildPhotoZip(await repo.listPhotos(), '2026-11-12T10:00:00+05:30');
    await repo.restorePhotos(photosOf(readPhotoZip(zip)));
    expect(await db.bodyLogs.count()).toBe(1);
    expect(readPhotoZip(new Uint8Array([1, 2, 3, 4, 5]))).toMatchObject({ ok: false });
    const { zipSync, strToU8 } = await import('fflate');
    expect(readPhotoZip(zipSync({ 'hello.txt': strToU8('hi') }))).toMatchObject({ ok: false, error: expect.stringContaining('index.json') });
    expect(readPhotoZip(zipSync({ 'index.json': strToU8('{nope') }))).toMatchObject({ ok: false });
  });
  it('a zip entry that points at a missing file, or climbs out of the folder, is skipped and counted', async () => {
    const { zipSync, strToU8 } = await import('fflate');
    const index = { app: 'gym-app-photos', version: 1, exportedAt: '', photos: [
      { id: 'ok', date: '2026-10-01', pose: 'front', file: 'photos/ok.jpg' },
      { id: 'gone', date: '2026-10-01', pose: 'side', file: 'photos/gone.jpg' },
      { id: 'evil', date: '2026-10-01', pose: 'back', file: '../../evil.jpg' },
    ] };
    const read = readPhotoZip(zipSync({ 'index.json': strToU8(JSON.stringify(index)), 'photos/ok.jpg': new Uint8Array([255, 216, 255, 224, 1, 2]) }));
    expect(read).toMatchObject({ ok: true, skipped: 2 });
    expect(read.ok && read.photos.map((p) => p.id)).toEqual(['ok']);
  });
});

describe('the PR wall and the recap against the real data', () => {
  it('on the sample data the wall agrees with the summary badges: the newest flagged workout is the record, and New means flagged in the last 14 days', async () => {
    await loadSampleData(db, repo, at(12, 12));
    const today = '2026-11-12';
    const inputs = await repo.progressInputs();
    const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
    const cards = buildRecordCards(inputs.stats, exById, today);
    expect(cards.length).toBeGreaterThan(10);
    let checked = 0;
    for (const c of cards) {
      const stats = inputs.stats.filter((s) => s.exerciseId === c.exerciseId).sort((a, b) => (a.date < b.date ? -1 : 1));
      const e1 = stats.filter((s) => s.prFlags.includes('e1rm'));
      if (e1.length > 0) {
        const last = e1[e1.length - 1];
        expect(c.e1rm, c.exerciseId).toEqual({ kg: round1(last.bestE1rm as number), date: last.date });
        checked++;
      }
      const w = stats.filter((s) => s.prFlags.includes('weight'));
      if (w.length > 0) expect(c.heaviest, c.exerciseId).toEqual({ kg: w[w.length - 1].topLoadKg, date: w[w.length - 1].date });
      expect(c.isNew).toBe(stats.some((s) => s.prFlags.length > 0 && (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${s.date}T00:00:00Z`)) / 86_400_000 <= 14));
      for (const s of stats) expect(prBadge(s) !== null).toBe(s.prFlags.length > 0);
    }
    expect(checked).toBeGreaterThan(5);
    // sorted: newest record first
    for (let i = 1; i < cards.length; i++) expect(cards[i - 1].latestRecord >= cards[i].latestRecord).toBe(true);
  });
  it('the recap counts the same flagged workouts, and the PR wall, recap and stats are rebuilt after a restore', async () => {
    await loadSampleData(db, repo, at(12, 12));
    const a = await repo.progressInputs();
    const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
    const recap = buildMonthlyRecap({ stats: a.stats, sessions: a.sessions, exById }, '2026-10');
    expect(recap.newRecords).toBe(new Set(a.stats.filter((s) => s.date.startsWith('2026-10') && s.prFlags.length > 0).map((s) => s.entryId)).size);
    expect(recap.totals.workouts).toBe(a.sessions.filter((s) => s.date.startsWith('2026-10')).length);
    const cards = buildRecordCards(a.stats, exById, '2026-11-12');
    const file = await repo.exportBackup();
    await repo.wipe();
    await repo.importBackup(JSON.parse(JSON.stringify(file)));
    const b = await repo.progressInputs();
    expect(buildRecordCards(b.stats, exById, '2026-11-12')).toEqual(cards);
    expect(buildMonthlyRecap({ stats: b.stats, sessions: b.sessions, exById }, '2026-10')).toEqual(recap);
  });
});

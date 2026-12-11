import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { buildCoachPayload } from '@/domain/coach';
import { validatePayload } from '@/domain/coachSchema';
import { runReview } from '@/state/coach';
import type { ReviewResult } from '@/data/coachClient';
import { VALID_REPLY } from './fixtures/coach';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`coach-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (day: number, h = 18) => new Date(2026, 10, day, h, 0);

/** One finished workout of bench press (and a set note that must never be sent). */
async function workout(day: number, kg = 60) {
  const sid = await repo.startSession('push', ['barbell_bench_press'], at(day));
  const [entry] = await db.entries.where('sessionId').equals(sid).toArray();
  for (let i = 0; i < 3; i++) await repo.logSet(entry.id, { weightKg: kg, reps: 10, note: 'NOTE-NEVER-SENT' }, at(day, 18));
  await repo.finishSession(sid, at(day, 19));
  return { sid, entryId: entry.id };
}

describe('coach storage', () => {
  it('starts off, with no passcode and no reviews', async () => {
    expect(await repo.getCoachState()).toEqual({ enabled: false, passcode: '', latest: null, history: [] });
  });

  it('turns on and off, and saves or clears the passcode', async () => {
    await repo.setCoachEnabled(true);
    await repo.setCoachPasscode('  open sesame ');
    expect(await repo.getCoachState()).toMatchObject({ enabled: true, passcode: 'open sesame' });
    await repo.setCoachPasscode('');
    await repo.setCoachEnabled(false);
    expect(await repo.getCoachState()).toMatchObject({ enabled: false, passcode: '' });
  });

  it('saves today\'s review into the cache and the history; clearing removes both', async () => {
    await repo.saveCoachResult({ today: '2026-11-18', payloadHash: 'h1', reply: VALID_REPLY }, at(18));
    const s = await repo.getCoachState();
    expect(s.latest).toMatchObject({ date: '2026-11-18', payloadHash: 'h1', refreshes: 0 });
    expect(await repo.getCoachHistory()).toEqual([{ date: '2026-11-18', reply: VALID_REPLY }]);
    await repo.clearCoachData();
    expect(await repo.getCoachState()).toMatchObject({ latest: null, history: [] });
  });

  it('keeps the passcode out of the backup; the history round-trips through export, wipe and import', async () => {
    await repo.setCoachEnabled(true);
    await repo.setCoachPasscode('SECRET-PASS');
    await repo.saveCoachResult({ today: '2026-11-17', payloadHash: 'h1', reply: VALID_REPLY }, at(17));
    const file = await repo.exportBackup(at(18));
    const text = JSON.stringify(file);
    expect(text).not.toContain('SECRET-PASS');
    expect(text).not.toContain('coach.passcode');
    expect(text).not.toContain('coach.latest');
    expect(text).toContain('coach.history');

    await repo.wipe();
    expect(await repo.getCoachState()).toEqual({ enabled: false, passcode: '', latest: null, history: [] });
    await repo.setCoachPasscode('THIS-PHONE');
    const res = await repo.importBackup(JSON.parse(text));
    expect(res.ok).toBe(true);
    const s = await repo.getCoachState();
    expect(s.enabled).toBe(true);
    expect(s.history).toEqual([{ date: '2026-11-17', reply: VALID_REPLY }]);
    expect(s.passcode).toBe('THIS-PHONE'); // the phone keeps its own passcode
  });

  it('never takes a passcode from a backup file', async () => {
    const file = await repo.exportBackup(at(18));
    file.tables.kv.push({ key: 'coach.passcode', value: 'FROM-FILE' });
    await repo.importBackup(file);
    expect((await repo.getCoachState()).passcode).toBe('');
  });

  it('builds a valid payload from stored workouts, without set notes', async () => {
    for (const d of [10, 12, 16]) await workout(d);
    const p = buildCoachPayload(await repo.coachPayloadInputs(), '2026-11-18');
    expect(validatePayload(p).ok).toBe(true);
    expect(p.limits.sessionsInLast28Days).toBe(3);
    expect(p.lastSession?.exercises[0].sets).toHaveLength(3);
    expect(JSON.stringify(p)).not.toContain('NOTE-NEVER-SENT');
  });

  it('never reads the photos table for the payload', async () => {
    for (const d of [10, 12, 16]) await workout(d);
    await repo.addPhotos({ date: '2026-11-16', note: 'PHOTO-NOTE-X', bodyweightKg: 99.9, photos: [{ pose: 'front', blob: new Blob([new Uint8Array(500).fill(9)], { type: 'image/jpeg' }) }] }, at(18));
    const spy = vi.spyOn(db.progressPhotos, 'toArray');
    const inputs = await repo.coachPayloadInputs();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    const text = JSON.stringify(buildCoachPayload(inputs, '2026-11-18'));
    for (const marker of ['PHOTO-NOTE-X', '99.9', '"front"']) expect(text).not.toContain(marker);
  });
});

describe('runReview', () => {
  const ok = (): ReviewResult => ({ ok: true, reply: VALID_REPLY });

  async function ready() {
    for (const d of [10, 12, 16]) await workout(d);
    await repo.setCoachEnabled(true);
    await repo.setCoachPasscode('pass');
  }

  it('does nothing and sends nothing while the Coach is off', async () => {
    for (const d of [10, 12, 16]) await workout(d);
    const send = vi.fn(async () => ok());
    expect(await runReview({ repo, send, now: at(18), mode: 'get' })).toEqual({ kind: 'off' });
    expect(send).not.toHaveBeenCalled();
  });

  it('asks for a passcode before the first request', async () => {
    for (const d of [10, 12, 16]) await workout(d);
    await repo.setCoachEnabled(true);
    const send = vi.fn(async () => ok());
    expect((await runReview({ repo, send, now: at(18), mode: 'get' })).kind).toBe('no_passcode');
    expect(send).not.toHaveBeenCalled();
  });

  it('with fewer than 3 workouts in 28 days it does not call the server', async () => {
    await workout(16);
    await repo.setCoachEnabled(true);
    await repo.setCoachPasscode('pass');
    const send = vi.fn(async () => ok());
    expect((await runReview({ repo, send, now: at(18), mode: 'get' })).kind).toBe('thin');
    expect(send).not.toHaveBeenCalled();
  });

  it('calls once, then returns the cached review for the rest of the day without calling', async () => {
    await ready();
    const send = vi.fn(async (_p: unknown, _code: string) => ok());
    expect((await runReview({ repo, send, now: at(18, 8), mode: 'get' })).kind).toBe('fresh');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).toBe('pass');
    const again = await runReview({ repo, send, now: at(18, 20), mode: 'get' });
    expect(again.kind).toBe('cached');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('allows one refresh a day, then refuses; a new day allows a new call', async () => {
    await ready();
    const send = vi.fn(async () => ok());
    await runReview({ repo, send, now: at(18, 8), mode: 'get' });
    expect((await runReview({ repo, send, now: at(18, 9), mode: 'refresh' })).kind).toBe('fresh');
    expect((await runReview({ repo, send, now: at(18, 10), mode: 'refresh' })).kind).toBe('refresh_used');
    expect(send).toHaveBeenCalledTimes(2);
    expect((await runReview({ repo, send, now: at(19, 8), mode: 'get' })).kind).toBe('fresh');
    expect(send).toHaveBeenCalledTimes(3);
    expect((await repo.getCoachHistory()).map((h) => h.date)).toEqual(['2026-11-19', '2026-11-18']);
  });

  it('passes a failure through as a problem and saves nothing', async () => {
    await ready();
    const send = vi.fn(async (): Promise<ReviewResult> => ({ ok: false, problem: 'unauthorized' }));
    expect(await runReview({ repo, send, now: at(18), mode: 'get' })).toEqual({ kind: 'error', problem: 'unauthorized' });
    expect((await repo.getCoachState()).latest).toBeNull();
  });

  it('throws away an answer that arrives after the Coach was turned off', async () => {
    await ready();
    const send = vi.fn(async () => {
      await repo.setCoachEnabled(false);
      return ok();
    });
    expect((await runReview({ repo, send, now: at(18), mode: 'get' })).kind).toBe('off');
    expect((await repo.getCoachState()).latest).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { canRefresh, coachProblemText, decideRequest, nextLatest, pushHistory, type CoachLatest } from '@/domain/coach';
import { COACH_HISTORY_DAYS } from '@/domain/constants';
import { VALID_REPLY } from './fixtures/coach';

const latest = (date: string, refreshes = 0): CoachLatest => ({ date, payloadHash: 'abc', reply: VALID_REPLY, createdAt: `${date}T08:00:00+05:30`, refreshes });

describe('one review a day', () => {
  it('asks the first time, then uses the cached review for the rest of the day', () => {
    expect(decideRequest(null, '2026-11-18', 'get')).toEqual({ call: true });
    expect(decideRequest(latest('2026-11-18'), '2026-11-18', 'get')).toEqual({ call: false, reason: 'cached' });
  });

  it('allows one refresh a day, then refuses', () => {
    expect(decideRequest(latest('2026-11-18', 0), '2026-11-18', 'refresh')).toEqual({ call: true });
    expect(decideRequest(latest('2026-11-18', 1), '2026-11-18', 'refresh')).toEqual({ call: false, reason: 'refresh_used' });
    expect(canRefresh(latest('2026-11-18', 1), '2026-11-18')).toBe(false);
  });

  it('a new day allows a new review', () => {
    expect(decideRequest(latest('2026-11-17', 1), '2026-11-18', 'get')).toEqual({ call: true });
    expect(decideRequest(latest('2026-11-17', 1), '2026-11-18', 'refresh')).toEqual({ call: true });
  });

  it('counts a second review on the same day as the refresh, and starts again the next day', () => {
    const first = nextLatest(null, '2026-11-18', 'h1', VALID_REPLY, 't1');
    expect(first.refreshes).toBe(0);
    const second = nextLatest(first, '2026-11-18', 'h2', VALID_REPLY, 't2');
    expect(second).toMatchObject({ refreshes: 1, payloadHash: 'h2' });
    expect(nextLatest(second, '2026-11-19', 'h3', VALID_REPLY, 't3').refreshes).toBe(0);
  });

  it('history keeps one review per day, newest first, at most 14', () => {
    let h = pushHistory([], { date: '2026-11-01', reply: VALID_REPLY });
    for (let d = 2; d <= 20; d++) h = pushHistory(h, { date: `2026-11-${String(d).padStart(2, '0')}`, reply: VALID_REPLY });
    expect(h).toHaveLength(COACH_HISTORY_DAYS);
    expect(h[0].date).toBe('2026-11-20');
    expect(h[h.length - 1].date).toBe('2026-11-07');
    const replaced = pushHistory(h, { date: '2026-11-20', reply: { ...VALID_REPLY, headline: 'Refreshed' } });
    expect(replaced).toHaveLength(COACH_HISTORY_DAYS);
    expect(replaced[0].reply.headline).toBe('Refreshed');
  });

  it('every problem has a plain message that says what to do', () => {
    expect(coachProblemText('unauthorized')).toBe('Wrong passcode. Check it in Settings → Coach.');
    expect(coachProblemText('offline')).toBe('You’re offline. The review needs a connection.');
    expect(coachProblemText('not_configured')).toMatch(/^Server not set up/);
    for (const p of ['timeout', 'rate_limited', 'daily_limit', 'limit_unavailable', 'blocked', 'bad_reply', 'upstream', 'invalid_payload', 'too_large', 'not_found', 'unknown'] as const) {
      expect(coachProblemText(p).length).toBeGreaterThan(10);
      expect(coachProblemText(p)).not.toMatch(/sorry/i);
    }
  });
});

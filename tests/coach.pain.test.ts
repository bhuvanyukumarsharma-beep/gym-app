import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CoachReview, COACH_DISCLAIMER } from '@/components/coach/CoachReview';
import { buildCoachPayload, COACH_PAIN_MESSAGE, hasRecentPain } from '@/domain/coach';
import { PPL, TODAY, VALID_REPLY, history, painMark } from './fixtures/coach';

const render = (painFirst: boolean, reply = VALID_REPLY) => renderToStaticMarkup(createElement(CoachReview, { reply, date: TODAY, painFirst }));

describe('pain comes first', () => {
  it('with a pain mark in the last 14 days, the safety message is above everything the Coach wrote', () => {
    const p = buildCoachPayload(history(PPL, { pain: [painMark('p1')] }), TODAY);
    expect(hasRecentPain(p)).toBe(true);
    const html = render(hasRecentPain(p), { ...VALID_REPLY, watchOut: 'Right shoulder: go lighter on presses.' });
    const safety = html.indexOf('coach-pain-first');
    expect(safety).toBeGreaterThan(-1);
    expect(safety).toBeLessThan(html.indexOf('coach-watch-out'));
    expect(safety).toBeLessThan(html.indexOf('coach-headline'));
    expect(html).toContain(COACH_PAIN_MESSAGE.slice(0, 40));
  });

  it('the message is calm, names no diagnosis and ends with the app\'s standard advice', () => {
    expect(COACH_PAIN_MESSAGE).toMatch(/never train through it/);
    expect(COACH_PAIN_MESSAGE.endsWith('If it lasts or limits movement, get it checked by a physio or doctor.')).toBe(true);
  });

  it('without pain there is no safety block; Watch out still comes before the headline', () => {
    const p = buildCoachPayload(history(PPL), TODAY);
    const html = render(hasRecentPain(p), { ...VALID_REPLY, watchOut: 'Bench volume jumped this week.' });
    expect(html).not.toContain('coach-pain-first');
    expect(html.indexOf('coach-watch-out')).toBeLessThan(html.indexOf('coach-headline'));
  });

  it('every review carries the "not medical advice" line and shows text only', () => {
    const html = render(false, { ...VALID_REPLY, summary: '<img src=x onerror=alert(1)>' });
    expect(html).toContain(COACH_DISCLAIMER);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});

describe('hasPainSince', () => {
  it('looks at the same 14 days as the payload', async () => {
    const { hasPainSince } = await import('@/domain/coach');
    expect(hasPainSince([{ createdAt: '2026-11-05T10:00:00+05:30' }], TODAY)).toBe(true);
    expect(hasPainSince([{ createdAt: '2026-11-04T10:00:00+05:30' }], TODAY)).toBe(false);
    expect(hasPainSince([], TODAY)).toBe(false);
  });
});

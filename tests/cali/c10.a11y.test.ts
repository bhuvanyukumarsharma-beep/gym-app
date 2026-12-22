import { describe, expect, it } from 'vitest';
import { holdTimerAnnouncement } from '@/domain/cali/holdTimer';

// C10: the hold timer announces only start, "Target reached" and stop,
// never each second.
describe('holdTimerAnnouncement', () => {
  it('says the count-in started during the count-in', () => {
    expect(holdTimerAnnouncement({ phase: 'countIn', reachedTarget: false, heldS: 0 })).toBe('Count-in started');
  });
  it('says the timer is running and stays the same as seconds pass', () => {
    const a = holdTimerAnnouncement({ phase: 'running', reachedTarget: false, heldS: 3 });
    const b = holdTimerAnnouncement({ phase: 'running', reachedTarget: false, heldS: 9 });
    expect(a).toBe('Timer running');
    expect(b).toBe(a);
  });
  it('says target reached once the target is hit', () => {
    expect(holdTimerAnnouncement({ phase: 'running', reachedTarget: true, heldS: 20 })).toBe('Target reached');
  });
  it('gives the held time when done', () => {
    expect(holdTimerAnnouncement({ phase: 'done', reachedTarget: true, heldS: 21 })).toBe('Stopped at 21 seconds');
    expect(holdTimerAnnouncement({ phase: 'done', reachedTarget: false, heldS: 1 })).toBe('Stopped at 1 second');
  });
});

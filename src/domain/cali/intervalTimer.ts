// The interval timer (SPEC 9) as a pure reducer over a schedule's phases: start, pause, next, end. Time is passed in.
// It never logs a set: the screen does that when you confirm one, then tells the timer it was answered (decision C5).
import { CALI_TIMER_COUNT_S } from './constants';
import type { Phase } from './schedule';

export interface IntervalState {
  status: 'ready' | 'running' | 'paused' | 'ended';
  /** The phase you are in; past the last one when it ended by itself. */
  index: number;
  /** When this phase started, or went on after a pause. */
  since: number;
  /** Time already spent in this phase before the last pause. */
  spentMs: number;
  /** Work phases you logged or chose to skip, by index. */
  answered: number[];
  /** AMRAP: rounds you counted. */
  rounds: number;
}
export type IntervalEvent =
  | { type: 'start' } | { type: 'tick' } | { type: 'pause' } | { type: 'leave' } | { type: 'resume' } | { type: 'next' } | { type: 'end' }
  | { type: 'answer'; index: number } | { type: 'round'; by: 1 | -1 };

export const TIMER_READY: IntervalState = { status: 'ready', index: 0, since: 0, spentMs: 0, answered: [], rounds: 0 };

const spent = (s: IntervalState, now: number) => s.spentMs + (s.status === 'running' ? Math.max(0, now - s.since) : 0);

/** On to the phase at `now`: timed phases end by themselves, a circuit set waits for you. */
function advance(s: IntervalState, now: number, phases: readonly Phase[]): IntervalState {
  let cur = s;
  while (cur.status === 'running') {
    const phase = phases[cur.index];
    if (!phase) return { ...cur, status: 'ended', spentMs: 0 };
    if (phase.seconds == null) return cur;
    const over = spent(cur, now) - phase.seconds * 1000;
    if (over < 0) return cur;
    cur = { ...cur, index: cur.index + 1, since: now - over, spentMs: 0 };
  }
  return cur;
}

export function intervalReducer(state: IntervalState, event: IntervalEvent, now: number, phases: readonly Phase[]): IntervalState {
  if (event.type === 'answer') return state.answered.includes(event.index) ? state : { ...state, answered: [...state.answered, event.index] };
  if (event.type === 'round') return { ...state, rounds: Math.max(0, state.rounds + event.by) };
  if (event.type === 'start') return state.status === 'ready' && phases.length > 0 ? { ...TIMER_READY, status: 'running', since: now } : state;
  const s = advance(state, now, phases);
  switch (event.type) {
    case 'tick':
      return s;
    case 'pause':
    case 'leave':
      return s.status === 'running' ? { ...s, status: 'paused', spentMs: spent(s, now) } : s;
    case 'resume':
      return s.status === 'paused' ? { ...s, status: 'running', since: now } : s;
    case 'next':
      if (s.status !== 'running' && s.status !== 'paused') return s;
      return s.index + 1 >= phases.length ? { ...s, status: 'ended', index: phases.length, spentMs: 0 } : { ...s, index: s.index + 1, since: now, spentMs: 0 };
    case 'end':
      return s.status === 'ready' || s.status === 'ended' ? s : { ...s, status: 'ended', spentMs: 0 };
  }
}

/** After a reload: the place it was last saved at, paused (decision C5). */
export const resumeAfterReload = (s: IntervalState, savedAt: number, phases: readonly Phase[]): IntervalState => intervalReducer(s, { type: 'leave' }, savedAt, phases);

export interface IntervalView {
  status: IntervalState['status'];
  index: number;
  phase: Phase | null;
  next: Phase | null;
  /** Seconds left in a timed phase; null in a circuit set, which counts up. */
  leftS: number | null;
  elapsedS: number;
  /** 0 to 1 through a timed phase. */
  progress: number;
}

export function intervalView(state: IntervalState, now: number, phases: readonly Phase[]): IntervalView {
  const s = advance(state, now, phases);
  const phase = s.status === 'ended' ? null : phases[s.index] ?? null;
  const ms = spent(s, now);
  const total = phase?.seconds ?? null;
  return {
    status: s.status,
    index: s.index,
    phase,
    next: phase ? phases[s.index + 1] ?? null : null,
    leftS: total == null ? null : Math.max(0, Math.ceil(total - ms / 1000)),
    elapsedS: Math.floor(ms / 1000),
    progress: total ? Math.min(1, ms / (total * 1000)) : 0,
  };
}

export type IntervalCue = 'count' | 'go' | 'rest' | 'end';

/** The beeps due between two looks: 3-2-1 before a change, then work, rest or the end. */
export function intervalCues(before: IntervalView, after: IntervalView): IntervalCue[] {
  if (after.status === 'ended') return before.status === 'running' ? ['end'] : [];
  if (after.status !== 'running' || !after.phase) return [];
  if (after.index !== before.index) return [after.phase.kind === 'work' ? 'go' : 'rest'];
  if (after.leftS == null || before.leftS == null || after.leftS >= before.leftS) return [];
  return after.leftS > 0 && after.leftS <= CALI_TIMER_COUNT_S ? ['count'] : [];
}

/** Work phases you got to but never answered: listed at the end, and never logged by themselves. */
export function openSets(s: Pick<IntervalState, 'index' | 'answered'>, phases: readonly Phase[]): number[] {
  return phases.flatMap((p, i) => (p.kind === 'work' && p.slotKey && i <= s.index && !s.answered.includes(i) ? [i] : []));
}

/** "Round 2 of 4", "Minute 7 of 14", "Interval 3 of 8"; empty when there is nothing to count. */
export function placeText(format: string, p: Phase | null): string {
  if (!p?.round || !p.of) return '';
  return `${format === 'circuit' ? 'Round' : format === 'emom' ? 'Minute' : 'Interval'} ${p.round} of ${p.of}`;
}

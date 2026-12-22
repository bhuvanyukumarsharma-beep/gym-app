// The hold timer (calisthenics logic 6.3) as a pure reducer: count-in, count up or down, stop, leave. Time is passed in.

export interface HoldTimerConfig {
  mode: 'up' | 'down';
  /** Seconds to get into position first: 0, 3 or 5. */
  countInS: number;
  /** The target hold in seconds; 0 when there is none (count-down then behaves like count-up). */
  targetS: number;
}

export type HoldTimerState =
  | { phase: 'idle' }
  | { phase: 'countIn'; since: number }
  | { phase: 'running'; since: number }
  | { phase: 'done'; seconds: number; auto: boolean };

export type HoldTimerEvent = { type: 'start' } | { type: 'tick' } | { type: 'stop' } | { type: 'leave' } | { type: 'reset' };

export const HOLD_TIMER_IDLE: HoldTimerState = { phase: 'idle' };

const countsDown = (cfg: HoldTimerConfig) => cfg.mode === 'down' && cfg.targetS > 0;
const elapsedS = (since: number, now: number) => Math.max(0, Math.floor((now - since) / 1000));

/** Moves the timer on to `now`: count-in ends, a count-down reaches its target and stops by itself. */
function advance(state: HoldTimerState, now: number, cfg: HoldTimerConfig): HoldTimerState {
  let s = state;
  if (s.phase === 'countIn' && now - s.since >= cfg.countInS * 1000) s = { phase: 'running', since: s.since + cfg.countInS * 1000 };
  if (s.phase === 'running' && countsDown(cfg) && elapsedS(s.since, now) >= cfg.targetS) s = { phase: 'done', seconds: cfg.targetS, auto: true };
  return s;
}

export function holdTimerReducer(state: HoldTimerState, event: HoldTimerEvent, now: number, cfg: HoldTimerConfig): HoldTimerState {
  switch (event.type) {
    case 'reset':
      return HOLD_TIMER_IDLE;
    case 'start':
      if (state.phase === 'countIn' || state.phase === 'running') return advance(state, now, cfg);
      return cfg.countInS > 0 ? { phase: 'countIn', since: now } : { phase: 'running', since: now };
    case 'tick':
      return advance(state, now, cfg);
    case 'stop':
    case 'leave': {
      // Stopping (or leaving the screen) keeps the time held so far. Stopping during the count-in keeps nothing.
      const s = advance(state, now, cfg);
      if (s.phase === 'countIn') return HOLD_TIMER_IDLE;
      if (s.phase !== 'running') return s;
      const held = elapsedS(s.since, now);
      return { phase: 'done', seconds: countsDown(cfg) ? Math.min(held, cfg.targetS) : held, auto: false };
    }
  }
}

export interface HoldTimerView {
  phase: HoldTimerState['phase'];
  /** 3, 2, 1 during the count-in; 0 otherwise. */
  countInLeft: number;
  /** Seconds held so far (or the saved seconds when done). */
  heldS: number;
  /** The big number: held seconds, or seconds left when counting down. */
  shownS: number;
  /** 0 to 1 towards the target, for the ring. */
  progress: number;
  reachedTarget: boolean;
}

export function holdTimerView(state: HoldTimerState, now: number, cfg: HoldTimerConfig): HoldTimerView {
  const s = advance(state, now, cfg);
  const countInLeft = s.phase === 'countIn' ? Math.max(1, Math.ceil(cfg.countInS - (now - s.since) / 1000)) : 0;
  const heldS = s.phase === 'running' ? elapsedS(s.since, now) : s.phase === 'done' ? s.seconds : 0;
  const shownS = s.phase === 'countIn' ? countInLeft : countsDown(cfg) && s.phase !== 'done' ? cfg.targetS - heldS : heldS;
  const progress = cfg.targetS > 0 ? Math.min(1, heldS / cfg.targetS) : 0;
  return { phase: s.phase, countInLeft, heldS, shownS, progress, reachedTarget: cfg.targetS > 0 && heldS >= cfg.targetS };
}

export type HoldTimerCue = 'count' | 'go' | 'target' | 'end';

/** The beeps due between two looks at the timer: each count-in second, the start, the target (counting up), the automatic end. */
export function holdTimerCues(before: HoldTimerView, after: HoldTimerView): HoldTimerCue[] {
  const cues: HoldTimerCue[] = [];
  if (after.phase === 'countIn' && (before.phase !== 'countIn' || after.countInLeft < before.countInLeft)) cues.push('count');
  if (after.phase === 'running' && before.phase !== 'running') cues.push('go');
  if (after.phase === 'running' && after.reachedTarget && !before.reachedTarget) cues.push('target');
  if (after.phase === 'done' && before.phase === 'running') cues.push('end');
  return cues;
}

/**
 * What a screen reader says (C10): only when something changes (get ready, go, target reached, the time held), never every
 * second. The big counter itself is not announced.
 */
export function holdTimerAnnouncement(view: Pick<HoldTimerView, 'phase' | 'reachedTarget' | 'heldS'>): string {
  switch (view.phase) {
    case 'countIn': return 'Count-in started';
    case 'running': return view.reachedTarget ? 'Target reached' : 'Timer running';
    case 'done': return `Stopped at ${view.heldS} ${view.heldS === 1 ? 'second' : 'seconds'}`;
    default: return '';
  }
}

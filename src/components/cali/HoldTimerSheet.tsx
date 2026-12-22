import { useEffect, useReducer, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { useWakeLock } from '@/data/hooks';
import { HOLD_TIMER_IDLE, holdTimerCues, holdTimerReducer, holdTimerView, type HoldTimerConfig, type HoldTimerEvent, type HoldTimerState, holdTimerAnnouncement } from '@/domain/cali/holdTimer';
import { formatHold } from '@/domain/cali/format';
import { playCue, unlockAudio } from '@/state/beeps';

interface Props {
  open: boolean;
  exerciseName: string;
  config: HoldTimerConfig;
  sounds: boolean;
  vibration: boolean;
  /** Stop: the seconds go into the draft. */
  onStop: (seconds: number) => void;
  /** Log: the seconds go into the draft and the set is logged. */
  onLog: (seconds: number) => void;
  onClose: () => void;
  /** Colour scope for the ring and buttons (the sheet opens outside the logger's). */
  day?: string;
}

const R = 88;
const CIRC = 2 * Math.PI * R;

/** The hold timer (spec 8.3): count-in, a big counter with the target as a ring, Stop to keep the time, Log to log it. */
export function HoldTimerSheet({ open, exerciseName, config, sounds, vibration, onStop, onLog, onClose, day }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [state, dispatch] = useReducer(
    (s: HoldTimerState, a: { e: HoldTimerEvent; at: number }) => holdTimerReducer(s, a.e, a.at, config),
    HOLD_TIMER_IDLE,
  );
  const send = (type: HoldTimerEvent['type']) => dispatch({ e: { type } as HoldTimerEvent, at: Date.now() });
  const view = holdTimerView(state, now, config);
  const running = view.phase === 'countIn' || view.phase === 'running';
  useWakeLock(open && running);

  // Tick while running, and play the cue for anything that happened since the last tick.
  const last = useRef(view);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const at = Date.now();
      setNow(at);
      dispatch({ e: { type: 'tick' }, at });
    }, 100);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    for (const cue of holdTimerCues(last.current, view)) playCue(cue, { sounds, vibration });
    last.current = view;
  });

  // A count-down that reaches its target stops by itself and puts the time in the draft.
  const reported = useRef<HoldTimerState | null>(null);
  useEffect(() => {
    if (state.phase === 'done' && state.auto && reported.current !== state) {
      reported.current = state;
      onStop(state.seconds);
    }
  }, [state, onStop]);

  // Leaving (sheet closed, app hidden or screen left) while it runs stops it and keeps the time.
  const live = useRef({ state, running, onStop });
  live.current = { state, running, onStop };
  const leave = () => {
    if (!live.current.running) return;
    const done = holdTimerReducer(live.current.state, { type: 'leave' }, Date.now(), config);
    dispatch({ e: { type: 'leave' }, at: Date.now() });
    if (done.phase === 'done') live.current.onStop(done.seconds);
  };
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && leave();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!open) {
      leave();
      dispatch({ e: { type: 'reset' }, at: Date.now() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const finish = (andLog: boolean) => {
    const done = holdTimerReducer(state, { type: 'stop' }, Date.now(), config);
    const seconds = done.phase === 'done' ? done.seconds : 0;
    dispatch({ e: { type: 'stop' }, at: Date.now() });
    if (seconds > 0) (andLog ? onLog : onStop)(seconds);
    onClose();
  };
  const start = () => {
    unlockAudio();
    setNow(Date.now());
    send('start');
  };

  const target = config.targetS > 0 ? `Target ${formatHold(config.targetS)}` : 'No target: hold as long as you can with good form';
  const label = view.phase === 'countIn' ? 'Get ready' : view.phase === 'running' ? (config.mode === 'down' && config.targetS > 0 ? 'Seconds left' : 'Holding') : view.phase === 'done' ? 'Held' : 'Ready';

  return (
    <Sheet open={open} onClose={() => (running ? finish(false) : onClose())} title="Hold timer" subtitle={exerciseName} day={day}>
      <div className="flex flex-col items-center gap-4 pb-2" data-testid="hold-timer">
        <div className="relative grid size-56 place-items-center">
          {/* With reduced motion: no moving ring, the numbers only (SPEC 21). */}
          <svg viewBox="0 0 200 200" className="absolute inset-0 size-full -rotate-90 motion-reduce:hidden" aria-hidden data-testid="hold-ring">
            <circle cx="100" cy="100" r={R} fill="none" strokeWidth="12" className="stroke-raised" />
            <circle
              cx="100" cy="100" r={R} fill="none" strokeWidth="12" strokeLinecap="round"
              className={view.reachedTarget ? 'stroke-ok' : 'stroke-day'}
              strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - view.progress)}
            />
          </svg>
          <p className="sr-only" aria-live="polite" data-testid="hold-announce">{holdTimerAnnouncement(view)}</p>
          <div className="text-center">
            <p className="text-[14px] font-semibold text-muted">{label}</p>
            <p className="num text-[76px] font-bold leading-none" data-testid="hold-seconds">{view.shownS}</p>
            <p className="text-[13px] text-muted">{view.phase === 'countIn' ? 'starting…' : 'seconds'}</p>
          </div>
        </div>
        <p className="text-[15px] font-semibold">{target}</p>
        {running ? (
          <div className="grid w-full grid-cols-2 gap-2">
            <button onClick={() => finish(false)} className="h-16 rounded-2xl border-2 border-ink text-[19px] font-bold">Stop</button>
            <button onClick={() => finish(true)} disabled={view.phase !== 'running'} className="h-16 rounded-2xl bg-day text-[19px] font-bold text-on-day disabled:opacity-40">Log</button>
          </div>
        ) : (
          <button onClick={start} className="h-16 w-full rounded-2xl bg-day text-[19px] font-bold text-on-day">{view.phase === 'done' ? 'Start again' : 'Start'}</button>
        )}
        <p className="text-center text-[13px] text-muted">
          {config.countInS > 0 ? `${config.countInS}-second count-in. ` : ''}Stop keeps the time for the set; Log logs it straight away.
        </p>
      </div>
    </Sheet>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings, useWakeLock } from '@/data/hooks';
import { DEFAULT_CALI_SETTINGS } from '@/data/repo';
import { intervalCues, intervalReducer, intervalView, type IntervalCue, type IntervalEvent, type IntervalState } from '@/domain/cali/intervalTimer';
import type { HoldTimerCue } from '@/domain/cali/holdTimer';
import type { Phase } from '@/domain/cali/schedule';
import { playCue, unlockAudio } from '@/state/beeps';

const TICK_MS = 200;
/** Rest starts with the double beep, so you hear the difference from "go". */
const SOUND_FOR: Record<IntervalCue, HoldTimerCue> = { count: 'count', go: 'go', rest: 'target', end: 'end' };

/**
 * Plays a list of phases (the interval timer and the guided warm-up): ticks, beeps, keeps the screen on, and pauses when you leave
 * the app. It never logs anything.
 */
export function useIntervalRun(phases: readonly Phase[], initial: IntervalState) {
  const settings = useSettings();
  const { sounds, vibration } = { ...DEFAULT_CALI_SETTINGS, ...settings.cali };
  const [state, setState] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const send = useCallback((event: IntervalEvent) => {
    if (event.type === 'start' || event.type === 'resume') unlockAudio();
    const at = Date.now();
    setNow(at);
    setState((s) => intervalReducer(s, event, at, phases));
  }, [phases]);

  const running = state.status === 'running';
  useWakeLock(running);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => send({ type: 'tick' }), TICK_MS);
    return () => clearInterval(t);
  }, [running, send]);
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && send({ type: 'leave' });
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [send]);

  const view = intervalView(state, now, phases);
  const last = useRef(view);
  useEffect(() => {
    for (const cue of intervalCues(last.current, view)) playCue(SOUND_FOR[cue], { sounds, vibration });
    last.current = view;
  });
  return { state, view, send };
}

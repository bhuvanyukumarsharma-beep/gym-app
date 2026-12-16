// Timer sounds (calisthenics logic 6.3): tones made with Web Audio, no audio files, and a buzz where the phone allows it.
import type { HoldTimerCue } from '@/domain/cali/holdTimer';

let ctx: AudioContext | null = null;

/** Browsers only allow sound after a tap, so the timer calls this from its Start button. */
export function unlockAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, ms: number, volume = 0.18): void {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.02);
  } catch {
    // No sound is fine: the numbers on screen still count.
  }
}

const SOUND: Record<HoldTimerCue, () => void> = {
  count: () => tone(660, 120),
  go: () => tone(990, 220),
  target: () => { tone(880, 140); setTimeout(() => tone(1175, 180), 170); },
  end: () => tone(880, 700),
};
const BUZZ: Partial<Record<HoldTimerCue, number | number[]>> = { go: 60, target: [80, 60, 80], end: 300 };

export function playCue(cue: HoldTimerCue, opts: { sounds: boolean; vibration: boolean }): void {
  if (opts.sounds) SOUND[cue]();
  const pattern = BUZZ[cue];
  if (opts.vibration && pattern) navigator.vibrate?.(pattern);
}

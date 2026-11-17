/** Typing on the on-screen keypad: returns the new text for the key just pressed. Pure, so it is easy to test. */
export interface KeypadOptions {
  /** Weight allows a decimal point; reps, seconds and metres do not. */
  decimal: boolean;
  max: number;
}

const MAX_DECIMALS = 2;

export function applyKey(current: string, key: string, { decimal, max }: KeypadOptions): string {
  if (key === 'clear') return '';
  if (key === 'back') return current.slice(0, -1);
  if (key === '.') {
    if (!decimal || current.includes('.')) return current;
    return current === '' ? '0.' : `${current}.`;
  }
  if (!/^[0-9]$/.test(key)) return current;
  const dot = current.indexOf('.');
  if (dot >= 0 && current.length - dot - 1 >= MAX_DECIMALS) return current;
  const next = current === '0' ? key : current + key;
  return Number(next) > max ? current : next;
}

export function keypadValue(text: string): number {
  const n = Number(text);
  return text.trim() === '' || !Number.isFinite(n) ? 0 : n;
}

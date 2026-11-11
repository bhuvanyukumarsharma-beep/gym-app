import { create } from 'zustand';
import { repo } from '@/data/repo';
import type { ThemeChoice } from '@/types';

const LS_KEY = 'gym.theme';

const systemPrefersDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

/** Writes the theme to the page. 'system' follows the phone setting live. */
export function applyTheme(choice: ThemeChoice): void {
  const dark = choice === 'dark' || (choice === 'system' && systemPrefersDark());
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E1114' : '#E9EDEF');
}

function readStored(): ThemeChoice {
  try {
    const v = localStorage.getItem(LS_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* private mode */
  }
  return 'system';
}

interface ThemeState {
  theme: ThemeChoice;
  setTheme: (t: ThemeChoice) => void;
  /** Call once at startup: syncs with the saved setting and follows the phone's dark mode. */
  start: () => void;
}

let started = false;

export const useTheme = create<ThemeState>((set, get) => ({
  theme: readStored(),
  setTheme: (theme) => {
    set({ theme });
    try {
      localStorage.setItem(LS_KEY, theme);
    } catch {
      /* ignore */
    }
    applyTheme(theme);
    void repo.saveSettings({ theme });
  },
  start: () => {
    if (started) return;
    started = true;
    applyTheme(get().theme);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (get().theme === 'system') applyTheme('system');
    });
    void repo.getSettings().then((s) => {
      if (s.theme !== get().theme) {
        set({ theme: s.theme });
        applyTheme(s.theme);
        try {
          localStorage.setItem(LS_KEY, s.theme);
        } catch {
          /* ignore */
        }
      }
    });
  },
}));

import { create } from 'zustand';

/**
 * Holds the picker's ticks while you are away on the Add exercise form, so they are still there when you come back.
 * It is a one-way handoff: the picker saves just before opening the form, reads the ticks when it opens again,
 * then clears it. Ticks are never kept after that, so an old visit cannot show up in a new one.
 */
interface PickerDraft {
  key: string | null;
  picked: string[];
  save: (key: string, picked: readonly string[]) => void;
  clear: () => void;
}

export const usePickerDraft = create<PickerDraft>((set) => ({
  key: null,
  picked: [],
  save: (key, picked) => set({ key, picked: [...picked] }),
  clear: () => set({ key: null, picked: [] }),
}));

/** One key per picker: starting a Push day and adding to workout 123 are different pickers. */
export const pickerDraftKey = (mode: 'start' | 'add', id: string | undefined): string => `${mode}:${id ?? ''}`;

/** The saved ticks for this picker, or none. Does not clear them (React may render twice in development). */
export function peekPickerDraft(key: string): string[] {
  const s = usePickerDraft.getState();
  return s.key === key ? [...s.picked] : [];
}

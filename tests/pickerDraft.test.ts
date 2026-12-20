import { beforeEach, describe, expect, it } from 'vitest';
import { peekPickerDraft, peekPickerFormat, pickerDraftKey, usePickerDraft } from '@/state/pickerDraft';

beforeEach(() => usePickerDraft.getState().clear());

describe('picker ticks survive a trip to the Add exercise form', () => {
  it('gives back the ticks, in order, for the same picker', () => {
    const key = pickerDraftKey('start', 'push');
    usePickerDraft.getState().save(key, ['pec_deck', 'barbell_bench_press', 'lat_pulldown']);
    expect(peekPickerDraft(key)).toEqual(['pec_deck', 'barbell_bench_press', 'lat_pulldown']);
  });

  it('does not leak into a different picker (other day, or adding to a workout)', () => {
    usePickerDraft.getState().save(pickerDraftKey('start', 'push'), ['pec_deck']);
    expect(peekPickerDraft(pickerDraftKey('start', 'pull'))).toEqual([]);
    expect(peekPickerDraft(pickerDraftKey('add', 'session-1'))).toEqual([]);
  });

  it('is gone after clear, so ticks never come back on a later visit', () => {
    const key = pickerDraftKey('add', 'session-1');
    usePickerDraft.getState().save(key, ['pec_deck']);
    usePickerDraft.getState().clear();
    expect(peekPickerDraft(key)).toEqual([]);
  });

  it('keeps only the latest save', () => {
    const key = pickerDraftKey('start', 'legs');
    usePickerDraft.getState().save(key, ['a']);
    usePickerDraft.getState().save(key, ['a', 'b']);
    expect(peekPickerDraft(key)).toEqual(['a', 'b']);
  });

  it('hands back a copy, so the picker cannot change the saved ticks by accident', () => {
    const key = pickerDraftKey('start', 'push');
    const ticks = ['a'];
    usePickerDraft.getState().save(key, ticks);
    ticks.push('b');
    expect(peekPickerDraft(key)).toEqual(['a']);
  });
});

describe('the chosen calisthenics format survives the same trip (C5)', () => {
  const emom = { format: 'emom', plan: { minutes: 8 } } as const;

  it('gives back the format for the same picker only, and is gone after clear', () => {
    const key = pickerDraftKey('start', 'cali-pull');
    usePickerDraft.getState().save(key, ['pull_up'], emom);
    expect(peekPickerFormat(key)).toEqual(emom);
    expect(peekPickerFormat(pickerDraftKey('start', 'cali-push'))).toBeNull();
    usePickerDraft.getState().clear();
    expect(peekPickerFormat(key)).toBeNull();
  });

  it('a later save without a format forgets the old one', () => {
    const key = pickerDraftKey('start', 'cali-pull');
    usePickerDraft.getState().save(key, ['pull_up'], emom);
    usePickerDraft.getState().save(key, ['pull_up']);
    expect(peekPickerFormat(key)).toBeNull();
  });
});

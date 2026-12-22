// C8: the glossary words behind the "?" buttons (spec 20.3).
import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '@/data/caliSeed';
import { HELP_TERMS, glossaryEntries, glossaryEntry, glossaryTermsIn } from '@/domain/cali/glossary';

const terms = (text: string) => glossaryTermsIn(GLOSSARY, text).map((e) => e.term);

describe('glossaryEntry', () => {
  it('every "?" word has an entry in the seed glossary', () => {
    for (const w of HELP_TERMS) expect(glossaryEntry(GLOSSARY, w), w).toBeDefined();
  });
  it('matches whatever the case, and GTG opens greasing the groove', () => {
    expect(glossaryEntry(GLOSSARY, 'emom')?.term).toBe('EMOM');
    expect(glossaryEntry(GLOSSARY, 'Negative')?.term).toBe('Negative');
    expect(glossaryEntry(GLOSSARY, 'GTG')?.term).toBe('Greasing the groove');
    expect(glossaryEntry(GLOSSARY, 'False grip')?.plain).toMatch(/wrist sits over the ring/);
  });
  it('an unknown word has none', () => {
    expect(glossaryEntry(GLOSSARY, 'moonwalk')).toBeUndefined();
  });
});

describe('glossaryTermsIn', () => {
  it('finds the words in an exercise name, in the order they appear', () => {
    expect(terms('Tuck front lever')).toEqual(['Tuck']);
    expect(terms('Straddle planche')).toEqual(['Straddle']);
    expect(terms('Negative muscle-up')).toEqual(['Negative']);
  });
  it('prefers advanced tuck to tuck inside it', () => {
    expect(terms('Advanced tuck front lever')).toEqual(['Advanced tuck']);
    expect(terms('Advanced tuck, then tuck again')).toEqual(['Advanced tuck', 'Tuck']);
  });
  it('whole words only', () => {
    expect(terms('Keep your knees tucked and stay untucked')).toEqual([]);
    expect(terms('Not negatively')).toEqual([]);
  });
  it('several words, each once, with phrases and hyphens', () => {
    expect(terms('Use a false grip. Lower slowly: a negative. Another negative.')).toEqual(['False grip', 'Negative']);
    expect(terms('A false-grip hang')).toEqual(['False grip']);
    expect(terms('EMOM or AMRAP, then a deload week and GTG')).toEqual(['EMOM', 'AMRAP', 'Deload', 'Greasing the groove']);
  });
});

describe('glossary search (spec 20.3)', () => {
  it('"EMOM" finds EMOM first', () => {
    expect(glossaryEntries(GLOSSARY, 'EMOM')[0].term).toBe('EMOM');
  });
  it('searches meanings too, term matches first', () => {
    const rows = glossaryEntries(GLOSSARY, 'tuck').map((e) => e.term);
    expect(rows.slice(0, 2)).toEqual(['Advanced tuck', 'Tuck']);
    expect(rows.length).toBeGreaterThan(2);
  });
  it('A to Z with no search, all 39 words', () => {
    const rows = glossaryEntries(GLOSSARY).map((e) => e.term);
    expect(rows).toHaveLength(39);
    expect([...rows].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))).toEqual(rows);
  });
});

describe('HelpTip (static markup; tapping is checked in walkthrough-c8)', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { MemoryRouter } = await import('react-router-dom');
  const { HelpTip } = await import('@/components/cali/HelpTip');
  const html = (props: { term: string; withTerm?: boolean }) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(HelpTip, props)));
  it('is a button named for the entry it opens, with a 48 px tap area', () => {
    const h = html({ term: 'GTG' });
    expect(h).toContain('data-help="Greasing the groove"');
    expect(h).toContain('aria-label="What does Greasing the groove mean?"');
    expect(h).toContain('size-12');
    expect(h).not.toContain('Greasing the groove</span>');
  });
  it('can show the word itself, for a list of words', () => {
    expect(html({ term: 'tuck', withTerm: true })).toContain('<span>Tuck</span>');
  });
  it('renders nothing for a word the glossary does not have', () => {
    expect(html({ term: 'moonwalk' })).toBe('');
  });
  it('the sheet is closed until tapped', () => {
    expect(html({ term: 'EMOM' })).not.toContain('role="dialog"');
  });
});

describe('usesCaliDrawings (gym exercises keep their drawings)', async () => {
  const { usesCaliDrawings } = await import('@/domain/cali/mode');
  it('a calisthenics-only exercise always uses them', () => {
    expect(usesCaliDrawings({ discipline: 'cali' }, { trainingMode: 'gym' })).toBe(true);
  });
  it('a shared exercise only when calisthenics is on', () => {
    expect(usesCaliDrawings({ discipline: 'both' }, { trainingMode: 'gym' })).toBe(false);
    expect(usesCaliDrawings({ discipline: 'both' }, { trainingMode: undefined })).toBe(false);
    expect(usesCaliDrawings({ discipline: 'both' }, { trainingMode: 'both' })).toBe(true);
    expect(usesCaliDrawings({ discipline: 'both' }, { trainingMode: 'cali' })).toBe(true);
  });
  it('a gym exercise never', () => {
    expect(usesCaliDrawings({ discipline: undefined }, { trainingMode: 'cali' })).toBe(false);
    expect(usesCaliDrawings({ discipline: 'gym' }, { trainingMode: 'both' })).toBe(false);
  });
});

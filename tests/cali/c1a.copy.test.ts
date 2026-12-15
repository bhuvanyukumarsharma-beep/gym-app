// C1a: the glossary list and the safety note, which must match LOGIC 12.1 word for word (brief 3.2 rule 10).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '@/data/caliSeed';
import { CALI_SAFETY_TEXT } from '@/domain/cali/constants';
import { glossaryEntries } from '@/domain/cali/glossary';

describe('safety copy', () => {
  it('is LOGIC 12.1 exactly', () => {
    const logic = readFileSync('docs/calisthenics/LOGIC.md', 'utf8').replace(/\r\n/g, '\n');
    const section = logic.slice(logic.indexOf('### 12.1'), logic.indexOf('### 12.2'));
    const quote = section.split('\n').filter((l) => l.startsWith('> ')).map((l) => l.slice(2)).join(' ');
    expect(CALI_SAFETY_TEXT).toBe(quote);
  });
});

describe('glossary', () => {
  it('lists every term, A to Z', () => {
    const all = glossaryEntries(GLOSSARY);
    expect(all).toHaveLength(GLOSSARY.length);
    const terms = all.map((e) => e.term.toLowerCase());
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('finds terms first, then meanings, ignoring case', () => {
    const list = [{ term: 'Tuck', plain: 'Knees pulled in' }, { term: 'Straddle', plain: 'Legs wide, like a tuck but harder' }, { term: 'GTG', plain: 'Grease the groove' }];
    expect(glossaryEntries(list, 'TUCK').map((e) => e.term)).toEqual(['Tuck', 'Straddle']);
    expect(glossaryEntries(list, '  groove ').map((e) => e.term)).toEqual(['GTG']);
    expect(glossaryEntries(list, 'zzz')).toEqual([]);
  });
});

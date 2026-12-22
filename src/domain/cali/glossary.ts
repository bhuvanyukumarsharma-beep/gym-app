export interface GlossaryEntry {
  term: string;
  plain: string;
}

/** The glossary in alphabetical order, filtered by a search that matches the term or its meaning (spec 20.3). */
export function glossaryEntries(list: readonly GlossaryEntry[], query = ''): GlossaryEntry[] {
  const q = query.trim().toLowerCase();
  const sorted = [...list].sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
  if (!q) return sorted;
  const inTerm = sorted.filter((e) => e.term.toLowerCase().includes(q));
  const inPlain = sorted.filter((e) => !e.term.toLowerCase().includes(q) && e.plain.toLowerCase().includes(q));
  return [...inTerm, ...inPlain];
}

/** The words that get a "?" button on calisthenics screens (spec 20.3), as they appear in the UI. */
export const HELP_TERMS = ['RIR', 'EMOM', 'AMRAP', 'Tabata', 'negative', 'tuck', 'straddle', 'false grip', 'GTG', 'deload'] as const;
export type HelpTerm = (typeof HELP_TERMS)[number];

/** UI words whose glossary entry has another name. */
const ALIASES: Readonly<Record<string, string>> = { gtg: 'greasing the groove' };

/** The glossary entry for a word as the UI writes it ("GTG", "negative", "Tuck"), or undefined. Case does not matter. */
export function glossaryEntry(list: readonly GlossaryEntry[], word: string): GlossaryEntry | undefined {
  const w = word.trim().toLowerCase();
  const want = ALIASES[w] ?? w;
  return list.find((e) => e.term.toLowerCase() === want);
}

/**
 * The glossary entries for the "?" words in a text, in the order they first appear, each once. Whole words only ("tucked" is
 * not "tuck"); "advanced tuck" is its own entry, so a text with it gets that entry rather than plain "tuck".
 */
export function glossaryTermsIn(list: readonly GlossaryEntry[], text: string): GlossaryEntry[] {
  const words = [...HELP_TERMS, 'advanced tuck', 'greasing the groove'];
  const found: { at: number; len: number; entry: GlossaryEntry }[] = [];
  for (const w of words) {
    const entry = glossaryEntry(list, w);
    if (!entry) continue;
    const re = new RegExp(`(^|[^a-z])${w.replace(/ /g, '[ -]')}(?![a-z])`, 'gi');
    for (const m of text.matchAll(re)) found.push({ at: m.index + m[1].length, len: w.length, entry });
  }
  // A longer phrase wins over a word inside it (advanced tuck over tuck).
  const kept = found.filter((f) => !found.some((g) => g !== f && g.len > f.len && g.at <= f.at && f.at + f.len <= g.at + g.len));
  const out: GlossaryEntry[] = [];
  for (const f of kept.sort((a, b) => a.at - b.at)) if (!out.includes(f.entry)) out.push(f.entry);
  return out;
}

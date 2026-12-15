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

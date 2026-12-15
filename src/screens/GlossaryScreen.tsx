import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { GLOSSARY } from '@/data/caliSeed';
import { glossaryEntries } from '@/domain/cali/glossary';

/** /help/glossary: the calisthenics words in plain English, A to Z, with a search box (spec 20.3). */
export function GlossaryScreen() {
  const [query, setQuery] = useState('');
  const rows = glossaryEntries(GLOSSARY, query);
  return (
    <div className="pb-6">
      <PageHeader title="Glossary" back="/settings/calisthenics" subtitle={`${GLOSSARY.length} words in plain English`} />
      <div className="space-y-4 px-4 pt-5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search the glossary"
          placeholder="Search, e.g. tuck or RIR"
          className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-[16px]"
        />
        {rows.length === 0 ? (
          <p className="text-muted">No word matches “{query.trim()}”.</p>
        ) : (
          <dl className="divide-y divide-line overflow-hidden rounded-2xl bg-surface" data-testid="glossary">
            {rows.map((e) => (
              <div key={e.term} className="px-4 py-3">
                <dt className="font-semibold">{e.term}</dt>
                <dd className="text-[14px] text-muted">{e.plain}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet } from '@/components/ui/Sheet';
import { GLOSSARY } from '@/data/caliSeed';
import { glossaryEntry } from '@/domain/cali/glossary';

interface Props {
  /** The word as the screen writes it: "RIR", "EMOM", "tuck", "GTG". */
  term: string;
  /** Show the word itself on the button ("Tuck ?"), for a list of words; otherwise only a small "?". */
  withTerm?: boolean;
}

/**
 * A "?" beside a word from the glossary (calisthenics spec 20.3): opens what it means in a sheet, with a link to every word.
 * The visible circle is small; the button around it is 48 px. Nothing renders for a word the glossary doesn't have.
 */
export function HelpTip({ term, withTerm = false }: Props) {
  const [open, setOpen] = useState(false);
  const entry = glossaryEntry(GLOSSARY, term);
  if (!entry) return null;
  const circle = <span aria-hidden className="grid size-[22px] shrink-0 place-items-center rounded-full border border-line bg-surface text-[13px] font-bold leading-none text-muted">?</span>;
  return (
    <>
      <button
        type="button"
        data-help={entry.term}
        aria-label={`What does ${entry.term} mean?`}
        aria-haspopup="dialog"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        className={withTerm
          ? 'inline-flex h-12 items-center gap-2 rounded-full border border-line px-3 text-[14px] font-semibold'
          : '-my-3 inline-flex size-12 shrink-0 items-center justify-center align-middle'}
      >
        {withTerm && <span>{entry.term}</span>}
        {circle}
      </button>
      {/* A sheet is a portal, but its clicks still bubble to this button's parents in React: stop them here. */}
      <span onClick={(e) => e.stopPropagation()} className="contents">
        <Sheet open={open} onClose={() => setOpen(false)} title={entry.term} subtitle="From the glossary">
          <p className="text-[17px] leading-snug" data-testid="help-text">{entry.plain}</p>
          <Link to="/help/glossary" onClick={() => setOpen(false)} className="mt-4 inline-flex min-h-12 items-center text-[15px] font-semibold underline underline-offset-2">
            Every word in the glossary
          </Link>
        </Sheet>
      </span>
    </>
  );
}

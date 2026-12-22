import { Link } from 'react-router-dom';
import { useKit, useLadderStatuses } from '@/data/caliHooks';
import { useSettings } from '@/data/hooks';
import { GLOSSARY, kitLabel } from '@/data/caliSeed';
import { glossaryTermsIn } from '@/domain/cali/glossary';
import { HelpTip } from './HelpTip';
import { missingKit } from '@/domain/cali/kit';
import { FAMILY_LABEL, difficultyWord } from '@/domain/cali/picker';
import { placesOf, standardSentence, stepStatusText } from '@/domain/cali/ladderView';
import type { Exercise } from '@/types';

/**
 * The calisthenics part of the exercise info sheet (spec 6.4): family and difficulty in words, coaching, common mistakes,
 * what it needs with anything you lack marked, tempo and the wrist note; and (C2) the ladders it is on, with "Step 4 of 9", the
 * easier and harder steps as chips (`onOpen` shows one in the same sheet), and the standard to move up.
 * Only when calisthenics is on, so the gym info sheet of a shared exercise (push-ups, pull-ups) stays as it was in gym mode.
 */
export function CaliInfo({ exercise, onOpen }: { exercise: Exercise; onOpen?: (exerciseId: string) => void }) {
  const { kit } = useKit();
  const ladderData = useLadderStatuses();
  const { trainingMode } = useSettings();
  const c = exercise.cali;
  if (!c || (trainingMode !== 'cali' && trainingMode !== 'both')) return null;
  const missing = new Set(missingKit(exercise, kit).map((g) => g.join('|')));
  const words = glossaryTermsIn(GLOSSARY, [exercise.name, ...c.coaching, ...c.mistakes, c.tempo ?? ''].join('. '));
  return (
    <section className="space-y-4" data-testid="cali-info">
      <p className="text-[15px]">
        <span className="font-semibold">{FAMILY_LABEL[c.family]}</span>
        <span className="text-muted"> · {difficultyWord(c.difficulty)}{c.skill ? ' · Skill' : ''}</span>
      </p>

      {c.coaching.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">Coaching</h3>
          <ol className="list-decimal space-y-1 pl-5 text-[15px]">
            {c.coaching.map((t) => <li key={t}>{t}</li>)}
          </ol>
        </div>
      )}

      {c.mistakes.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">Common mistakes</h3>
          <ul className="list-disc space-y-1 pl-5 text-[15px]">
            {c.mistakes.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </div>
      )}

      {ladderData && placesOf(exercise.id, ladderData.ladders).map((p) => {
        const step = p.ladder.steps[p.index];
        const name = (id: string) => ladderData.ctx.exercises.get(id)?.name ?? id;
        const chip = (label: string, id: string) => (
          <button key={label} onClick={() => onOpen?.(id)} data-testid={`ladder-${label.toLowerCase()}`} className="min-h-12 rounded-full border border-line px-4 py-2 text-left text-[14px] font-semibold">{label}: {name(id)}</button>
        );
        return (
          <div key={p.ladder.id} data-testid="on-ladder">
            <h3 className="mb-1.5 text-sm font-semibold text-muted">On a ladder</h3>
            <p className="text-[15px]">
              <Link to={`/cali/ladder/${p.ladder.id}`} className="font-semibold underline underline-offset-2">{p.ladder.name}</Link>
              <span className="text-muted"> · {stepStatusText(ladderData.statuses.get(p.ladder.id), p.ladder, p.index)}{p.alt ? ` · counts as ${name(step.exerciseId)}` : ''}</span>
            </p>
            {(p.easier || p.harder) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {p.easier && chip('Easier', p.easier)}
                {p.harder && chip('Harder', p.harder)}
              </div>
            )}
            <p className="mt-2 text-[15px]" data-testid="standard"><span className="font-semibold">Standard to move up. </span>{standardSentence(step)}.</p>
          </div>
        );
      })}

      <div>
        <h3 className="mb-1.5 text-sm font-semibold text-muted">Needs</h3>
        {c.needs.length === 0 || c.needs.every((g) => g.every((i) => i === 'floor')) ? (
          <p className="text-[15px]">Just the floor.</p>
        ) : (
          <ul className="space-y-1 text-[15px]" data-testid="cali-needs">
            {c.needs.map((g) => {
              const lacking = missing.has(g.join('|'));
              const text = g.map(kitLabel).join(' or ');
              return (
                <li key={g.join('|')} className="flex items-baseline gap-2">
                  <span aria-hidden className={lacking ? 'text-danger' : 'text-muted'}>{lacking ? '✕' : '✓'}</span>
                  <span className="first-letter:uppercase">{text}</span>
                  {lacking && <span className="text-[13px] text-danger">not in your equipment</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {words.length > 0 && (
        <div data-testid="cali-words">
          <h3 className="mb-1.5 text-sm font-semibold text-muted">Words used here</h3>
          <div className="flex flex-wrap gap-2">{words.map((w) => <HelpTip key={w.term} term={w.term} withTerm />)}</div>
        </div>
      )}

      {c.tempo && <p className="text-[15px]"><span className="font-semibold">Tempo. </span>{c.tempo}</p>}
      {c.wristLoad === 'high' && (
        <p className="rounded-xl bg-raised px-3 py-2 text-[15px]"><span className="font-semibold">Wrists. </span>This loads your wrists. Parallettes keep the wrist straighter.</p>
      )}
    </section>
  );
}

import { useKit } from '@/data/caliHooks';
import { useSettings } from '@/data/hooks';
import { kitLabel } from '@/data/caliSeed';
import { missingKit } from '@/domain/cali/kit';
import { FAMILY_LABEL, difficultyWord } from '@/domain/cali/picker';
import type { Exercise } from '@/types';

/**
 * The calisthenics part of the exercise info sheet (spec 6.4): family and difficulty in words, coaching, common mistakes,
 * what it needs with anything you lack marked, tempo and the wrist note. Ladders and the standard to move up come in C2.
 * Only when calisthenics is on, so the gym info sheet of a shared exercise (push-ups, pull-ups) stays as it was in gym mode.
 */
export function CaliInfo({ exercise }: { exercise: Exercise }) {
  const { kit } = useKit();
  const { trainingMode } = useSettings();
  const c = exercise.cali;
  if (!c || (trainingMode !== 'cali' && trainingMode !== 'both')) return null;
  const missing = new Set(missingKit(exercise, kit).map((g) => g.join('|')));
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

      {c.tempo && <p className="text-[15px]"><span className="font-semibold">Tempo. </span>{c.tempo}</p>}
      {c.wristLoad === 'high' && (
        <p className="rounded-xl bg-raised px-3 py-2 text-[15px]"><span className="font-semibold">Wrists. </span>This loads your wrists. Parallettes keep the wrist straighter.</p>
      )}
    </section>
  );
}

import { useLadderStatuses } from '@/data/caliHooks';
import type { CaliFamily } from '@/types';

export interface LadderPlace {
  ladderId: string;
  /** A step's exercise id, or the ladder id for "first". */
  afterStep: string;
}

interface Props {
  family: CaliFamily | undefined;
  /** The exercise being edited, left out of the places it can go after. */
  exerciseId?: string;
  value: LadderPlace | null;
  onChange: (place: LadderPlace | null) => void;
}

/**
 * "Put it on a ladder" on the custom exercise form (calisthenics spec 6.5): a ladder of the same family, and where it goes.
 * It then gets a step badge, a target and its own standard like any step.
 */
export function LadderPlacePicker({ family, exerciseId, value, onChange }: Props) {
  const data = useLadderStatuses();
  if (!family || !data) return null;
  const ladders = data.ladders.filter((l) => l.family === family);
  if (ladders.length === 0) return <p className="text-[14px] text-muted">No ladder for this family yet.</p>;
  const ladder = ladders.find((l) => l.id === value?.ladderId);
  const name = (id: string) => data.ctx.exercises.get(id)?.name ?? id;
  const chip = (on: boolean, text: string, onClick: () => void, key = text) => (
    <button key={key} onClick={onClick} aria-pressed={on} className={`min-h-12 rounded-xl px-4 text-left text-[15px] font-semibold ${on ? 'bg-btn text-on-btn' : 'border border-line bg-surface'}`}>{text}</button>
  );
  const steps = ladder ? ladder.steps.filter((s) => s.exerciseId !== exerciseId) : [];
  return (
    <div className="space-y-3" data-testid="ladder-place">
      <div className="flex flex-wrap gap-2">
        {chip(!value, 'Not on a ladder', () => onChange(null))}
        {ladders.map((l) => chip(value?.ladderId === l.id, l.name, () => onChange({ ladderId: l.id, afterStep: l.steps[l.steps.length - 1]?.exerciseId ?? l.id }), l.id))}
      </div>
      {ladder && (
        <div>
          <p className="mb-1.5 text-sm font-semibold text-muted">Where it goes</p>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Where it goes">
            {chip(value?.afterStep === ladder.id, 'First, before every step', () => onChange({ ladderId: ladder.id, afterStep: ladder.id }), 'first')}
            {steps.map((s, i) => chip(value?.afterStep === s.exerciseId, `After step ${i + 1}: ${name(s.exerciseId)}`, () => onChange({ ladderId: ladder.id, afterStep: s.exerciseId }), s.exerciseId))}
          </div>
          <p className="mt-2 text-[13px] text-muted">It takes the range and standard of the step before it, so you move up the same way.</p>
        </div>
      )}
    </div>
  );
}

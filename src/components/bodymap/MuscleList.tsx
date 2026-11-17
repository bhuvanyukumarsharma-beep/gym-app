import { MUSCLES, SEED } from '@/data/seed';
import { GROUP_LABEL } from '@/domain/constants';
import { jointLabel } from '@/domain/pain';
import type { FeltLevel, FeltMap, JointId, MuscleId } from '@/types';

const LEVELS: { level: FeltLevel | 0; label: string }[] = [
  { level: 0, label: 'None' },
  { level: 1, label: 'Light' },
  { level: 2, label: 'Strong' },
];

interface Props {
  mode: 'felt' | 'pain';
  felt?: FeltMap;
  onFelt?: (id: MuscleId, level: FeltLevel | undefined) => void;
  onPain?: (kind: 'muscle' | 'joint', id: MuscleId | JointId) => void;
}

/** The map's fallback (spec 3.4): every region as a row, no precise tapping needed. */
export function MuscleList({ mode, felt = {}, onFelt, onPain }: Props) {
  const groups = [...new Set(MUSCLES.map((m) => m.group))];
  return (
    <div>
      {groups.map((g) => (
        <section key={g} className="mb-3">
          <h3 className="mb-1 text-sm font-semibold text-muted">{GROUP_LABEL[g] ?? g}</h3>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {MUSCLES.filter((m) => m.group === g).map((m) => (
              <li key={m.id} className="flex items-center gap-2 border-b border-line py-1 pl-3 pr-1 last:border-b-0">
                <span className="min-w-0 flex-1 text-[15px]">{m.label}</span>
                {mode === 'felt' ? (
                  <div role="radiogroup" aria-label={m.label} className="flex gap-1">
                    {LEVELS.map((o) => {
                      const on = (felt[m.id] ?? 0) === o.level;
                      return (
                        <button key={o.level} role="radio" aria-checked={on} onClick={() => onFelt?.(m.id, o.level === 0 ? undefined : (o.level as FeltLevel))}
                          className={`h-12 w-[58px] rounded-xl text-[13px] font-semibold ${on ? (o.level === 0 ? 'bg-raised text-ink ring-1 ring-line' : 'bg-btn text-on-btn') : 'text-muted'}`}>
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <button onClick={() => onPain?.('muscle', m.id)} className="h-12 rounded-xl border border-line px-3 text-[13px] font-semibold">Add pain</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {mode === 'pain' && (
        <section className="mb-3">
          <h3 className="mb-1 text-sm font-semibold text-muted">Joints</h3>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {SEED.joints.map((j) => (
              <li key={j.id} className="flex items-center gap-2 border-b border-line py-1 pl-3 pr-1 last:border-b-0">
                <span className="min-w-0 flex-1 text-[15px] capitalize">{jointLabel(j.id, j.sided ? 'both' : null)}</span>
                <button onClick={() => onPain?.('joint', j.id)} className="h-12 rounded-xl border border-line px-3 text-[13px] font-semibold">Add pain</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

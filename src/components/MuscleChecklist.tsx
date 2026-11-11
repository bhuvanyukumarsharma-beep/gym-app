import { MUSCLES } from '@/data/seed';
import { GROUP_LABEL } from '@/domain/constants';
import type { MuscleId } from '@/types';

type Role = 'primary' | 'secondary' | 'none';
const OPTIONS: { role: Role; label: string }[] = [
  { role: 'primary', label: 'Main' },
  { role: 'secondary', label: 'Also' },
  { role: 'none', label: 'None' },
];

interface Props {
  primary: MuscleId[];
  secondary: MuscleId[];
  onChange: (primary: MuscleId[], secondary: MuscleId[]) => void;
  error?: string;
}

/** Pick Main / Also / None for each muscle region. M3 replaces this with the tappable body map (select mode). */
export function MuscleChecklist({ primary, secondary, onChange, error }: Props) {
  const roleOf = (id: MuscleId): Role => (primary.includes(id) ? 'primary' : secondary.includes(id) ? 'secondary' : 'none');
  const set = (id: MuscleId, role: Role) => {
    const p = primary.filter((m) => m !== id);
    const s = secondary.filter((m) => m !== id);
    onChange(role === 'primary' ? [...p, id] : p, role === 'secondary' ? [...s, id] : s);
  };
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
                <div role="radiogroup" aria-label={m.label} className="flex gap-1">
                  {OPTIONS.map((o) => {
                    const on = roleOf(m.id) === o.role;
                    return (
                      <button
                        key={o.role}
                        role="radio"
                        aria-checked={on}
                        onClick={() => set(m.id, o.role)}
                        className={`h-12 w-[54px] rounded-xl text-[13px] font-semibold ${on ? (o.role === 'none' ? 'bg-raised text-ink ring-1 ring-line' : 'bg-btn text-on-btn') : 'text-muted'}`}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {error && <p role="alert" className="text-[13px] font-semibold text-danger">{error}</p>}
    </div>
  );
}

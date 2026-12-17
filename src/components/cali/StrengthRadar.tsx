// The strength profile radar (calisthenics spec 13.4): five axes, levels 1–5, today's levels filled, the previous test as a faint
// outline. Plain SVG with colour tokens only; the same numbers are listed as text beside it for screen readers and quick reading.
import { PROFILE_AREAS, PROFILE_AREA_LABEL, type StrengthProfile } from '@/domain/cali/tests';

const SIZE = 240;
const C = SIZE / 2;
const R = 82;

function point(i: number, level: number): [number, number] {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / PROFILE_AREAS.length;
  const r = (R * Math.max(0, Math.min(5, level))) / 5;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}
const shape = (p: StrengthProfile) => PROFILE_AREAS.map((a, i) => point(i, p[a].level ?? 0).join(',')).join(' ');

/** The radar alone (decorative: the text list carries the numbers). */
export function StrengthRadar({ profile, before }: { profile: StrengthProfile; before?: StrengthProfile | null }) {
  return (
    <svg viewBox={`0 4 ${SIZE} ${SIZE - 24}`} className="mx-auto w-full max-w-[280px]" aria-hidden data-testid="radar">
      {[1, 2, 3, 4, 5].map((lvl) => (
        <polygon key={lvl} points={PROFILE_AREAS.map((_, i) => point(i, lvl).join(',')).join(' ')} fill="none" stroke="var(--line)" strokeWidth={1} />
      ))}
      {PROFILE_AREAS.map((_, i) => {
        const [x, y] = point(i, 5);
        return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="var(--line)" strokeWidth={1} />;
      })}
      {before && <polygon points={shape(before)} fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="4 3" data-testid="radar-before" />}
      <polygon points={shape(profile)} fill="var(--day)" fillOpacity={0.28} stroke="var(--day)" strokeWidth={2.5} strokeLinejoin="round" />
      {PROFILE_AREAS.map((a, i) => {
        const lvl = profile[a].level;
        if (lvl == null) return null;
        const [x, y] = point(i, lvl);
        return <circle key={a} cx={x} cy={y} r={4} fill="var(--day)" />;
      })}
      {PROFILE_AREAS.map((a, i) => {
        const [x, y] = point(i, 6.3);
        return (
          <text key={a} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="var(--ink)" fontSize={13} fontWeight={600}>
            {PROFILE_AREA_LABEL[a]}
          </text>
        );
      })}
    </svg>
  );
}

/** "Pull: 3, Solid" per area; "from your training" when no test gave it; "Not tested" when nothing did. */
export function ProfileList({ profile, levelNames }: { profile: StrengthProfile; levelNames: readonly string[] }) {
  return (
    <ul className="space-y-1 text-[15px]" data-testid="profile-list">
      {PROFILE_AREAS.map((a) => {
        const { level, from } = profile[a];
        return (
          <li key={a} className="flex justify-between gap-3">
            <span className="font-semibold">{PROFILE_AREA_LABEL[a]}</span>
            <span className={level == null ? 'text-muted' : ''}>
              {level == null ? 'Not tested' : `${level}, ${levelNames[level - 1] ?? ''}`}
              {from === 'training' && <span className="text-muted"> · from your training</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

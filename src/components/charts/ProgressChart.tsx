import { Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { ChartEmpty } from './ChartEmpty';
import { formatDateShort } from '@/domain/format';
import type { Metric, SessionPoint } from '@/domain/chart';
import type { IsoDate } from '@/types';

export type ChartMode = 'strength' | 'volume';

interface Props {
  points: SessionPoint[];
  metric: Metric;
  mode: ChartMode;
  /** "kg", "reps", "s" or "m": printed on the axis. */
  unit: string;
  deloads: { from: IsoDate; to: IsoDate }[];
  /** entryId of the tapped point. */
  selected: string | null;
  onSelect: (entryId: string | null) => void;
  /** Practice that is not a workout (greasing the groove), as small grey dots. */
  practice?: { date: IsoDate; best: number }[];
}

const t = (d: IsoDate) => Date.parse(`${d}T12:00:00Z`);
const AXIS = { fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--font-display)' } as const;

interface DotProps { cx?: number; cy?: number; payload?: Row }
interface Row { x: number; entryId: string; value: number | null; topLoadKg: number | null; volumeKg: number; pr: boolean; deload: boolean; practice?: number }

/** A star for a session that set a record, a dot otherwise, with a roomy invisible target so a thumb can hit it. */
function Marker({ cx, cy, payload, selected, onSelect }: DotProps & { selected: string | null; onSelect: (id: string | null) => void }) {
  if (cx == null || cy == null || !payload) return null;
  const on = payload.entryId === selected;
  return (
    <g onClick={() => onSelect(on ? null : payload.entryId)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(on ? null : payload.entryId))} tabIndex={0} aria-pressed={on} style={{ cursor: 'pointer', outline: 'none' }} role="button" aria-label={`${formatDateShort(new Date(payload.x).toISOString().slice(0, 10))}: show sets`}>
      <circle cx={cx} cy={cy} r={16} fill="transparent" />
      {payload.pr ? (
        <path d={starPath(cx, cy, on ? 9 : 7)} fill="var(--day)" stroke="var(--surface)" strokeWidth="1" />
      ) : (
        <circle cx={cx} cy={cy} r={on ? 6 : 4} fill={payload.deload ? 'var(--muted)' : 'var(--day)'} stroke="var(--surface)" strokeWidth="1.5" />
      )}
    </g>
  );
}

function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}

/**
 * The exercise progress chart (spec 4.2). Strength: session e1RM (or best reps / seconds / metres) as a line, with a dot for
 * the top-set load, a star on record sessions and shaded deload weeks. Volume: one bar per session. Tap a point or bar to select it.
 */
export function ProgressChart({ points, metric, mode, unit, deloads, selected, onSelect, practice = [] }: Props) {
  if (points.length < 2) return <ChartEmpty message="Log this exercise twice to see your progress line." />;

  const rows: Row[] = points.map((p) => ({ x: t(p.date), entryId: p.entryId, value: p.value, topLoadKg: p.topLoadKg, volumeKg: p.volumeKg, pr: p.pr, deload: p.deload }));
  if (practice.length > 0) {
    rows.push(...practice.map((p) => ({ x: t(p.date), entryId: `practice:${p.date}`, value: null, topLoadKg: null, volumeKg: 0, pr: false, deload: false, practice: p.best })));
    rows.sort((a, b) => a.x - b.x);
  }
  const xs = rows.map((r) => r.x);
  const domain: [number, number] = [Math.min(...xs) - 86_400_000, Math.max(...xs) + 86_400_000];
  const tick = (v: number) => formatDateShort(new Date(v).toISOString().slice(0, 10));
  const strengthUnit = metric === 'e1rm' ? 'kg' : unit;

  return (
    <div className="h-[230px] w-full" role="img" aria-label={mode === 'volume' ? 'Volume per session' : `Progress line, ${strengthUnit}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart accessibilityLayer={false} data={rows} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="x" type="number" scale="time" domain={domain} tickFormatter={tick} tick={AXIS} stroke="var(--line)" tickCount={4} />
          <YAxis
            tick={AXIS}
            stroke="var(--line)"
            width={44}
            domain={[(min: number) => Math.max(0, Math.floor(min * 0.92)), (max: number) => Math.ceil(max * 1.06)]}
            label={{ value: mode === 'volume' ? 'kg' : strengthUnit, position: 'insideTopLeft', offset: 6, style: AXIS }}
          />
          {mode === 'strength' && deloads.map((s) => <ReferenceArea key={s.from} x1={t(s.from)} x2={t(s.to)} fill="var(--line)" fillOpacity={0.55} ifOverflow="hidden" />)}
          {mode === 'volume' ? (
            <Bar dataKey="volumeKg" fill="var(--day)" barSize={14} radius={[3, 3, 0, 0]} isAnimationActive={false} onClick={(d: unknown) => onSelect((d as Row).entryId === selected ? null : (d as Row).entryId)} cursor="pointer" />
          ) : (
            <>
              {metric === 'e1rm' && <Line dataKey="topLoadKg" stroke="none" dot={{ r: 3, fill: 'var(--muted)', stroke: 'none' }} activeDot={false} isAnimationActive={false} connectNulls={false} />}
              {practice.length > 0 && <Line dataKey="practice" stroke="none" dot={{ r: 2.5, fill: 'var(--muted)', stroke: 'none' }} activeDot={false} isAnimationActive={false} />}
              <Line
                dataKey="value"
                stroke="var(--day)"
                strokeWidth={2.5}
                isAnimationActive={false}
                connectNulls
                dot={(p) => {
                  const d = p as unknown as DotProps;
                  return <Marker key={d.payload?.entryId} cx={d.cx} cy={d.cy} payload={d.payload} selected={selected} onSelect={onSelect} />;
                }}
                activeDot={false}
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

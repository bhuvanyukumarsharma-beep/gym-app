import { Line, LineChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { ChartEmpty } from './ChartEmpty';
import { formatDateShort } from '@/domain/format';
import type { LevelPoint } from '@/domain/cali/ladderView';
import type { IsoDate } from '@/types';

interface Props {
  points: LevelPoint[];
  /** Short step names by index, for the y-axis and the labels on each new step. */
  stepNames: string[];
}

const t = (d: IsoDate) => Date.parse(`${d}T12:00:00Z`);
const AXIS = { fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--font-display)' } as const;
interface Row { x: number; level: number; graduated: boolean; newStep: boolean; stepIdx: number }
interface DotProps { cx?: number; cy?: number; payload?: Row; index?: number }
interface TickProps { x?: number; y?: number; payload?: { value: number } }

/** A step name in up to two short lines, so it fits beside the chart. */
function twoLines(name: string, width = 12): string[] {
  const words = name.split(/\s+/);
  const lines: string[] = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + ' ' + w).length > width) {
      if (lines.length === 2) { lines[1] = `${lines[1]}…`; break; }
      lines.push(w);
    } else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines.map((l) => (l.length > width + 1 ? `${l.slice(0, width)}…` : l));
}

/**
 * The ladder chart (calisthenics spec 12.2): level score (step + progress) after each workout, a filled dot where a step was
 * finished, and the step's name on the first workout of each new step. The y-axis starts at your first logged step
 * (decision C2) and is labelled with step names.
 */
export function LadderChart({ points, stepNames }: Props) {
  if (points.length < 2) return <ChartEmpty message="Log this ladder twice to see your line." />;
  const rows: Row[] = points.map((p) => ({ x: t(p.date), level: p.level, graduated: p.graduated, newStep: p.newStep, stepIdx: p.stepIdx }));
  const xs = rows.map((r) => r.x);
  const lo = Math.min(...rows.map((r) => r.stepIdx)); // the first logged step: a finished step sits at the top of its own band
  const hi = Math.min(stepNames.length, Math.max(...rows.map((r) => Math.floor(r.level))) + 1);
  // Each step is a band between two lines: its name sits in the middle of the band.
  const bands = Array.from({ length: Math.max(1, hi - lo) }, (_, i) => lo + i);
  const name = (v: number) => stepNames[v] ?? '';
  const Tick = ({ x, y, payload }: TickProps) => {
    if (x == null || y == null || !payload) return null;
    const lines = twoLines(name(Math.floor(payload.value)));
    return (
      <text x={x} y={y} textAnchor="end" style={AXIS}>
        {lines.map((l, i) => <tspan key={i} x={x} dy={i === 0 ? (lines.length === 1 ? 4 : -2) : 12}>{l}</tspan>)}
      </text>
    );
  };
  const short = (s: string) => (s.length > 12 ? `${s.slice(0, 11)}…` : s);

  return (
    <div className="h-[240px] w-full" role="img" aria-label={`Ladder level over time, from ${name(lo)} to ${name(Math.floor(rows[rows.length - 1].level))}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer={false} data={rows} margin={{ top: 22, right: 14, bottom: 4, left: 0 }}>
          {[...bands, bands[bands.length - 1] + 1].map((k) => <ReferenceLine key={k} y={k} stroke="var(--line)" strokeDasharray="3 4" />)}
          <XAxis dataKey="x" type="number" scale="time" domain={[Math.min(...xs) - 86_400_000, Math.max(...xs) + 86_400_000]} tickFormatter={(v: number) => formatDateShort(new Date(v).toISOString().slice(0, 10))} tick={AXIS} stroke="var(--line)" tickCount={4} />
          <YAxis type="number" domain={[lo, Math.max(hi, lo + 1)]} ticks={bands.map((k) => k + 0.5)} tick={<Tick />} stroke="var(--line)" width={84} interval={0} />
          <Line
            dataKey="level"
            stroke="var(--day)"
            strokeWidth={2.5}
            isAnimationActive={false}
            activeDot={false}
            dot={(p) => {
              const d = p as unknown as DotProps;
              if (d.cx == null || d.cy == null || !d.payload) return <g key={d.index} />;
              return (
                <g key={d.index}>
                  <circle cx={d.cx} cy={d.cy} r={d.payload.graduated ? 6 : 3.5} fill={d.payload.graduated ? 'var(--day)' : 'var(--surface)'} stroke="var(--day)" strokeWidth={2} />
                  {d.payload.newStep && (
                    <text x={d.cx} y={d.cy - 10} textAnchor="middle" style={{ ...AXIS, fill: 'var(--ink)', fontWeight: 600 }}>{short(name(d.payload.stepIdx))}</text>
                  )}
                </g>
              );
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

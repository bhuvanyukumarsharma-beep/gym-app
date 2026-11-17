import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { ChartEmpty } from './ChartEmpty';
import { formatDateShort } from '@/domain/format';
import type { WeightPoint } from '@/domain/bodytrend';
import type { GoalBandPoint } from '@/domain/profile';
import type { IsoDate } from '@/types';

const AXIS = { fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--font-display)' } as const;
const t = (d: IsoDate) => Date.parse(`${d}T12:00:00Z`);

/**
 * Each weigh-in as a dot and the 7-day average as a line (spec 4.5). The goal band is drawn here once M6 adds a goal.
 */
export function WeightChart({ points, band }: { points: WeightPoint[]; band?: GoalBandPoint[] | null }) {
  if (points.length < 2) return <ChartEmpty message="Add two weigh-ins to see your weight line." />;
  // The goal band is a straight widening from the day the goal was set; every row from then on gets the band at its own date.
  const bandAt = (date: string): [number, number] | undefined => {
    if (!band || band.length < 2 || date < band[0].date) return undefined;
    const span = t(band[1].date) - t(band[0].date);
    const f = span === 0 ? 0 : Math.min(1, (t(date) - t(band[0].date)) / span);
    return [band[0].lo + (band[1].lo - band[0].lo) * f, band[0].hi + (band[1].hi - band[0].hi) * f];
  };
  const rows: { x: number; kg?: number; avg?: number; band?: [number, number] }[] = points.map((p) => ({ x: t(p.date), kg: p.kg, avg: Math.round(p.avg * 100) / 100, band: bandAt(p.date) }));
  if (band && band.length === 2 && band[0].date >= points[0].date && band[0].date <= points[points.length - 1].date && !points.some((p) => p.date === band[0].date)) {
    rows.push({ x: t(band[0].date), band: bandAt(band[0].date) });
    rows.sort((a, b) => a.x - b.x);
  }
  const all = [...points.flatMap((p) => [p.kg, p.avg]), ...rows.flatMap((r) => r.band ?? [])];
  const lo = Math.floor(Math.min(...all) - 0.5);
  const hi = Math.ceil(Math.max(...all) + 0.5);
  const last = points[points.length - 1];
  return (
    <div className="h-[230px] w-full" role="img" aria-label={`Body weight, ${points.length} weigh-ins. Latest 7-day average ${last.avg.toFixed(1)} kg`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart accessibilityLayer={false} data={rows} margin={{ top: 24, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="x" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(v: number) => formatDateShort(new Date(v).toISOString().slice(0, 10)).replace(/ \d{4}$/, '')} tick={AXIS} stroke="var(--line)" tickCount={4} />
          <YAxis tick={AXIS} stroke="var(--line)" width={40} domain={[lo, hi]} label={{ value: 'kg', position: 'insideTopLeft', offset: 6, style: AXIS }} />
          {band && <Area dataKey="band" stroke="none" fill="var(--ok)" fillOpacity={0.18} connectNulls isAnimationActive={false} activeDot={false} />}
          <Line dataKey="kg" stroke="none" dot={{ r: 3, fill: 'var(--muted)', stroke: 'none' }} activeDot={false} isAnimationActive={false} />
          <Line dataKey="avg" stroke="var(--ink)" strokeWidth={2.5} connectNulls dot={false} activeDot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

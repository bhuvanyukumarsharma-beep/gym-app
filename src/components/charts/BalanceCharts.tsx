import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { ChartEmpty } from './ChartEmpty';
import { formatDateShort } from '@/domain/format';
import type { WeekPushPull, WeekSessions } from '@/domain/balance';
import type { WeekColours } from '@/domain/cali/progress';

const AXIS = { fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--font-display)' } as const;
const tick = (d: string) => formatDateShort(d).replace(/ \d{4}$/, '');

/** Workouts per week, stacked by day type (spec 4.4). Push red, pull blue, legs yellow, other grey, as everywhere else; with calisthenics also green full body and violet skills. */
export function SessionsChart({ weeks }: { weeks: WeekSessions[] | WeekColours[] }) {
  const count = (w: WeekSessions | WeekColours) => w.push + w.pull + w.legs + w.other + ('full' in w ? w.full + w.skill : 0);
  const colours = weeks.some((w) => 'full' in w);
  if (weeks.every((w) => count(w) === 0)) return <ChartEmpty message="Finish a workout to see how many you do each week." />;
  const total = [...weeks].reduce((n, w) => n + count(w), 0);
  return (
    <div className="h-[210px] w-full" role="img" aria-label={`Workouts per week for the last ${weeks.length} weeks, ${total} in all, split by ${colours ? 'Push, Pull, Legs, Core and other, Full body and Skills' : 'Push, Pull, Legs and Other'}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart accessibilityLayer={false} data={[...weeks]} margin={{ top: 24, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="weekStart" tickFormatter={tick} tick={AXIS} stroke="var(--line)" interval={1} />
          <YAxis allowDecimals={false} tick={AXIS} stroke="var(--line)" width={30} label={{ value: 'workouts', position: 'insideTopLeft', offset: 6, style: AXIS }} />
          <Bar dataKey="push" stackId="a" fill="var(--push)" isAnimationActive={false} />
          <Bar dataKey="pull" stackId="a" fill="var(--pull)" isAnimationActive={false} />
          <Bar dataKey="legs" stackId="a" fill="var(--legs)" isAnimationActive={false} />
          <Bar dataKey="other" stackId="a" fill="var(--core)" radius={colours ? undefined : [3, 3, 0, 0]} isAnimationActive={false} />
          {colours && <Bar dataKey="full" stackId="a" fill="var(--full)" isAnimationActive={false} />}
          {colours && <Bar dataKey="skill" stackId="a" fill="var(--skill)" radius={[3, 3, 0, 0]} isAnimationActive={false} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Weekly push sets (red) and pull sets (blue) over the last 8 weeks. Direct labels instead of a legend. */
export function PushPullChart({ weeks }: { weeks: WeekPushPull[] }) {
  if (weeks.every((w) => w.push + w.pull === 0)) return <ChartEmpty message="Log some push and pull exercises to compare them." />;
  const last = weeks[weeks.length - 1];
  return (
    <div className="h-[210px] w-full" role="img" aria-label={`Push sets and pull sets per week. This week: ${last.push} push, ${last.pull} pull`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer={false} data={weeks} margin={{ top: 24, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="weekStart" tickFormatter={tick} tick={AXIS} stroke="var(--line)" interval={1} />
          <YAxis tick={AXIS} stroke="var(--line)" width={30} label={{ value: 'sets', position: 'insideTopLeft', offset: 6, style: AXIS }} />
          <Line dataKey="push" stroke="var(--push)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--push)', stroke: 'none' }} isAnimationActive={false} />
          <Line dataKey="pull" stroke="var(--pull)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--pull)', stroke: 'none' }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

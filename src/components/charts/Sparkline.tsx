/** A tiny trend line for list rows. Drawn directly (not with Recharts) so a long list stays light. */
export function Sparkline({ values, width = 76, height = 28 }: { values: readonly number[]; width?: number; height?: number }) {
  const pad = 3;
  if (values.length < 2) {
    // Not enough history: a flat dashed line says "nothing to compare yet" without leaving a gap.
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Not enough sessions for a trend line yet">
        <line x1={pad} x2={width - pad} y1={height / 2} y2={height / 2} stroke="var(--line)" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" />
      </svg>
    );
  }
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (width - 2 * pad)) / (values.length - 1);
  const y = (v: number) => height - pad - ((v - lo) / span) * (height - 2 * pad);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Last ${values.length} sessions, from ${values[0]} to ${values[values.length - 1]}`}>
      <polyline points={points} fill="none" stroke="var(--day)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="2.6" fill="var(--day)" />
    </svg>
  );
}

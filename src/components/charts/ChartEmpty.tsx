/** What a chart shows when there is nothing to draw yet: a plain sentence about what to do next. Never a blank area. */
export function ChartEmpty({ message, height = 160 }: { message: string; height?: number }) {
  return (
    <div role="status" className="grid place-items-center rounded-2xl border border-dashed border-line px-6 text-center text-[15px] text-muted" style={{ minHeight: height }}>
      {message}
    </div>
  );
}

// Scenery for the calisthenics pictograms (C8): the bar, rings, wall, pole, parallettes and benches the figure holds or stands on.
// Same drawing classes as the equipment drawings (.f .t .pad .wt .bnd), and the same capsule look as the gym pictograms' benches.
import type { P } from './figure';

export const Slab = ({ a, b, w = 5 }: { a: P; b: P; w?: number }) => {
  const d = `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  return (
    <g>
      <path className="o" d={d} strokeWidth={w + 2.4} />
      <path className="b" d={d} strokeWidth={w} />
    </g>
  );
};
const Post = ({ x, y1, y2 }: { x: number; y1: number; y2: number }) => <path className="f" d={`M${x} ${y1}V${y2}`} />;

/** A pull-up bar at height `y`, from x1 to x2, with the tops of its two uprights. `up`: the uprights rise from the bar instead,
 * so they don't cross a body held level under it (levers). */
export const Bar = ({ y, x1 = 34, x2 = 90, up = false }: { y: number; x1?: number; x2?: number; up?: boolean }) => (
  <g>
    <Post x={x1 + 2} y1={up ? 2 : y} y2={up ? y : y + 16} />
    <Post x={x2 - 2} y1={up ? 2 : y} y2={up ? y : y + 16} />
    <Slab a={[x1, y]} b={[x2, y]} w={3} />
  </g>
);

/** A bar standing on the floor at height `y` (a low bar for rows, the bars of a dip station). */
export const StandBar = ({ y, x1, x2 }: { y: number; x1: number; x2: number }) => (
  <g>
    <Slab a={[x1, y]} b={[x2, y]} w={3} />
    <Post x={x1 + 2} y1={y + 2} y2={82} />
    <Post x={x2 - 2} y1={y + 2} y2={82} />
  </g>
);

/** One gymnastic ring at `at` (its bottom where the hand grips), hanging on a strap from the top of the canvas. */
export const Ring = ({ at, top = 2 }: { at: P; top?: number }) => (
  <g>
    <path className="t" d={`M${at[0]} ${top}V${at[1] - 9}`} />
    <circle className="f" cx={at[0]} cy={at[1] - 4.5} r={4.5} strokeWidth={2.4} />
  </g>
);

/** A wall: its face at x, drawn on the side away from the figure. */
export const Wall = ({ x, side = 1, top = 2 }: { x: number; side?: 1 | -1; top?: number }) => {
  const w = 10 * side;
  return (
    <g>
      <rect className="pad" x={Math.min(x, x + w)} y={top} width={10} height={82 - top} rx={1} />
      {[18, 38, 58].map((y) => <path key={y} className="t" d={`M${x} ${y}H${x + w}`} />)}
    </g>
  );
};

/** A vertical pole at x, fixed at the top of the canvas and the floor. */
export const Pole = ({ x }: { x: number }) => <path className="f" d={`M${x} 2V82`} strokeWidth={4} />;

/** Parallettes seen from the side: a low bar at height `y` (the hands go on top), from x1 to x2. */
export const Parallettes = ({ x1, x2, y = 70 }: { x1: number; x2: number; y?: number }) => (
  <g>
    <Slab a={[x1, y]} b={[x2, y]} w={2.6} />
    <path className="f" d={`M${x1 + 3} ${y + 2}V82M${x2 - 3} ${y + 2}V82`} />
  </g>
);

/** A bench seen from the side, its top at y. */
export const Bench = ({ x1, x2, y = 62 }: { x1: number; x2: number; y?: number }) => (
  <g>
    <Slab a={[x1, y]} b={[x2, y]} w={5} />
    <Post x={x1 + 5} y1={y + 2} y2={82} />
    <Post x={x2 - 5} y1={y + 2} y2={82} />
  </g>
);

/** A box or step, its top at y. */
export const Box = ({ x1, x2, y }: { x1: number; x2: number; y: number }) => <rect className="pad" x={x1} y={y} width={x2 - x1} height={82 - y} rx={2} />;

/** A mat on the floor. */
export const Mat = ({ x1, x2 }: { x1: number; x2: number }) => <rect className="pad" x={x1} y={79} width={x2 - x1} height={3.4} rx={1.7} />;

/** A slider or towel under a hand or foot. */
export const SliderPad = ({ at }: { at: P }) => <ellipse className="pad" cx={at[0]} cy={at[1] + 1} rx={6} ry={2} />;

/** A band held in both hands (a band shoulder dislocate). */
export const BandLine = ({ a, b }: { a: P; b: P }) => <path className="bnd" d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} strokeWidth={2.4} />;

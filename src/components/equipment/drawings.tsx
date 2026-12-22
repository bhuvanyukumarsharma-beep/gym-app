import type { ReactNode } from 'react';

// Original line drawings, 120 x 90 viewBox, side or front view, one per apparatus id.
// Style grammar: .f = frame, .t = thin detail, .pad = padding, .wt = weights (tinted by the day colour),
// .bnd = band, .gnd = floor. Keep new drawings in the same grammar so the set looks like one family.

const Plt = ({ x, y, w, h, rot, cx, cy }: { x: number; y: number; w: number; h: number; rot?: number; cx?: number; cy?: number }) => (
  <rect className="wt" x={x} y={y} width={w} height={h} rx={1.5} transform={rot ? `rotate(${rot} ${cx ?? x + w / 2} ${cy ?? y + h / 2})` : undefined} />
);
const Pad = ({ x, y, w, h, r = 3, rot, cx, cy }: { x: number; y: number; w: number; h: number; r?: number; rot?: number; cx?: number; cy?: number }) => (
  <rect className="pad" x={x} y={y} width={w} height={h} rx={r} transform={rot ? `rotate(${rot} ${cx ?? x + w / 2} ${cy ?? y + h / 2})` : undefined} />
);
const Disc = ({ cx, cy, r }: { cx: number; cy: number; r: number }) => (
  <g>
    <circle className="wt" cx={cx} cy={cy} r={r} />
    <circle className="f" cx={cx} cy={cy} r={Math.max(2, r * 0.22)} strokeWidth={1.8} />
  </g>
);
const Stack = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <g>
    <rect className="wt" x={x} y={y} width={w} height={h} rx={2} />
    {[1, 2, 3, 4].map((i) => (
      <path key={i} className="t" d={`M${x + 2} ${y + (h * i) / 5}H${x + w - 2}`} />
    ))}
  </g>
);
const Knob = ({ cx, cy, r = 3 }: { cx: number; cy: number; r?: number }) => <circle className="pad" cx={cx} cy={cy} r={r} />;

export interface Drawing {
  node: ReactNode;
  /** true = no floor line (hand-held implements) */
  float?: boolean;
}

export const DRAWINGS: Record<string, Drawing> = {
  // ---------- free weights ----------
  barbell: {
    float: true,
    node: (
      <g>
        <path className="f" d="M6 45H114" />
        <Plt x={18} y={20} w={8} h={50} />
        <Plt x={27} y={26} w={7} h={38} />
        <Plt x={35} y={32} w={5} h={26} />
        <Plt x={94} y={20} w={8} h={50} />
        <Plt x={86} y={26} w={7} h={38} />
        <Plt x={80} y={32} w={5} h={26} />
        <Pad x={43} y={41} w={4} h={8} r={1} />
        <Pad x={73} y={41} w={4} h={8} r={1} />
      </g>
    ),
  },
  ez_bar: {
    float: true,
    node: (
      <g>
        <path className="f" d="M8 45H36L44 36L54 54L64 36L74 54L82 45H112" />
        <Plt x={14} y={28} w={7} h={34} />
        <Plt x={22} y={33} w={5} h={24} />
        <Plt x={99} y={28} w={7} h={34} />
        <Plt x={93} y={33} w={5} h={24} />
      </g>
    ),
  },
  trap_bar: {
    float: true,
    node: (
      <g>
        <path className="f" d="M34 20H86L106 45L86 70H34L14 45Z" />
        <path className="f" d="M44 36H76M44 54H76" />
        <Plt x={4} y={32} w={7} h={26} />
        <Plt x={109} y={32} w={7} h={26} />
      </g>
    ),
  },
  dumbbells: {
    float: true,
    node: (
      <g>
        <path className="f" d="M36 30H84M36 62H84" />
        <Plt x={18} y={17} w={10} h={26} />
        <Plt x={28} y={22} w={8} h={16} />
        <Plt x={84} y={22} w={8} h={16} />
        <Plt x={92} y={17} w={10} h={26} />
        <Plt x={18} y={49} w={10} h={26} />
        <Plt x={28} y={54} w={8} h={16} />
        <Plt x={84} y={54} w={8} h={16} />
        <Plt x={92} y={49} w={10} h={26} />
      </g>
    ),
  },
  kettlebell: {
    node: (
      <g>
        <circle className="wt" cx={60} cy={56} r={24} />
        <path className="f" d="M47 38C44 12 76 12 73 38" strokeWidth={4} />
        <path className="t" d="M46 76H74" />
      </g>
    ),
  },
  plates: {
    float: true,
    node: (
      <g>
        <circle className="wt" cx={60} cy={45} r={36} />
        <circle className="t" cx={60} cy={45} r={27} />
        <circle className="f" cx={60} cy={45} r={7} />
        <circle className="f" cx={60} cy={22} r={4.5} />
        <circle className="f" cx={40} cy={56} r={4.5} />
        <circle className="f" cx={80} cy={56} r={4.5} />
      </g>
    ),
  },
  band: {
    float: true,
    node: (
      <g>
        <path className="bnd" d="M20 46C20 22 46 16 60 34C74 52 100 68 100 44C100 20 74 24 60 40C46 56 20 70 20 46Z" />
        <Pad x={8} y={36} w={9} h={20} r={4} />
        <Pad x={103} y={34} w={9} h={20} r={4} />
      </g>
    ),
  },

  // ---------- benches, racks ----------
  flat_bench: {
    node: (
      <g>
        <path className="f" d="M32 50V82M88 50V82M22 82H42M78 82H98M32 66H88" />
        <Pad x={12} y={38} w={96} h={12} r={6} />
      </g>
    ),
  },
  incline_bench: {
    node: (
      <g>
        <path className="f" d="M70 62V82M94 62V82M60 82H80M86 82H102M50 48L76 68" />
        <Pad x={62} y={52} w={36} h={10} r={4} />
        <Pad x={22} y={31} w={50} h={11} r={4} rot={48} cx={46} cy={36} />
      </g>
    ),
  },
  decline_bench: {
    node: (
      <g>
        <path className="f" d="M26 58V82M88 40V82M16 82H36M78 82H98" />
        <Pad x={12} y={39} w={86} h={11} r={4} rot={-16} cx={55} cy={44} />
        <Knob cx={104} cy={30} r={5} />
        <Knob cx={104} cy={44} r={5} />
      </g>
    ),
  },
  squat_rack: {
    node: (
      <g>
        <path className="f" d="M30 8V82M90 8V82M30 8H90M20 82H40M80 82H100M30 64H46M90 64H74M30 36H40M90 36H80" />
        <path className="f" d="M8 34H112" />
        <Plt x={10} y={14} w={7} h={40} />
        <Plt x={18} y={19} w={6} h={30} />
        <Plt x={103} y={14} w={7} h={40} />
        <Plt x={96} y={19} w={6} h={30} />
      </g>
    ),
  },
  smith: {
    node: (
      <g>
        <Pad x={26} y={8} w={8} h={74} r={2} />
        <Pad x={86} y={8} w={8} h={74} r={2} />
        <path className="f" d="M34 8H86M18 82H44M76 82H102M34 60H44M86 60H76" />
        <path className="f" d="M8 40H112" />
        <Pad x={30} y={36} w={8} h={8} r={1} />
        <Pad x={82} y={36} w={8} h={8} r={1} />
        <Plt x={9} y={22} w={7} h={36} />
        <Plt x={104} y={22} w={7} h={36} />
      </g>
    ),
  },
  landmine: {
    node: (
      <g>
        <Pad x={8} y={70} w={22} h={10} r={3} />
        <path className="f" d="M22 72L90 22" strokeWidth={4} />
        <Plt x={72} y={14} w={6} h={32} rot={-37} cx={75} cy={30} />
        <Plt x={80} y={9} w={6} h={32} rot={-37} cx={83} cy={25} />
      </g>
    ),
  },
  preacher_bench: {
    node: (
      <g>
        <path className="f" d="M38 54L52 82M58 62V82M80 66V82M44 82H64M70 82H90M24 22L20 14M34 20L38 12" />
        <Pad x={16} y={33} w={52} h={12} r={4} rot={30} cx={42} cy={39} />
        <Pad x={66} y={56} w={30} h={10} r={4} />
      </g>
    ),
  },
  step_box: {
    node: (
      <g>
        <Pad x={16} y={44} w={64} h={36} r={2} />
        <path className="pad" d="M16 44L32 30H96L80 44Z" />
        <path className="pad" d="M80 44L96 30V66L80 80Z" />
        <path className="t" d="M28 60H68" />
      </g>
    ),
  },
  floor_mat: {
    float: true,
    node: (
      <g>
        <Pad x={8} y={46} w={104} h={18} r={9} />
        <path className="t" d="M22 55H98" />
        <path className="gnd" d="M14 70H106" />
      </g>
    ),
  },

  // ---------- cables ----------
  cable_crossover: {
    node: (
      <g>
        <Stack x={14} y={22} w={16} h={56} />
        <Stack x={90} y={22} w={16} h={56} />
        <path className="f" d="M10 82V8H34V82M86 82V8H110V82M10 8H110" />
        <Knob cx={38} cy={26} r={4.5} />
        <Knob cx={82} cy={26} r={4.5} />
        <path className="t" d="M38 31L44 56M82 31L76 56" />
        <Knob cx={45} cy={58} r={3} />
        <Knob cx={75} cy={58} r={3} />
      </g>
    ),
  },
  cable_station: {
    node: (
      <g>
        <Stack x={26} y={32} w={20} h={46} />
        <path className="f" d="M22 82V8H50V82" />
        <Pad x={18} y={18} w={36} h={9} r={3} />
        <path className="f" d="M54 23H62" />
        <Knob cx={66} cy={23} r={5.5} />
        <path className="t" d="M66 29V56" />
        <path className="f" d="M66 56L58 68M66 56L74 68" />
        <Knob cx={57} cy={70} r={3.5} />
        <Knob cx={75} cy={70} r={3.5} />
      </g>
    ),
  },
  lat_pulldown: {
    node: (
      <g>
        <Stack x={94} y={30} w={16} h={48} />
        <path className="f" d="M90 8V82M90 10H44" />
        <Knob cx={44} cy={14} r={5} />
        <path className="t" d="M44 19V32" />
        <path className="f" d="M20 34H68M20 34V42M68 34V42" />
        <Pad x={38} y={66} w={30} h={9} r={4} />
        <Pad x={44} y={50} w={26} h={8} r={4} />
        <path className="f" d="M54 75V82M70 54H78V82M40 82H68" />
      </g>
    ),
  },
  seated_row_cable: {
    node: (
      <g>
        <Stack x={96} y={30} w={14} h={48} />
        <path className="f" d="M92 20V82M6 78H92" />
        <Knob cx={90} cy={64} r={4} />
        <path className="t" d="M88 64L52 60" />
        <path className="f" d="M52 60L44 52M52 60L44 68" />
        <Pad x={10} y={62} w={28} h={9} r={4} />
        <path className="f" d="M24 71V78" />
        <Pad x={64} y={52} w={7} h={26} r={2} rot={-12} />
      </g>
    ),
  },

  // ---------- pin-loaded machines ----------
  chest_press_machine: {
    node: (
      <g>
        <Stack x={92} y={18} w={16} h={62} />
        <path className="f" d="M72 14V82M12 82H108M38 70V82" />
        <Pad x={18} y={24} w={9} h={36} r={4} rot={-6} />
        <Pad x={18} y={62} w={32} h={9} r={4} />
        <path className="f" d="M72 42L48 38" />
        <Knob cx={46} cy={38} r={4} />
        <path className="t" d="M72 42L92 30" />
      </g>
    ),
  },
  pec_deck: {
    node: (
      <g>
        <path className="f" d="M60 82V12M50 82H70" />
        <Stack x={53} y={12} w={14} h={22} />
        <Pad x={20} y={24} w={9} h={34} r={4} />
        <Pad x={91} y={24} w={9} h={34} r={4} />
        <path className="f" d="M29 30L53 26M91 30L67 26" />
        <Pad x={48} y={38} w={24} h={26} r={4} />
        <Pad x={44} y={64} w={32} h={9} r={4} />
      </g>
    ),
  },
  shoulder_press_machine: {
    node: (
      <g>
        <Stack x={92} y={18} w={16} h={62} />
        <path className="f" d="M72 20V82M12 82H108M38 71V82" />
        <Pad x={20} y={28} w={9} h={34} r={4} />
        <Pad x={18} y={63} w={32} h={9} r={4} />
        <path className="f" d="M72 34L46 14" />
        <Knob cx={45} cy={13} r={4} />
        <path className="t" d="M72 30L92 24" />
      </g>
    ),
  },
  lateral_raise_machine: {
    node: (
      <g>
        <path className="f" d="M60 70V82M46 82H74" />
        <Pad x={46} y={62} w={28} h={9} r={4} />
        <Pad x={52} y={28} w={16} h={30} r={4} />
        <path className="f" d="M47 38L28 30M73 38L92 30" />
        <Pad x={12} y={20} w={14} h={18} r={5} rot={-20} />
        <Pad x={94} y={20} w={14} h={18} r={5} rot={20} />
        <Knob cx={47} cy={38} r={3.5} />
        <Knob cx={73} cy={38} r={3.5} />
      </g>
    ),
  },
  row_machine: {
    node: (
      <g>
        <Stack x={94} y={28} w={16} h={50} />
        <path className="f" d="M28 12V82M12 82H110M64 70V82" />
        <Pad x={30} y={26} w={9} h={32} r={4} />
        <path className="f" d="M28 44H12" />
        <Knob cx={11} cy={44} r={3.5} />
        <path className="t" d="M39 48L94 48" />
        <Pad x={46} y={62} w={32} h={9} r={4} />
      </g>
    ),
  },
  assist_machine: {
    node: (
      <g>
        <Stack x={94} y={22} w={16} h={56} />
        <path className="f" d="M90 8V82M20 12H90M28 12V28M60 12V28M12 82H108" />
        <Pad x={28} y={58} w={36} h={9} r={4} />
        <path className="t" d="M64 62H90" />
        <path className="f" d="M46 67V82" />
      </g>
    ),
  },
  dip_machine: {
    node: (
      <g>
        <Stack x={94} y={20} w={14} h={56} />
        <path className="f" d="M72 20V82M12 82H108M40 69V82" />
        <Pad x={18} y={28} w={9} h={32} r={4} />
        <Pad x={22} y={60} w={34} h={9} r={4} />
        <path className="f" d="M72 30L92 24" />
        <Pad x={62} y={32} w={7} h={22} r={3} />
        <path className="f" d="M69 38L72 30" />
      </g>
    ),
  },
  arm_machine: {
    node: (
      <g>
        <Stack x={94} y={24} w={14} h={52} />
        <path className="f" d="M70 40V82M12 82H108M38 68V82" />
        <Pad x={14} y={34} w={9} h={28} r={4} />
        <Pad x={18} y={60} w={32} h={9} r={4} />
        <Pad x={38} y={34} w={30} h={9} r={4} rot={22} cx={53} cy={38} />
        <path className="f" d="M70 40L86 58" />
        <Knob cx={86} cy={58} r={4} />
        <path className="t" d="M70 40L94 30" />
      </g>
    ),
  },
  leg_press_seated: {
    node: (
      <g>
        <Stack x={96} y={20} w={14} h={58} />
        <path className="f" d="M10 82H112M30 74V82M82 56V70L96 78" />
        <Pad x={14} y={34} w={9} h={34} r={4} rot={14} />
        <Pad x={18} y={66} w={30} h={9} r={4} />
        <Pad x={78} y={20} w={7} h={36} r={3} />
        <path className="t" d="M48 62L78 50" />
      </g>
    ),
  },
  leg_extension_machine: {
    node: (
      <g>
        <Stack x={4} y={34} w={14} h={44} />
        <path className="f" d="M22 82H100M42 72V82M60 62L84 66" />
        <Pad x={20} y={26} w={9} h={36} r={4} rot={6} />
        <Pad x={22} y={62} w={36} h={9} r={4} />
        <Pad x={78} y={58} w={9} h={22} r={4} rot={-8} />
        <Knob cx={60} cy={63} r={3.5} />
      </g>
    ),
  },
  leg_curl_lying: {
    node: (
      <g>
        <Stack x={100} y={40} w={12} h={38} />
        <path className="f" d="M28 60V82M70 60V82M18 82H38M60 82H80M84 62L94 46" />
        <Pad x={16} y={50} w={68} h={10} r={5} />
        <Pad x={40} y={44} w={14} h={7} r={3} />
        <Knob cx={94} cy={44} r={6} />
        <Knob cx={84} cy={62} r={3.5} />
      </g>
    ),
  },
  leg_curl_seated: {
    node: (
      <g>
        <Stack x={98} y={34} w={12} h={44} />
        <path className="f" d="M10 82H110M30 70V82M64 76L86 60M70 52H84" />
        <Pad x={16} y={30} w={9} h={34} r={4} rot={8} />
        <Pad x={20} y={62} w={32} h={9} r={4} />
        <Pad x={42} y={46} w={30} h={8} r={4} />
        <Knob cx={64} cy={76} r={5.5} />
      </g>
    ),
  },
  leg_curl_standing: {
    node: (
      <g>
        <Stack x={98} y={34} w={12} h={44} />
        <path className="f" d="M56 12V82M10 82H110M56 56L82 68M56 16H80" />
        <Pad x={30} y={30} w={30} h={10} r={4} rot={-34} cx={45} cy={35} />
        <Knob cx={84} cy={70} r={5.5} />
        <Pad x={60} y={76} w={30} h={5} r={2} />
      </g>
    ),
  },
  hip_abductor: {
    node: (
      <g>
        <path className="f" d="M60 72V82M44 82H76" />
        <Stack x={53} y={10} w={14} h={22} />
        <Pad x={48} y={34} w={24} h={26} r={4} />
        <Pad x={42} y={62} w={36} h={9} r={4} />
        <path className="f" d="M50 64L26 52M70 64L94 52" />
        <Pad x={12} y={34} w={11} h={28} r={4} />
        <Pad x={97} y={34} w={11} h={28} r={4} />
        <Knob cx={50} cy={64} r={3.5} />
        <Knob cx={70} cy={64} r={3.5} />
      </g>
    ),
  },
  calf_raise_standing: {
    node: (
      <g>
        <Stack x={96} y={22} w={14} h={54} />
        <path className="f" d="M58 12V74M26 82H94M64 30H96" />
        <Pad x={38} y={18} w={40} h={9} r={4} />
        <Pad x={44} y={29} w={28} h={6} r={3} />
        <Pad x={30} y={74} w={60} h={8} r={3} />
        <Pad x={44} y={66} w={32} h={8} r={3} />
      </g>
    ),
  },
  calf_raise_seated: {
    node: (
      <g>
        <path className="f" d="M30 60V82M10 82H110M82 40H100M100 40V70" />
        <Pad x={16} y={52} w={28} h={9} r={4} />
        <Pad x={48} y={34} w={32} h={9} r={4} rot={-6} />
        <Pad x={66} y={70} w={30} h={6} r={3} />
        <Disc cx={100} cy={58} r={11} />
      </g>
    ),
  },
  hip_thrust_machine: {
    node: (
      <g>
        <path className="f" d="M22 58V82M6 82H114M74 42L98 52" />
        <Pad x={8} y={46} w={30} h={12} r={5} />
        <Pad x={54} y={34} w={22} h={9} r={4} />
        <Pad x={50} y={74} w={30} h={5} r={2} />
        <Knob cx={98} cy={52} r={3.5} />
        <Disc cx={102} cy={66} r={11} />
      </g>
    ),
  },
  ab_crunch_machine: {
    node: (
      <g>
        <Stack x={94} y={24} w={14} h={54} />
        <path className="f" d="M12 82H108M40 70V82M50 30L74 26M74 26L94 40" />
        <Pad x={22} y={30} w={9} h={30} r={4} rot={-8} />
        <Pad x={24} y={61} w={32} h={9} r={4} />
        <Pad x={44} y={22} w={9} h={20} r={4} rot={-10} />
        <Knob cx={74} cy={26} r={3.5} />
      </g>
    ),
  },

  // ---------- plate-loaded machines ----------
  plate_loaded_machine: {
    node: (
      <g>
        <path className="f" d="M62 20V82M10 82H112M36 71V82M62 40L40 36M62 40L88 52" />
        <Pad x={16} y={26} w={9} h={34} r={4} rot={-6} />
        <Pad x={14} y={63} w={32} h={9} r={4} />
        <Knob cx={38} cy={36} r={4} />
        <Disc cx={94} cy={58} r={16} />
      </g>
    ),
  },
  tbar_row_machine: {
    node: (
      <g>
        <path className="f" d="M6 82H112M84 56V82M84 56L40 66M40 66L32 59M40 66L32 73" />
        <Pad x={14} y={22} w={10} h={34} r={4} rot={-24} />
        <path className="f" d="M26 52L44 82" />
        <Disc cx={98} cy={50} r={14} />
      </g>
    ),
  },
  leg_press_45: {
    node: (
      <g>
        <path className="f" d="M10 76L88 24M18 82L94 32M10 82H20" />
        <Pad x={8} y={56} w={36} h={10} r={4} rot={-35} />
        <Pad x={72} y={18} w={7} h={34} r={3} rot={-35} />
        <Disc cx={70} cy={60} r={13} />
      </g>
    ),
  },
  hack_squat: {
    node: (
      <g>
        <path className="f" d="M16 82H108M70 62L84 82" />
        <path className="t" d="M22 16L56 74" />
        <Pad x={24} y={30} w={52} h={9} r={4} rot={58} cx={50} cy={42} />
        <Pad x={22} y={10} w={16} h={9} r={4} />
        <Pad x={54} y={68} w={36} h={7} r={3} rot={-18} />
        <Disc cx={26} cy={62} r={13} />
      </g>
    ),
  },
  pendulum_squat: {
    node: (
      <g>
        <path className="f" d="M96 16V82M20 82H112M96 16L50 52M96 16L104 38" />
        <Knob cx={96} cy={16} r={5} />
        <Pad x={38} y={44} w={18} h={10} r={4} rot={40} />
        <Pad x={28} y={70} w={46} h={7} r={3} />
        <Disc cx={104} cy={50} r={10} />
      </g>
    ),
  },
  belt_squat: {
    node: (
      <g>
        <path className="f" d="M96 18V82M10 82H112M96 32H58M54 32V46M60 32V46" />
        <Pad x={12} y={62} w={30} h={9} r={3} />
        <Pad x={62} y={62} w={30} h={9} r={3} />
        <Pad x={46} y={46} w={20} h={9} r={4} />
        <path className="f" d="M26 71V82M76 71V82" />
        <Disc cx={106} cy={52} r={9} />
      </g>
    ),
  },

  // ---------- bars and stations ----------
  pullup_bar: {
    node: (
      <g>
        <path className="f" d="M22 12V82M98 12V82M12 82H32M88 82H108" />
        <path className="f" d="M14 14H106" strokeWidth={4.5} />
        <Pad x={40} y={14} w={6} h={16} r={3} />
        <Pad x={74} y={14} w={6} h={16} r={3} />
        <path className="t" d="M22 56H98" />
      </g>
    ),
  },
  dip_station: {
    node: (
      <g>
        <path className="t" d="M44 30H106M44 30V82M106 30V82" />
        <path className="f" d="M26 40H96M32 40V82M92 40V82M20 82H42M82 82H102" />
      </g>
    ),
  },
  captains_chair: {
    node: (
      <g>
        <path className="f" d="M50 58V82M20 82H84M74 38V82" />
        <Pad x={40} y={8} w={12} h={50} r={5} />
        <Pad x={56} y={34} w={24} h={8} r={4} />
        <Knob cx={78} cy={26} r={3.5} />
        <path className="f" d="M78 26V34" />
      </g>
    ),
  },
  roman_chair: {
    node: (
      <g>
        <path className="f" d="M10 82H74M64 82V52L52 36M26 82L52 40" />
        <Pad x={44} y={22} w={10} h={26} r={4} rot={38} />
        <Pad x={26} y={58} w={24} h={8} r={4} rot={38} />
        <Knob cx={22} cy={76} r={4.5} />
      </g>
    ),
  },
  ghr_station: {
    node: (
      <g>
        <path className="f" d="M10 82H96M72 46V82M24 70V82" />
        <Pad x={12} y={62} w={30} h={8} r={3} />
        <Pad x={42} y={50} w={8} h={14} r={3} />
        <Pad x={58} y={34} w={28} h={10} r={5} rot={-18} />
        <Knob cx={36} cy={56} r={4} />
      </g>
    ),
  },
  reverse_hyper: {
    node: (
      <g>
        <path className="f" d="M20 46V82M58 46V82M10 82H70M74 52L88 76" />
        <Pad x={10} y={36} w={62} h={10} r={5} />
        <Knob cx={74} cy={52} r={4.5} />
        <Pad x={82} y={72} w={20} h={7} r={3} />
        <Disc cx={104} cy={60} r={9} />
      </g>
    ),
  },
  hip_thrust_bench: {
    node: (
      <g>
        <path className="f" d="M12 54V82M32 54V82M4 82H40M100 82H110" />
        <Pad x={8} y={42} w={30} h={12} r={5} />
        <circle className="wt" cx={72} cy={58} r={17} />
        <circle className="f" cx={72} cy={58} r={4} strokeWidth={1.8} />
        <Pad x={62} y={36} w={20} h={10} r={5} />
      </g>
    ),
  },
  ab_wheel: {
    float: true,
    node: (
      <g>
        <ellipse className="wt" cx={60} cy={46} rx={13} ry={30} />
        <ellipse className="f" cx={60} cy={46} rx={4} ry={10} strokeWidth={1.8} />
        <path className="f" d="M24 46H96" />
        <Pad x={8} y={39} w={16} h={14} r={5} />
        <Pad x={96} y={39} w={16} h={14} r={5} />
      </g>
    ),
  },
  wrist_roller: {
    float: true,
    node: (
      <g>
        <path className="f" d="M22 24H98" strokeWidth={4.5} />
        <Pad x={12} y={17} w={12} h={14} r={4} />
        <Pad x={96} y={17} w={12} h={14} r={4} />
        <path className="t" d="M60 26V56" />
        <Disc cx={60} cy={68} r={14} />
      </g>
    ),
  },

  // ---------- calisthenics (C8) ----------
  wall: {
    node: (
      <g>
        <rect className="pad" x={64} y={6} width={40} height={76} rx={1.5} />
        {[18, 30, 42, 54, 66].map((y) => <path key={y} className="t" d={`M64 ${y}H104`} />)}
        {[6, 18, 30, 42, 54, 66].map((y, i) => (
          <path key={y} className="t" d={i % 2 ? `M76 ${y}V${y + 12}M96 ${y}V${y + 12}` : `M86 ${y}V${y + 12}`} />
        ))}
        <Pad x={16} y={76} w={44} h={6} r={3} />
      </g>
    ),
  },
  low_bar: {
    node: (
      <g>
        <path className="f" d="M28 30V82M92 30V82M18 82H38M82 82H102" />
        <path className="t" d="M28 34H34M92 34H86M28 64H34M92 64H86" />
        <path className="f" d="M14 48H106" strokeWidth={4.5} />
        <path className="t" d="M110 48V82M107 48H113M107 82H113" />
      </g>
    ),
  },
  rings: {
    node: (
      <g>
        <path className="f" d="M14 8H106" strokeWidth={4.5} />
        <path className="f" d="M42 9V48M78 9V48" />
        <Pad x={39} y={28} w={6} h={9} r={1.5} />
        <Pad x={75} y={28} w={6} h={9} r={1.5} />
        <circle className="f" cx={42} cy={58} r={10} strokeWidth={4.2} />
        <circle className="f" cx={78} cy={58} r={10} strokeWidth={4.2} />
      </g>
    ),
  },
  parallettes: {
    node: (
      <g>
        <path className="t" d="M40 50V62M90 50V62" />
        <path className="f" d="M34 50H96" strokeWidth={4.5} />
        <Pad x={32} y={60} w={16} h={5} r={2} />
        <Pad x={82} y={60} w={16} h={5} r={2} />
        <path className="f" d="M24 66V77M80 66V77" />
        <path className="f" d="M16 66H88" strokeWidth={4.5} />
        <Pad x={14} y={76} w={20} h={6} r={2} />
        <Pad x={70} y={76} w={20} h={6} r={2} />
      </g>
    ),
  },
  weight_vest: {
    float: true,
    node: (
      <g>
        <path className="pad" d="M38 10L50 16H70L82 10L96 22V80H24V22Z" />
        <path className="f" d="M50 16C52 30 68 30 70 16" />
        <path className="t" d="M60 30V80" />
        <Plt x={31} y={38} w={22} h={14} />
        <Plt x={67} y={38} w={22} h={14} />
        <Plt x={31} y={58} w={22} h={14} />
        <Plt x={67} y={58} w={22} h={14} />
        <path className="f" d="M24 50H14M96 50H106" />
      </g>
    ),
  },
  slider: {
    node: (
      <g>
        <ellipse className="pad" cx={36} cy={74} rx={22} ry={7} />
        <ellipse className="t" cx={36} cy={72.5} rx={15} ry={4} />
        <ellipse className="pad" cx={86} cy={74} rx={22} ry={7} />
        <ellipse className="t" cx={86} cy={72.5} rx={15} ry={4} />
        <path className="t" d="M8 58H24M14 50H34M64 58H80M70 50H90" />
      </g>
    ),
  },
  vertical_pole: {
    node: (
      <g>
        <path className="f" d="M30 6H90" strokeWidth={4.5} />
        <path className="f" d="M60 8V80" strokeWidth={5} />
        <Pad x={50} y={4} w={20} h={7} r={2} />
        <Pad x={48} y={78} w={24} h={5} r={2} />
        <path className="t" d="M54 26H66M54 50H66" />
      </g>
    ),
  },
};

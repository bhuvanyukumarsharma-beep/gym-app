// Body map shapes: 23 regions, left and right, front and back, plus 14 joint points.
// Generated once from the polygon data of react-body-highlighter 2.0.5 (MIT, GV79; licence in public/licenses/react-body-highlighter.txt),
// then split and extended by hand (upper/lower chest, front/side/rear delts, rotator cuff, traps/mid back/lats, hip flexors, shins).
// The library itself is not a dependency. Do not hard-code colours here: the map colours shapes with CSS classes.
import type { JointId, MuscleId } from '@/types';

export type BodyView = 'front' | 'back';
export type BodySide = 'l' | 'r';

/** Both views share this box. The front figure is a little shorter than the back one. */
export const BODY_VIEWBOX = '0 0 200 440';

export interface RegionShape {
  region: MuscleId;
  side: BodySide;
  /** One path; may hold several sub-shapes (a left quad has three pieces). */
  d: string;
}

export interface JointPoint {
  joint: JointId;
  /** null for neck and lower_spine, which are single points. */
  side: BodySide | null;
  view: BodyView;
  cx: number;
  cy: number;
}

export const SHAPES: Record<BodyView, RegionShape[]> = {
  front: [
    {
      "region": "chest_upper",
      "side": "r",
      "d": "M59.6 93 L75.2 84 L95.6 84 L96 96.4 L76 99 L61 100.6 Z"
    },
    {
      "region": "chest_upper",
      "side": "l",
      "d": "M139 100.6 L124 99 L104 96.4 L104.4 84 L124.8 84 L140.4 93 Z"
    },
    {
      "region": "chest_lower",
      "side": "r",
      "d": "M61 100.6 L76 99 L96 96.4 L96.4 110.2 L81.6 116 L62.8 111 Z"
    },
    {
      "region": "chest_lower",
      "side": "l",
      "d": "M137.2 111 L118.4 116 L103.6 110.2 L104 96.4 L124 99 L139 100.6 Z"
    },
    {
      "region": "delt_front",
      "side": "r",
      "d": "M52 74.4 L57.2 74.2 L53.8 86.6 L56.4 94.6 L42.4 106.2 Z"
    },
    {
      "region": "delt_front",
      "side": "l",
      "d": "M157.6 106.2 L143.6 94.6 L146.2 86.6 L142.8 74.2 L148 74.4 Z"
    },
    {
      "region": "abs",
      "side": "r",
      "d": "M87.3 117.6 L97.1 114.3 L98 134.7 L97.1 169 L96.3 214.7 L89 207.3 L81.6 182.9 L81.6 156.7 L82.4 129 Z"
    },
    {
      "region": "abs",
      "side": "l",
      "d": "M117.6 129 L118.4 156.7 L118.4 182.9 L111 207.3 L103.7 214.7 L102.9 169 L102 134.7 L102.9 114.3 L112.7 117.6 Z"
    },
    {
      "region": "quads",
      "side": "r",
      "d": "M69.4 197.6 L74.3 216.3 L74.3 255.5 L68.6 274.3 L62 265.3 L58.8 240 L56.3 222.9 L58.8 201.6 L64.5 189.4 Z M77.6 258.8 L76.7 224.5 L82.4 236.7 L89 258.8 L85.7 270.2 L80 292.2 L72.7 293.1 L71 280 Z M65.3 276.7 L53.1 291.4 L51.4 273.5 L51.4 254.7 L53.9 228.6 L58.8 266.9 Z"
    },
    {
      "region": "quads",
      "side": "l",
      "d": "M135.5 189.4 L141.2 201.6 L143.7 222.9 L141.2 240 L138 265.3 L131.4 274.3 L125.7 255.5 L125.7 216.3 L130.6 197.6 Z M129 280 L127.3 293.1 L120 292.2 L114.3 270.2 L111 258.8 L117.6 236.7 L123.3 224.5 L122.4 258.8 Z M141.2 266.9 L146.1 228.6 L148.6 254.7 L148.6 273.5 L146.9 291.4 L134.7 276.7 Z"
    },
    {
      "region": "delt_side",
      "side": "r",
      "d": "M40.8 81.6 L49 74.2 L52 74.4 L42.4 106.2 L40 95.6 Z"
    },
    {
      "region": "delt_side",
      "side": "l",
      "d": "M160 95.6 L157.6 106.2 L148 74.4 L151 74.2 L159.2 81.6 Z"
    },
    {
      "region": "biceps",
      "side": "r",
      "d": "M33.5 136.3 L35.9 142.9 L45.7 132.2 L58 107.8 L55.5 98.8 L40.8 111.8 Z"
    },
    {
      "region": "biceps",
      "side": "l",
      "d": "M159.2 111.8 L144.5 98.8 L142 107.8 L154.3 132.2 L164.1 142.9 L166.5 136.3 Z"
    },
    {
      "region": "forearms",
      "side": "r",
      "d": "M27.2 151.5 L17.9 167.7 L13.6 187.2 L0 212.8 L7.7 208.5 L24.7 177 L31.5 166 Z M37.4 159.1 L44.3 155.7 L41.7 168.5 L18.7 206 L13.6 217 L10.2 209.4 Z"
    },
    {
      "region": "forearms",
      "side": "l",
      "d": "M168.5 166 L175.3 177 L192.3 208.5 L200 212.8 L186.4 187.2 L182.1 167.7 L172.8 151.5 Z M189.8 209.4 L186.4 217 L181.3 206 L158.3 168.5 L155.7 155.7 L162.6 159.1 Z"
    },
    {
      "region": "traps_upper",
      "side": "r",
      "d": "M58 89.8 L60.4 74.3 L72.7 70.2 L82.4 60.4 L89 49 L98 67.8 L97.1 78.4 L75.9 79.2 Z"
    },
    {
      "region": "traps_upper",
      "side": "l",
      "d": "M124.1 79.2 L102.9 78.4 L102 67.8 L111 49 L117.6 60.4 L127.3 70.2 L139.6 74.3 L142 89.8 Z"
    },
    {
      "region": "obliques",
      "side": "r",
      "d": "M67.8 156.7 L66.1 143.7 L62 126.5 L64.5 114.3 L81.6 118.4 L78.4 126.5 L78.4 167.3 Z"
    },
    {
      "region": "obliques",
      "side": "l",
      "d": "M121.6 167.3 L121.6 126.5 L118.4 118.4 L135.5 114.3 L138 126.5 L133.9 143.7 L132.2 156.7 Z"
    },
    {
      "region": "hip_flexors",
      "side": "r",
      "d": "M70 169 L78.8 167.4 L82 182 L88.6 205 L86.8 209.2 L80 194.6 L74.4 181.6 Z"
    },
    {
      "region": "hip_flexors",
      "side": "l",
      "d": "M125.6 181.6 L120 194.6 L113.2 209.2 L111.4 205 L118 182 L121.2 167.4 L130 169 Z"
    },
    {
      "region": "adductors",
      "side": "r",
      "d": "M95.5 221.2 L89.8 250.6 L84.1 231.8 L80.8 226.1 L79.2 214.7 L75.9 204.9 L69.4 187.8 L79.2 184.5 L83.3 198.4 L87.3 210.6 Z"
    },
    {
      "region": "adductors",
      "side": "l",
      "d": "M112.7 210.6 L116.7 198.4 L120.8 184.5 L130.6 187.8 L124.1 204.9 L120.8 214.7 L119.2 226.1 L115.9 231.8 L110.2 250.6 L104.5 221.2 Z"
    },
    {
      "region": "tibialis",
      "side": "r",
      "d": "M58.7 320.9 L57 334.5 L49.4 359.1 L47.7 385.5 L51.1 394 L57 386.4 L59.6 360 L63.8 342.1 L63.8 333.6 Z M74.9 330.2 L70.6 335.3 L66.4 343.8 L62.1 360.9 L60.4 383.8 L68.1 400 L77.4 381.3 L78.3 337.9 Z"
    },
    {
      "region": "tibialis",
      "side": "l",
      "d": "M136.2 333.6 L136.2 342.1 L140.4 360 L143 386.4 L148.9 394 L152.3 385.5 L150.6 359.1 L143 334.5 L141.3 320.9 Z M121.7 337.9 L122.6 381.3 L131.9 400 L139.6 383.8 L137.9 360.9 L133.6 343.8 L129.4 335.3 L125.1 330.2 Z"
    }
  ],
  back: [
    {
      "region": "delt_rear",
      "side": "l",
      "d": "M49 77.2 L58.8 74 L54.4 92.8 L48.6 98.8 L36.6 107.2 L41.6 93 Z"
    },
    {
      "region": "delt_rear",
      "side": "r",
      "d": "M158.4 93 L163.4 107.2 L151.4 98.8 L145.6 92.8 L141.2 74 L151 77.2 Z"
    },
    {
      "region": "upper_back",
      "side": "l",
      "d": "M94.8 81 L77.2 84 L83 96 L76.6 106.4 L95.4 129.4 Z"
    },
    {
      "region": "upper_back",
      "side": "r",
      "d": "M104.6 129.4 L123.4 106.4 L117 96 L122.8 84 L105.2 81 Z"
    },
    {
      "region": "lats",
      "side": "l",
      "d": "M62.1 77.4 L56.2 97.9 L57 110.6 L68.1 150.6 L94.5 142.1 L94.5 132.8 L73.2 108.1 L67.2 82.6 Z"
    },
    {
      "region": "lats",
      "side": "r",
      "d": "M132.8 82.6 L126.8 108.1 L105.5 132.8 L105.5 142.1 L131.9 150.6 L143 110.6 L143.8 97.9 L137.9 77.4 Z"
    },
    {
      "region": "lower_back",
      "side": "l",
      "d": "M95.3 145.5 L68.9 154 L70.6 166.8 L98.7 204.3 L93.6 166 Z"
    },
    {
      "region": "lower_back",
      "side": "r",
      "d": "M106.4 166 L101.3 204.3 L129.4 166.8 L131.1 154 L104.7 145.5 Z"
    },
    {
      "region": "glutes",
      "side": "l",
      "d": "M89.4 199.1 L60.4 217 L59.6 237.4 L63 251.9 L94.5 242.6 L98.7 229.8 Z"
    },
    {
      "region": "glutes",
      "side": "r",
      "d": "M101.3 229.8 L105.5 242.6 L137 251.9 L140.4 237.4 L139.6 217 L110.6 199.1 Z"
    },
    {
      "region": "hamstrings",
      "side": "l",
      "d": "M57.9 244.3 L62.1 258.7 L73.2 251.9 L70.6 270.6 L68.9 300.4 L58.7 316.6 L57.9 293.6 L55.3 282.6 L54.5 263 Z M77.4 251.1 L88.5 291.9 L80.9 333.6 L72.3 305.5 L74 270.6 Z"
    },
    {
      "region": "hamstrings",
      "side": "r",
      "d": "M145.5 263 L144.7 282.6 L142.1 293.6 L141.3 316.6 L131.1 300.4 L129.4 270.6 L126.8 251.9 L137.9 258.7 L142.1 244.3 Z M126 270.6 L127.7 305.5 L119.1 333.6 L111.5 291.9 L122.6 251.1 Z"
    },
    {
      "region": "calves",
      "side": "l",
      "d": "M58.7 320.9 L57 334.5 L49.4 359.1 L47.7 385.5 L51.1 394 L57 386.4 L59.6 360 L63.8 342.1 L63.8 333.6 Z M74.9 330.2 L70.6 335.3 L66.4 343.8 L62.1 360.9 L60.4 383.8 L68.1 400 L77.4 381.3 L78.3 337.9 Z M57 391.5 L60.4 391.5 L67.2 403.4 L61.3 440 L57 427.2 L53.6 396.6 Z"
    },
    {
      "region": "calves",
      "side": "r",
      "d": "M136.2 333.6 L136.2 342.1 L140.4 360 L143 386.4 L148.9 394 L152.3 385.5 L150.6 359.1 L143 334.5 L141.3 320.9 Z M121.7 337.9 L122.6 381.3 L131.9 400 L139.6 383.8 L137.9 360.9 L133.6 343.8 L129.4 335.3 L125.1 330.2 Z M146.4 396.6 L143 427.2 L138.7 440 L132.8 403.4 L139.6 391.5 L143 391.5 Z"
    },
    {
      "region": "delt_side",
      "side": "l",
      "d": "M34.8 88.6 L46 78.2 L49 77.2 L41.6 93 L36.6 107.2 Z"
    },
    {
      "region": "delt_side",
      "side": "r",
      "d": "M163.4 107.2 L158.4 93 L151 77.2 L154 78.2 L165.2 88.6 Z"
    },
    {
      "region": "rotator_cuff",
      "side": "l",
      "d": "M66.8 83 L77.2 84 L83 96 L76.6 106.4 L73.2 108 L67.2 89 Z"
    },
    {
      "region": "rotator_cuff",
      "side": "r",
      "d": "M132.8 89 L126.8 108 L123.4 106.4 L117 96 L122.8 84 L133.2 83 Z"
    },
    {
      "region": "triceps",
      "side": "l",
      "d": "M53.6 99.6 L35.7 111.5 L28.9 144.7 L33.2 163.4 L43.4 127.7 L53.6 111.5 Z M53.6 116.6 L53.6 137 L46 150.6 L38.3 154.9 L45.1 131.1 Z"
    },
    {
      "region": "triceps",
      "side": "r",
      "d": "M146.4 111.5 L156.6 127.7 L166.8 163.4 L171.1 144.7 L164.3 111.5 L146.4 99.6 Z M154.9 131.1 L161.7 154.9 L154 150.6 L146.4 137 L146.4 116.6 Z"
    },
    {
      "region": "forearms",
      "side": "l",
      "d": "M27.2 151.5 L17.9 167.7 L13.6 187.2 L0 212.8 L7.7 208.5 L24.7 177 L31.5 166 Z M37.4 159.1 L44.3 155.7 L41.7 168.5 L18.7 206 L13.6 217 L10.2 209.4 Z"
    },
    {
      "region": "forearms",
      "side": "r",
      "d": "M168.5 166 L175.3 177 L192.3 208.5 L200 212.8 L186.4 187.2 L182.1 167.7 L172.8 151.5 Z M189.8 209.4 L186.4 217 L181.3 206 L158.3 168.5 L155.7 155.7 L162.6 159.1 Z"
    },
    {
      "region": "traps_upper",
      "side": "l",
      "d": "M89.4 43.4 L95.4 43.4 L94.8 81 L70.6 81.8 L62.2 73.2 L78.4 66.4 L87.6 54.4 Z"
    },
    {
      "region": "traps_upper",
      "side": "r",
      "d": "M112.4 54.4 L121.6 66.4 L137.8 73.2 L129.4 81.8 L105.2 81 L104.6 43.4 L110.6 43.4 Z"
    },
    {
      "region": "abductors",
      "side": "l",
      "d": "M96.2 246 L89.4 246 L82.6 251.1 L90.2 288.5 L97 271.5 L97.9 258.7 Z"
    },
    {
      "region": "abductors",
      "side": "r",
      "d": "M102.1 258.7 L103 271.5 L109.8 288.5 L117.4 251.1 L110.6 246 L103.8 246 Z"
    }
  ],
};

export const HEAD_PATH: Record<BodyView, string> = {
  front: "M101.3 0 L91.9 1.7 L81.7 11.1 L80.9 25.5 L90.2 40 L111.5 40 L118.3 27.2 L119.1 9.4 L111.5 2.6 Z M88.5 2.6 L80.9 9.4 L81.7 27.2 L88.5 40 L109.8 40 L119.1 25.5 L118.3 11.1 L108.1 1.7 L98.7 0 Z",
  back: "M101.3 0 L91.9 1.7 L81.7 11.1 L80.9 25.5 L90.2 40 L111.5 40 L118.3 27.2 L119.1 9.4 L111.5 2.6 Z M88.5 2.6 L80.9 9.4 L81.7 27.2 L88.5 40 L109.8 40 L119.1 25.5 L118.3 11.1 L108.1 1.7 L98.7 0 Z",
};

export const JOINT_POINTS: JointPoint[] = [
  {
    "joint": "neck",
    "side": null,
    "view": "front",
    "cx": 100,
    "cy": 62
  },
  {
    "joint": "shoulder",
    "side": "r",
    "view": "front",
    "cx": 46,
    "cy": 90
  },
  {
    "joint": "shoulder",
    "side": "l",
    "view": "front",
    "cx": 154,
    "cy": 90
  },
  {
    "joint": "elbow",
    "side": "r",
    "view": "front",
    "cx": 40,
    "cy": 142
  },
  {
    "joint": "elbow",
    "side": "l",
    "view": "front",
    "cx": 160,
    "cy": 142
  },
  {
    "joint": "wrist",
    "side": "r",
    "view": "front",
    "cx": 16,
    "cy": 192
  },
  {
    "joint": "wrist",
    "side": "l",
    "view": "front",
    "cx": 184,
    "cy": 192
  },
  {
    "joint": "hip",
    "side": "r",
    "view": "front",
    "cx": 72,
    "cy": 196
  },
  {
    "joint": "hip",
    "side": "l",
    "view": "front",
    "cx": 128,
    "cy": 196
  },
  {
    "joint": "knee",
    "side": "r",
    "view": "front",
    "cx": 62,
    "cy": 300
  },
  {
    "joint": "knee",
    "side": "l",
    "view": "front",
    "cx": 138,
    "cy": 300
  },
  {
    "joint": "ankle",
    "side": "r",
    "view": "front",
    "cx": 52,
    "cy": 394
  },
  {
    "joint": "ankle",
    "side": "l",
    "view": "front",
    "cx": 148,
    "cy": 394
  },
  {
    "joint": "lower_spine",
    "side": null,
    "view": "back",
    "cx": 100,
    "cy": 176
  },
  {
    "joint": "shoulder",
    "side": "l",
    "view": "back",
    "cx": 44,
    "cy": 84
  },
  {
    "joint": "shoulder",
    "side": "r",
    "view": "back",
    "cx": 156,
    "cy": 84
  },
  {
    "joint": "elbow",
    "side": "l",
    "view": "back",
    "cx": 36,
    "cy": 166
  },
  {
    "joint": "elbow",
    "side": "r",
    "view": "back",
    "cx": 164,
    "cy": 166
  },
  {
    "joint": "wrist",
    "side": "l",
    "view": "back",
    "cx": 12,
    "cy": 208
  },
  {
    "joint": "wrist",
    "side": "r",
    "view": "back",
    "cx": 188,
    "cy": 208
  },
  {
    "joint": "hip",
    "side": "l",
    "view": "back",
    "cx": 66,
    "cy": 212
  },
  {
    "joint": "hip",
    "side": "r",
    "view": "back",
    "cx": 134,
    "cy": 212
  },
  {
    "joint": "knee",
    "side": "l",
    "view": "back",
    "cx": 68,
    "cy": 320
  },
  {
    "joint": "knee",
    "side": "r",
    "view": "back",
    "cx": 132,
    "cy": 320
  },
  {
    "joint": "ankle",
    "side": "l",
    "view": "back",
    "cx": 62,
    "cy": 424
  },
  {
    "joint": "ankle",
    "side": "r",
    "view": "back",
    "cx": 138,
    "cy": 424
  }
];

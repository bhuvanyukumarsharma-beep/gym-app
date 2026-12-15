// The calisthenics skill poses that need their own pictogram (calisthenics logic 3.5). Exercises point at them with
// `iconKey: 'cali.<pose>'`. C8 draws them; until then they show the pattern pictogram. `check:cali-seed` fails on an
// iconKey that is not in this list, so a typo in the seed is caught before it reaches the screen.
export const CALI_POSES = [
  'adv_tuck_bl', 'adv_tuck_fl', 'adv_tuck_planche', 'box_pike', 'foot_supported_lsit', 'freestanding_hs', 'frog_stand', 'full_bl',
  'full_fl', 'full_flag', 'full_planche', 'german_hang', 'lsit', 'one_leg_bl', 'one_leg_fl', 'one_leg_lsit', 'planche_lean',
  'skin_the_cat', 'straddle_bl', 'straddle_fl', 'straddle_flag', 'straddle_planche', 'tuck_bl', 'tuck_fl', 'tuck_flag',
  'tuck_lsit', 'tuck_planche', 'vertical_flag', 'vsit', 'wall_hs_back', 'wall_hs_chest', 'wall_walk',
] as const;

export type CaliPose = (typeof CALI_POSES)[number];

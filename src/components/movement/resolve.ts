// Which drawing an exercise's "How it moves" shows (C8): its own drawing when the pattern's picture would mislead, then its skill
// pose (`iconKey: 'cali.<pose>'`), then its movement pattern. Bodyweight exercises (`iconKey: 'bodyweight.…'`) never hold a weight.
import { CALI_PATTERNS } from './caliPatterns';
import { CALI_POSES } from './caliPoses';
import { POSE_DRAWINGS } from './caliPoseDrawings';
import { EXERCISE_DRAWINGS, EXERCISE_DRAWING_OF } from './exerciseDrawings';
import { PATTERNS, type PatternDef } from './patterns';

/** Every movement pattern with a pictogram: the gym's (and "other") and calisthenics'. */
export const ALL_PATTERNS: Readonly<Record<string, PatternDef>> = { ...PATTERNS, ...CALI_PATTERNS };

export interface MovementSource {
  pattern: string;
  iconKey?: string;
  exerciseId?: string;
}

export interface ResolvedMovement {
  /** `ex.<drawing>`, `cali.<pose>`, or the pattern id ("other" when unknown). */
  key: string;
  def: PatternDef;
}

const isPose = (p: string): p is (typeof CALI_POSES)[number] => (CALI_POSES as readonly string[]).includes(p);

export function resolveMovement({ pattern, iconKey, exerciseId }: MovementSource): ResolvedMovement {
  const own = exerciseId ? EXERCISE_DRAWING_OF[exerciseId] : undefined;
  if (own) return { key: `ex.${own}`, def: EXERCISE_DRAWINGS[own].def };
  if (iconKey?.startsWith('cali.')) {
    const pose = iconKey.slice(5);
    if (isPose(pose)) return { key: iconKey, def: POSE_DRAWINGS[pose] };
  }
  const key = ALL_PATTERNS[pattern] ? pattern : 'other';
  const def = ALL_PATTERNS[key];
  if (def.held && iconKey?.startsWith('bodyweight.')) return { key, def: { ...def, held: undefined } };
  return { key, def };
}

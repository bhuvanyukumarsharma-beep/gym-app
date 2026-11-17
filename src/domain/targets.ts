// Weekly set targets per muscle region (docs/logic.md 9). The seed has the defaults; you can change them in Settings.
import type { MuscleId, MuscleRegion } from '@/types';

export interface TargetOverride {
  min: number;
  max: number;
}
export type TargetOverrides = Partial<Record<MuscleId, TargetOverride>>;

/** The most weekly sets a target can be set to. */
export const TARGET_MAX_SETS = 60;

/** Why a min and max cannot be used, or null when they are fine. */
export function validateTarget(min: number, max: number): string | null {
  if (![min, max].every(Number.isFinite)) return 'Enter numbers.';
  if (min < 0) return 'The minimum cannot be below 0.';
  if (max < min) return 'The maximum cannot be below the minimum.';
  if (max > TARGET_MAX_SETS) return `The maximum cannot be above ${TARGET_MAX_SETS} sets a week.`;
  return null;
}

/** The regions with your own targets laid over the defaults. Invalid overrides are ignored. */
export function effectiveRegions(regions: readonly MuscleRegion[], overrides: TargetOverrides | undefined): MuscleRegion[] {
  if (!overrides) return [...regions];
  return regions.map((r) => {
    const o = overrides[r.id];
    return o && validateTarget(o.min, o.max) === null ? { ...r, targetMin: o.min, targetMax: o.max } : r;
  });
}

export const isOverridden = (r: Pick<MuscleRegion, 'id'>, overrides: TargetOverrides | undefined): boolean => overrides?.[r.id] != null;

/** Keeps the override map tidy: drops entries that are invalid or equal to the default. */
export function cleanOverrides(overrides: TargetOverrides | undefined, defaults: readonly MuscleRegion[]): TargetOverrides {
  const out: TargetOverrides = {};
  for (const r of defaults) {
    const o = overrides?.[r.id];
    if (o && validateTarget(o.min, o.max) === null && (o.min !== r.targetMin || o.max !== r.targetMax)) out[r.id] = { min: o.min, max: o.max };
  }
  return out;
}

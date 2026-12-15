// Kit availability (calisthenics logic 3.4): an exercise is available when every needs group has at least one item you have.
import type { Exercise, KitItemId, KitState } from '@/types';

type KitLike = Pick<KitState, 'items'> | ReadonlySet<KitItemId>;
const has = (kit: KitLike, item: KitItemId) => item === 'floor' || (kit instanceof Set ? kit.has(item) : (kit as KitState).items.includes(item));

/** Gym-only exercises (no calisthenics metadata) are never available in calisthenics mode. */
export function isAvailable(ex: Pick<Exercise, 'cali'>, kit: KitLike): boolean {
  if (!ex.cali) return false;
  return ex.cali.needs.every((group) => group.some((item) => has(kit, item)));
}

/** The needs groups you cannot meet, each an any-of list. Empty when available (or for a gym-only exercise). */
export function missingKit(ex: Pick<Exercise, 'cali'>, kit: KitLike): KitItemId[][] {
  if (!ex.cali) return [];
  return ex.cali.needs.filter((group) => !group.some((item) => has(kit, item))).map((g) => [...g]);
}

/** "Needs rings or a pull-up bar and a raised surface". `label` gives the kit item's name in lower case with its article. */
export function needsText(missing: readonly (readonly KitItemId[])[], label: (id: KitItemId) => string): string {
  if (missing.length === 0) return '';
  return `Needs ${missing.map((g) => g.map(label).join(' or ')).join(' and ')}`;
}

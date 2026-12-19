// Pairs in an open plan workout (calisthenics spec 7.3 and 8.4, logic 10.10): which cards belong together, how long to rest
// between them and whose set is next. Pure.
import type { CaliSettings, Entry, SetRow } from '@/types';

type PairEntry = Pick<Entry, 'id' | 'group' | 'transitionOf'> & { prescription?: { sets: number }; sets: readonly Pick<SetRow, 'type' | 'side'>[] };

/** Rest after each exercise of a pair: half the slot's rest ("A1, rest 45 s, A2, rest 45 s"), or all of it. */
export const pairRestS = (restS: number, setting: CaliSettings['pairRest']): number => (setting === 'half' ? Math.round(restS / 2) : restS);

export interface CardBlock<E> {
  /** The pair letter, or null for an exercise on its own. */
  group: string | null;
  entries: E[];
}

/**
 * The workout's cards in blocks: neighbours with the same pair letter form one block; a "finish with" card stays with the
 * exercise it finishes. An exercise whose partner was removed or dragged away stands alone.
 */
export function cardBlocks<E extends Pick<Entry, 'id' | 'group' | 'transitionOf'>>(entries: readonly E[]): CardBlock<E>[] {
  const runs: CardBlock<E>[] = [];
  for (const e of entries) {
    const cur = runs[runs.length - 1];
    if (cur?.group && (e.transitionOf ? cur.entries.some((x) => x.id === e.transitionOf) : e.group === cur.group)) cur.entries.push(e);
    else runs.push({ group: e.transitionOf ? null : e.group ?? null, entries: [e] });
  }
  return runs.flatMap((r) => (r.group && r.entries.filter((e) => !e.transitionOf).length > 1 ? [r] : r.entries.map((e) => ({ group: null, entries: [e] }))));
}

/** Working sets done, a left and right set counted once. */
const setsDone = (e: PairEntry): number => e.sets.filter((s) => s.type !== 'warmup' && s.side !== 'r').length;
const hasSetsLeft = (e: PairEntry): boolean => setsDone(e) < (e.prescription?.sets ?? 0);

/** The block this entry is in when it is part of a pair, else null. */
export function pairOf<E extends Pick<Entry, 'id' | 'group' | 'transitionOf'>>(entries: readonly E[], entryId: string): CardBlock<E> | null {
  return cardBlocks(entries).find((b) => b.group && b.entries.some((e) => e.id === entryId)) ?? null;
}

/**
 * The exercise to do next after a set of `entryId` in a pair: the next partner with sets left, going round, else this one
 * while it has sets left. Null when the pair is done or the exercise is not in a pair.
 */
export function nextInPair<E extends PairEntry>(entries: readonly E[], entryId: string): E | null {
  const block = pairOf(entries, entryId);
  if (!block) return null;
  const turns = block.entries.filter((e) => !e.transitionOf).map((main) => [main, ...block.entries.filter((e) => e.transitionOf === main.id)]);
  const at = turns.findIndex((t) => t.some((e) => e.id === entryId));
  for (let i = 1; i <= turns.length; i++) {
    const next = turns[(at + i) % turns.length].find(hasSetsLeft);
    if (next) return next;
  }
  return null;
}

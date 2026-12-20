// What a calisthenics workout card shows besides its sets (calisthenics spec 7.3): step, target, pair and "finish with" lines.
import type { EntryWithSets } from '@/data/repo';
import { exercisePhrase } from '@/domain/cali/format';
import { formatTargetText } from '@/domain/cali/formats';
import type { LadderCtx, LadderStatus } from '@/domain/cali/ladders';
import { cardBlocks, pairRestS } from '@/domain/cali/pairs';
import { placeOn, stepChange } from '@/domain/cali/plan';
import { cardTargetLine } from '@/domain/cali/prescribe';
import { isTimed } from '@/domain/cali/schedule';
import type { CaliSettings, Exercise, Ladder, Session } from '@/types';

interface Args {
  session: Session;
  entries: EntryWithSets[];
  byId: ReadonlyMap<string, Exercise>;
  ladderData: { ladders: Ladder[]; statuses: ReadonlyMap<string, LadderStatus>; ctx: LadderCtx } | undefined;
  pairRest: CaliSettings['pairRest'];
}

export function cardExtrasFor({ session, entries, byId, ladderData, pairRest }: Args) {
  const active = session.status === 'active';
  const blocks = cardBlocks(entries);
  const phrase = (id: string) => {
    const ex = byId.get(id);
    return ex ? exercisePhrase(ex) : id;
  };
  /** Cards of one pair join up, labelled A1 and A2, with "Alternate: A1, rest 45 s, A2, rest 45 s" on top. */
  const pairExtras = (entry: EntryWithSets) => {
    const block = blocks.find((b) => b.group && b.entries.includes(entry));
    if (!block) return {};
    const at = block.entries.indexOf(entry);
    const label = (e: EntryWithSets) => e.slotKey ?? block.group ?? '';
    const turns = block.entries.filter((e) => !e.transitionOf).map((e) => `${label(e)}, rest ${pairRestS(e.prescription?.restS ?? e.slot?.restS ?? 0, pairRest)} s`);
    return {
      pair: {
        label: entry.transitionOf ? null : label(entry),
        at: at === 0 ? ('first' as const) : at === block.entries.length - 1 ? ('last' as const) : ('middle' as const),
        ...(at === 0 ? { line: `Alternate: ${turns.join(', ')}` } : {}),
      },
    };
  };
  const targetOf = (entry: EntryWithSets): string | null => {
    const rx = entry.prescription;
    if (!rx) return null;
    if (isTimed(session.format) && (!rx.exerciseId || rx.exerciseId === entry.exerciseId)) return formatTargetText(session.format, { ...rx, perSide: byId.get(entry.exerciseId)?.unilateral });
    return cardTargetLine(rx, entry.exerciseId, phrase);
  };

  return (entry: EntryWithSets) => {
    const place = ladderData ? placeOn(entry.exerciseId, ladderData.ladders, entry.ladderId) : null;
    const status = place ? ladderData?.statuses.get(place.ladder.id) : undefined;
    const main = entry.transitionOf ? entries.find((e) => e.id === entry.transitionOf) : undefined;
    const linked = entries.find((e) => e.transitionOf === entry.id);
    const lp = linked?.prescription;
    // Only in an open plan workout: once it is finished, its own sets are part of your history.
    const change = active && entry.slot && !entry.slot.hold && place && ladderData ? stepChange(place.ladder, place.index, ladderData.ctx) : null;
    const target = targetOf(entry);
    return {
      ...(change ? { tag: change === 'up' ? 'New step' : 'Easier step for now' } : {}),
      ...pairExtras(entry),
      ...(place ? { step: { ladder: place.ladder, idx: place.index, ready: !!status?.readyToMoveUp && status.workingIdx === place.index } } : {}),
      ...(target ? { target } : {}),
      ...(linked && lp ? { transition: `Finish with: ${phrase(linked.exerciseId)} × ${lp.targets[0]}${lp.unit === 's' ? ' s' : ''}` } : {}),
      ...(main ? { transition: `Finishes ${phrase(main.exerciseId)}` } : {}),
    };
  };
}

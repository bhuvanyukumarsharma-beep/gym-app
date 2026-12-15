// Hooks for the calisthenics screens (C1). Like hooks.ts, they read through the repo and update live.
import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_KIT, LADDERS } from './caliSeed';
import { repo } from './repo';
import type { WhatsNewState } from '@/domain/cali/mode';
import type { CaliFocus, KitState } from '@/types';

/** Your equipment (spec 17.2). The default kit (floor, wall) until it has loaded or been saved. */
export function useKit(): { kit: KitState; ready: boolean } {
  const kit = useLiveQuery(() => repo.cali.getKit(), []);
  return { kit: kit ?? DEFAULT_KIT, ready: kit !== undefined };
}

/** The What's new card and the Try calisthenics link on the gym Home. Undefined until loaded. */
export function useCaliHomeFlags(): { whatsNew: WhatsNewState | undefined; tryDismissed: boolean } | undefined {
  return useLiveQuery(() => repo.cali.getHomeFlags(), []);
}

export function useCaliUsual(focus: CaliFocus | undefined): string[] {
  return useLiveQuery(async () => (focus ? repo.cali.usualFor(focus) : []), [focus]) ?? [];
}

/** Skill steps of advanced ladders: hidden from the picker unless "Show advanced skills" is on (logic 3.3). */
export function useAdvancedSkillIds(): ReadonlySet<string> {
  return useMemo(() => new Set(LADDERS.filter((l) => l.advanced).flatMap((l) => l.steps.map((s) => s.exerciseId))), []);
}

/** Per exercise, the sets of the last workout it was in (picker rows). */
export function useCaliLastSets() {
  const rows = useLiveQuery(() => repo.cali.lastSets(), []);
  return useMemo(() => rows ?? new Map(), [rows]);
}

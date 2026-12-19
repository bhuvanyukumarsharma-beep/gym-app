// Prescriptions inside an open calisthenics workout (spec 18.3): which entries get a snapshot, and the linked "finish with"
// entry of a transition (LOGIC 5.3 R3). Pure: the repo applies the plan. Finished workouts are never touched (frozen).
import { sameSnapshot, toSnapshot, type Prescription } from './prescribe';
import type { PrescriptionSnapshot } from '@/types';

export interface RxEntry {
  id: string;
  exerciseId: string;
  order: number;
  transitionOf?: string;
  prescription?: PrescriptionSnapshot;
  setCount: number;
}

export interface SessionRxPlan {
  /** Entries whose snapshot changes (undefined clears it). */
  snapshots: { entryId: string; snapshot: PrescriptionSnapshot | undefined }[];
  /** New "finish with" entries, placed right after their main entry. */
  add: { afterId: string; exerciseId: string; snapshot: PrescriptionSnapshot }[];
  /** "Finish with" entries no longer wanted and still empty. */
  remove: string[];
  /** "Finish with" entries no longer wanted but with sets: they stay as ordinary entries. */
  detach: string[];
}

/** The snapshot of a transition's second part: the previous step at the top of its range. */
export function mixedSnapshot(p: Prescription): PrescriptionSnapshot | null {
  if (!p.mixed) return null;
  return {
    ruleId: 'TRANSITION',
    sets: p.mixed.sets,
    unit: p.mixed.unit,
    range: p.mixed.range,
    targets: p.mixed.targets,
    restS: p.restS,
    why: ['Finish with the step you already know, at the top of its range, while the new one comes up to its range.'],
  };
}

/** A live prescription from a stored snapshot (for a "finish with" entry, whose target comes from its main entry). */
export function fromSnapshot(s: PrescriptionSnapshot, exerciseId: string, ladderId: string | null, stepIdx: number | null): Prescription {
  return {
    exerciseId: s.exerciseId ?? exerciseId, ladderId, stepIdx, sets: s.sets, unit: s.unit, range: s.range, targets: s.targets, perSide: false,
    restS: s.restS, ruleId: s.ruleId as Prescription['ruleId'], why: s.why, last: [],
    ...(s.addedKg ? { addedKg: s.addedKg } : {}), ...(s.band ? { band: s.band } : {}), ...(s.tempo ? { tempo: s.tempo } : {}),
  };
}

/** What to write so the workout's snapshots and transition entries match today's prescriptions. */
export function planSessionRx(entries: readonly RxEntry[], rxFor: (e: RxEntry) => Prescription | null): SessionRxPlan {
  const plan: SessionRxPlan = { snapshots: [], add: [], remove: [], detach: [] };
  const byMain = new Map<string, RxEntry>();
  for (const e of entries) if (e.transitionOf) byMain.set(e.transitionOf, e);
  const ids = new Set(entries.map((e) => e.id));
  const inSession = new Set(entries.filter((e) => !e.transitionOf).map((e) => e.exerciseId));

  for (const e of entries) {
    if (e.transitionOf) {
      if (!ids.has(e.transitionOf)) (e.setCount > 0 ? plan.detach : plan.remove).push(e.id);
      continue;
    }
    const p = rxFor(e);
    const snap = p ? toSnapshot(p) : undefined;
    if (!sameSnapshot(e.prescription, snap)) plan.snapshots.push({ entryId: e.id, snapshot: snap });
    const linked = byMain.get(e.id);
    const mixed = p ? mixedSnapshot(p) : null;
    if (mixed && p?.mixed) {
      if (!linked) {
        // Already doing that exercise as its own card: no second card.
        if (!inSession.has(p.mixed.exerciseId)) plan.add.push({ afterId: e.id, exerciseId: p.mixed.exerciseId, snapshot: mixed });
      } else if (linked.exerciseId === p.mixed.exerciseId) {
        if (!sameSnapshot(linked.prescription, mixed)) plan.snapshots.push({ entryId: linked.id, snapshot: mixed });
      } else (linked.setCount > 0 ? plan.detach : plan.remove).push(linked.id);
    } else if (linked) {
      (linked.setCount > 0 ? plan.detach : plan.remove).push(linked.id);
    }
  }
  return plan;
}

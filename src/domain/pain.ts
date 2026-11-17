import { PAIN_AVOID_DAYS, PAIN_AVOID_MIN_SEVERITY } from './constants';
import type { IsoDate, IsoDateTime, JointId, MuscleId, PainMark, PainSide, PainType } from '@/types';

const NO_SIDE: readonly string[] = ['neck', 'lower_spine'];

export interface NewPainInput {
  kind: 'muscle' | 'joint';
  locationId: MuscleId | JointId;
  side: PainSide | null;
  severity: 1 | 2 | 3;
  type?: PainType;
  setOrder?: number;
  note?: string;
}

export interface PainContext {
  id: string;
  sessionId: string;
  entryId: string | null;
  now: IsoDateTime;
}

export function newPainMark(input: NewPainInput, ctx: PainContext): PainMark {
  const side = input.kind === 'joint' && NO_SIDE.includes(input.locationId) ? null : input.side;
  const mark: PainMark = {
    id: ctx.id,
    sessionId: ctx.sessionId,
    entryId: ctx.entryId,
    kind: input.kind,
    locationId: input.locationId,
    side,
    severity: input.severity,
    createdAt: ctx.now,
  };
  if (input.type) mark.type = input.type;
  if (input.setOrder !== undefined) mark.setOrder = input.setOrder;
  const note = input.note?.trim();
  if (note) mark.note = note;
  return mark;
}

/** Shown straight after saving a sharp mark or any tingling or numbness. M5's rule S1 reuses this. */
export function painSafetyMessage(mark: Pick<PainMark, 'severity' | 'type'>): string | null {
  if (mark.severity === 3 || mark.type === 'tingling') {
    return 'Stop this exercise for today. Sharp pain, tingling or numbness is a reason to rest that area. If it does not settle in a few days, or it limits how you move, get it checked by a doctor or physiotherapist.';
  }
  return null;
}

export interface AvoidJoint {
  joint: JointId;
  side: PainSide | null;
}

const dayNumber = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000);

/** Joints with a recent, at least moderate pain mark. The same joint on both sides becomes one entry with side "both". */
export function avoidJointsFrom(marks: readonly PainMark[], today: IsoDate): AvoidJoint[] {
  const out = new Map<JointId, AvoidJoint>();
  for (const m of marks) {
    if (m.kind !== 'joint' || m.severity < PAIN_AVOID_MIN_SEVERITY) continue;
    const age = dayNumber(today) - dayNumber(m.createdAt);
    if (age > PAIN_AVOID_DAYS || age < 0) continue;
    const joint = m.locationId as JointId;
    const have = out.get(joint);
    if (!have) out.set(joint, { joint, side: m.side });
    else if (have.side !== m.side) out.set(joint, { joint, side: 'both' });
  }
  return [...out.values()];
}

const JOINT_NAME: Record<JointId, [string, string]> = {
  neck: ['neck', 'neck'],
  lower_spine: ['lower back', 'lower back'],
  shoulder: ['shoulder', 'shoulders'],
  elbow: ['elbow', 'elbows'],
  wrist: ['wrist', 'wrists'],
  hip: ['hip', 'hips'],
  knee: ['knee', 'knees'],
  ankle: ['ankle', 'ankles'],
};

export function jointLabel(joint: JointId, side: PainSide | null): string {
  const [one, many] = JOINT_NAME[joint];
  if (side === 'both') return many;
  if (side === 'l') return `left ${one}`;
  if (side === 'r') return `right ${one}`;
  return one;
}

/** The swap sheet subtitle, or null when there is nothing to avoid. */
export function avoidLabel(list: readonly AvoidJoint[]): string | null {
  if (list.length === 0) return null;
  return `Avoiding exercises that load your ${list.map((a) => jointLabel(a.joint, a.side)).join(' and ')}`;
}

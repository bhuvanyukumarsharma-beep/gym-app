import type { FeltLevel, MuscleId, PainMark } from '@/types';

export type BodyMapMode = 'display' | 'felt' | 'pain' | 'heatmap' | 'select';
export type Role = 'primary' | 'secondary';
export type HeatLevel = 0 | 1 | 2 | 3;

export interface BodyMapState {
  mode: BodyMapMode;
  expected?: { primary: readonly MuscleId[]; secondary: readonly MuscleId[] };
  felt?: Partial<Record<MuscleId, FeltLevel>>;
  pain?: readonly PainMark[];
  heat?: Partial<Record<MuscleId, HeatLevel>>;
  /** Heat map: regions to outline, for pain that keeps coming back (3 or more marks in 4 weeks). */
  recurring?: Partial<Record<MuscleId, boolean>>;
  selection?: Partial<Record<MuscleId, Role>>;
}

export interface RegionVisual {
  expected?: Role;
  felt?: FeltLevel;
  heat?: HeatLevel;
  recurring?: boolean;
  selection?: Role;
}

/** What one region looks like in the current mode. Heat mode shows only heat; the other modes never show it. */
export function regionVisual(id: MuscleId, s: BodyMapState): RegionVisual {
  if (s.mode === 'heatmap') return { heat: s.heat?.[id] ?? 0, ...(s.recurring?.[id] ? { recurring: true } : {}) };
  const out: RegionVisual = {};
  if (s.mode === 'select') {
    const sel = s.selection?.[id];
    if (sel) out.selection = sel;
    return out;
  }
  if (s.expected?.primary.includes(id)) out.expected = 'primary';
  else if (s.expected?.secondary.includes(id)) out.expected = 'secondary';
  const f = s.felt?.[id];
  if (f && (s.mode === 'felt' || s.mode === 'pain')) out.felt = f;
  return out;
}

export type MuscleTapAction = 'cycle-felt' | 'open-pain' | 'open-muscle' | 'heat-label' | 'cycle-selection';

export function muscleTapAction(mode: BodyMapMode): MuscleTapAction {
  switch (mode) {
    case 'felt': return 'cycle-felt';
    case 'pain': return 'open-pain';
    case 'display': return 'open-muscle';
    case 'heatmap': return 'heat-label';
    case 'select': return 'cycle-selection';
  }
}

/** primary → secondary → none → primary */
export function nextSelection(cur: Role | undefined): Role | undefined {
  return cur === undefined ? 'primary' : cur === 'primary' ? 'secondary' : undefined;
}

/** Heat map: first tap shows the label, a second tap on the same muscle opens its page. */
export function heatTap(lastTapped: MuscleId | null, id: MuscleId): 'show-label' | 'open-muscle' {
  return lastTapped === id ? 'open-muscle' : 'show-label';
}

export function regionAriaLabel(label: string, side: 'l' | 'r', v: RegionVisual): string {
  const base = `${label}, ${side === 'l' ? 'left' : 'right'}`;
  if (v.felt) return `${base}, felt ${v.felt === 2 ? 'strong' : 'light'}`;
  if (v.expected) return `${base}, ${v.expected} muscle`;
  if (v.selection) return `${base}, ${v.selection} muscle`;
  if (v.heat === 0) return `${base}, no sets this week`;
  return base;
}

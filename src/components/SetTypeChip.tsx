import type { SetRow } from '@/types';

export const SET_TYPE_LABEL: Record<SetRow['type'], string> = {
  working: 'Working',
  warmup: 'Warm-up',
  drop: 'Drop',
  failure: 'Failure',
};

/** Tap to cycle Working → Warm-up → Drop → Failure. Choosing a type yourself stops the automatic warm-up rule changing it. */
export function SetTypeChip({ type, onCycle }: { type: SetRow['type']; onCycle: () => void }) {
  return (
    <button
      onClick={onCycle}
      aria-label={`Set type: ${SET_TYPE_LABEL[type]}. Tap to change.`}
      className={`h-12 rounded-full px-5 text-[15px] font-semibold ${type === 'working' ? 'border border-line bg-surface' : 'bg-btn text-on-btn'}`}
    >
      {SET_TYPE_LABEL[type]}
    </button>
  );
}

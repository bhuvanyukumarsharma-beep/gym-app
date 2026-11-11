import { EquipmentGraphic } from './equipment/EquipmentGraphic';
import type { Exercise } from '@/types';

/**
 * Small picture tile: the main machine or station for this exercise, with a badge for what goes on or in it
 * (barbell, dumbbells, ...). Shown in every list, so you always see what to look for.
 */
export function ExerciseThumb({ exercise, width = 64 }: { exercise: Pick<Exercise, 'apparatus' | 'day'>; width?: number }) {
  const [main, ...extras] = exercise.apparatus;
  const badge = Math.round(width * 0.4);
  return (
    <div
      className="relative grid shrink-0 place-items-center rounded-xl bg-raised"
      style={{ width, height: (width * 3) / 4 + 6 }}
      data-day={exercise.day}
    >
      <EquipmentGraphic id={main} day={exercise.day} width={width - 8} decorative />
      {extras.length > 0 && (
        <div className="absolute -bottom-1.5 -right-1.5 flex gap-0.5">
          {extras.slice(0, 2).map((id) => (
            <span key={id} className="grid place-items-center rounded-md border border-line bg-surface" style={{ width: badge + 6, height: (badge * 3) / 4 + 4 }}>
              <EquipmentGraphic id={id} day={exercise.day} width={badge} decorative />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

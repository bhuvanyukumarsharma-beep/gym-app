import { DRAWINGS } from './drawings';
import { getApparatus } from '@/data/apparatus';
import type { ExerciseDay } from '@/types';

interface Props {
  id: string;
  /** Tints the weights and plates with the day colour. */
  day?: ExerciseDay | 'other';
  /** Pixel width; height follows the 4:3 drawing. Omit to fill the parent. */
  width?: number;
  className?: string;
  /** Hide from screen readers when the name is already shown next to it. */
  decorative?: boolean;
}

export function EquipmentGraphic({ id, day, width, className, decorative }: Props) {
  const drawing = DRAWINGS[id];
  const name = getApparatus(id).name;
  return (
    <svg
      viewBox="0 0 120 90"
      width={width}
      height={width ? (width * 3) / 4 : undefined}
      className={`eq ${className ?? ''}`}
      data-day={day}
      role={decorative ? 'presentation' : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
    >
      {!drawing?.float && <path className="gnd" d="M6 82H114" />}
      {drawing?.node}
    </svg>
  );
}

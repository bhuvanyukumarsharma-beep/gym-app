import type { Day } from '@/types';
import { DAY_LABEL } from '@/domain/constants';

/**
 * The plate. One per day type: Push is the red plate, Pull the blue plate, Legs the yellow plate.
 * This is the one bold element in the app; everything else stays quiet around it.
 */
export function DayDisc({ day, onClick, size = 'lg' }: { day: Day; onClick?: () => void; size?: 'sm' | 'lg' }) {
  const sm = size === 'sm';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      data-day={day}
      aria-label={onClick ? `Start ${DAY_LABEL[day]} day` : undefined}
      className={`relative grid aspect-square place-items-center rounded-full bg-day text-on-day ${sm ? 'size-11' : 'w-full'}`}
    >
      <span className="pointer-events-none absolute inset-[9%] rounded-full border-2 border-on-day opacity-30" />
      <span className="pointer-events-none absolute inset-[34%] rounded-full border-2 border-on-day opacity-25" />
      <span className={`num relative font-bold leading-none ${sm ? 'text-[15px]' : 'text-[34px]'}`}>{DAY_LABEL[day]}</span>
    </Tag>
  );
}

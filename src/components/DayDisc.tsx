import type { Day } from '@/types';
import { DAY_LABEL } from '@/domain/constants';
import type { DayScope } from '@/domain/cali/focus';

/**
 * The plate. One per day type: Push is the red plate, Pull the blue plate, Legs the yellow plate.
 * This is the one bold element in the app; everything else stays quiet around it.
 * Calisthenics discs pass a colour scope ('full', 'skill', …) and their own label and aria label (calisthenics spec 4.3, 19).
 */
export function DayDisc({
  day,
  onClick,
  size = 'lg',
  label,
  ariaLabel,
}: {
  day: Day | DayScope;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  ariaLabel?: string;
}) {
  const sm = size === 'sm';
  const Tag = onClick ? 'button' : 'div';
  const text = label ?? DAY_LABEL[day as Day];
  return (
    <Tag
      onClick={onClick}
      data-day={day}
      aria-label={onClick ? ariaLabel ?? `Start ${text} day` : undefined}
      className={`relative grid aspect-square place-items-center rounded-full bg-day text-on-day ${sm ? 'size-11' : 'w-full'}`}
    >
      <span className="pointer-events-none absolute inset-[9%] rounded-full border-2 border-on-day opacity-30" />
      <span className="pointer-events-none absolute inset-[34%] rounded-full border-2 border-on-day opacity-25" />
      <span className={`num relative font-bold leading-none ${sm ? 'text-[15px]' : size === 'md' ? 'text-[24px]' : 'text-[34px]'}`}>{text}</span>
    </Tag>
  );
}

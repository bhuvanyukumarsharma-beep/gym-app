import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconBack } from './ui/Icons';

interface Props {
  title: string;
  /** Where the back arrow goes. Omit for a tab screen with no back arrow. */
  back?: string;
  right?: ReactNode;
  subtitle?: string;
  /** Tint the title strip with the day colour. */
  day?: string;
  /** Let a long title and subtitle wrap instead of cutting them off (calisthenics screens, C10). Gym screens keep one line. */
  wrap?: boolean;
}

export function PageHeader({ title, back, right, subtitle, day, wrap = false }: Props) {
  const line = wrap ? 'break-words' : 'truncate';
  const nav = useNavigate();
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur" data-day={day}>
      <div className="flex min-h-[60px] items-center gap-2 px-3">
        {back && (
          <button onClick={() => nav(back)} aria-label="Back" className="grid size-11 shrink-0 place-items-center rounded-full">
            <IconBack />
          </button>
        )}
        <div className={`min-w-0 flex-1 ${back ? '' : 'pl-2'} ${wrap ? 'py-2' : ''}`}>
          {/* leading-[1.15]: with truncate (overflow hidden), leading-none cut the tails of g, y and p. */}
          <h1 className={`${line} font-display text-[28px] font-bold leading-[1.15]`}>{title}</h1>
          {subtitle && <p className={`mt-0.5 ${line} text-[13px] text-muted`}>{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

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
}

export function PageHeader({ title, back, right, subtitle, day }: Props) {
  const nav = useNavigate();
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur" data-day={day}>
      <div className="flex min-h-[60px] items-center gap-2 px-3">
        {back && (
          <button onClick={() => nav(back)} aria-label="Back" className="grid size-11 shrink-0 place-items-center rounded-full">
            <IconBack />
          </button>
        )}
        <div className={`min-w-0 flex-1 ${back ? '' : 'pl-2'}`}>
          <h1 className="truncate font-display text-[28px] font-bold leading-none">{title}</h1>
          {subtitle && <p className="mt-0.5 truncate text-[13px] text-muted">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

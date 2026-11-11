import { IconExternal, IconPlay } from './ui/Icons';
import { HOWTO_SEARCH_URL } from '@/domain/constants';

/** Opens a video search for the exercise. No video is stored in the app. */
export function HowToLink({ name, className = '' }: { name: string; className?: string }) {
  return (
    <a
      href={`${HOWTO_SEARCH_URL}${encodeURIComponent(`${name} proper form`)}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-[15px] font-semibold ${className}`}
    >
      <IconPlay size={18} />
      How to do it
      <IconExternal size={15} className="text-muted" />
    </a>
  );
}

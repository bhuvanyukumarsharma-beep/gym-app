import { useEffect, useState } from 'react';
import { IconExternal, IconPlay } from './ui/Icons';
import { HOWTO_SEARCH_URL } from '@/domain/constants';

const useOnline = () => {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return online;
};

/** Opens a video search for the exercise. No video is stored in the app, so it says so when there is no connection. */
export function HowToLink({ name, className = '' }: { name: string; className?: string }) {
  const online = useOnline();
  const box = `inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-[15px] font-semibold ${className}`;
  if (!online) {
    return (
      <span role="note" className={`${box} text-muted`} data-testid="howto-offline">
        <IconPlay size={18} />
        How to do it: needs a connection
      </span>
    );
  }
  return (
    <a href={`${HOWTO_SEARCH_URL}${encodeURIComponent(`${name} proper form`)}`} target="_blank" rel="noopener noreferrer" className={box}>
      <IconPlay size={18} />
      How to do it
      <IconExternal size={15} className="text-muted" />
    </a>
  );
}

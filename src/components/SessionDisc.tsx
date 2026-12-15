import { DayDisc } from './DayDisc';
import { CALI_FOCUS_SHORT, dayScope } from '@/domain/cali/focus';
import { isDay } from '@/domain/session';
import type { Session } from '@/types';

/** The small disc for any workout: the gym day's plate, a calisthenics workout's focus plate, or a plain grey dot for Other. */
export function SessionDisc({ session }: { session: Pick<Session, 'day' | 'caliFocus'> }) {
  if (isDay(session.day)) return <DayDisc day={session.day} size="sm" />;
  if (session.day === 'cali') return <DayDisc day={dayScope('cali', session.caliFocus)} label={CALI_FOCUS_SHORT[session.caliFocus ?? 'custom']} size="sm" />;
  return <span className="size-11 shrink-0 rounded-full bg-day" />;
}

import { useState } from 'react';
import { IconCheck, IconChevron } from '@/components/ui/Icons';
import { warmupAmount } from '@/domain/cali/warmup';
import type { Exercise, WarmupItem } from '@/types';
import { WarmupPlayer } from './WarmupPlayer';

/** A block of items under its name; the cool-down is one block without a name. */
export interface WarmupGroup {
  id: string;
  name?: string;
  items: WarmupItem[];
}
interface Props {
  title: string;
  doneTitle: string;
  playLabel: string;
  groups: WarmupGroup[];
  exercises: ReadonlyMap<string, Exercise>;
  /** Exercise ids you ticked. */
  done: readonly string[];
  onTicks: (exerciseIds: string[]) => void;
  testId: string;
  /** Closed to start with (the cool-down, and a warm-up once you are logging). */
  startClosed?: boolean;
}

/** The warm-up or cool-down (calisthenics spec 7.2): tick items off, or play them one per screen. It never blocks logging. */
export function WarmupCard({ title, doneTitle, playLabel, groups, exercises, done, onTicks, testId, startClosed }: Props) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const [playing, setPlaying] = useState<WarmupItem[] | null>(null);
  const items = groups.flatMap((g) => g.items);
  if (items.length === 0) return null;
  const left = items.filter((i) => !done.includes(i.exerciseId));
  const all = left.length === 0;
  const open = choice ?? (!all && !startClosed);
  const toggle = (id: string) => onTicks(done.includes(id) ? done.filter((x) => x !== id) : [...done, id]);

  return (
    <section className="rounded-2xl bg-surface" data-testid={testId} data-done={all}>
      <h2><button onClick={() => setChoice(!open)} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 text-left">
        {all && <IconCheck size={20} className="shrink-0 text-ok" />}
        <span className="min-w-0 flex-1 font-display text-[20px] font-bold">{all ? doneTitle : title}</span>
        {!all && <span className="shrink-0 text-[13px] text-muted">{items.length - left.length} of {items.length}</span>}
        <IconChevron size={18} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`} />
      </button></h2>
      {open && (
        <div className="px-4 pb-4">
          {groups.map((g) => (
            <div key={g.id}>
              {g.name && <h3 className="pt-2 text-[13px] font-semibold text-muted">{g.name}</h3>}
              <ul>
                {g.items.map((i) => {
                  const on = done.includes(i.exerciseId);
                  return (
                    <li key={i.exerciseId}>
                      <button role="checkbox" aria-checked={on} onClick={() => toggle(i.exerciseId)} className="flex min-h-12 w-full items-center gap-3 text-left text-[15px]">
                        <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-md ${on ? 'bg-btn text-on-btn' : 'border-2 border-line'}`}>{on && <IconCheck size={16} />}</span>
                        <span className={`min-w-0 flex-1 ${on ? 'text-muted' : ''}`}>{exercises.get(i.exerciseId)?.name ?? i.exerciseId}</span>
                        <span className="num shrink-0 text-[16px] font-bold">{warmupAmount(i)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <button onClick={() => setPlaying(all ? items : left)} className="mt-3 h-12 w-full rounded-xl border border-line text-[15px] font-semibold">{playLabel}</button>
        </div>
      )}
      {playing && (
        <WarmupPlayer
          title={title} items={playing} exercises={exercises}
          onPassed={(ids) => {
            const fresh = ids.filter((id) => !done.includes(id));
            if (fresh.length > 0) onTicks([...done, ...fresh]);
          }}
          onClose={() => { setPlaying(null); setChoice(null); }}
        />
      )}
    </section>
  );
}

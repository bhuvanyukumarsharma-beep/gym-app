// One session in the plan editor (calisthenics spec 14.4): its name, how long it takes, and its exercises to move, change or add.
import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { IconChevron, IconGrip, IconPlus } from '@/components/ui/Icons';
import { useDragReorder } from '@/components/useDragReorder';
import type { PlanEditorView } from '@/data/caliRepo';
import { useExercises } from '@/data/hooks';
import { dayScope } from '@/domain/cali/focus';
import { addSlot, hasRounds, moveSlot, newSlot } from '@/domain/cali/planEdit';
import { formatDuration } from '@/domain/format';
import { moveItem } from '@/domain/reorder';
import type { TemplateSession, TemplateSlot } from '@/types';
import { AddSlotSheet } from './AddSlotSheet';
import { SlotSheet } from './SlotSheet';

interface Props {
  view: PlanEditorView;
  item: PlanEditorView['sessions'][number];
  onEdit: (change: (s: TemplateSession) => TemplateSession) => void;
  onRename: (name: string) => void;
}

export function SessionEditor({ view, item: { session, resolved, edited }, onEdit, onRename }: Props) {
  const { byId } = useExercises();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const level = view.plan.level ?? 'beginner';
  const rounds = hasRounds(session);
  const keys = session.slots.map((s) => s.key);
  const dnd = useDragReorder(keys, (next) => {
    // The drop moved one key; find which and where, so the edit works on the session as it is saved.
    const from = keys.findIndex((_, i) => keys.some((__, to) => i !== to && moveItem(keys, i, to).join() === next.join()));
    onEdit((s) => moveSlot(s, from, next.indexOf(keys[from])));
  });

  const now = (s: TemplateSlot) => resolved.slots.find((x) => x.key === s.key);
  const ladderName = (id: string) => view.ladders.find((l) => l.id === id)?.name ?? (id === '@goalSkill' ? 'your skill ladder' : id);
  /** Where the exercise comes from; a replacement for missing equipment says so instead. */
  const follows = (s: TemplateSlot): string => {
    const r = now(s);
    if (r?.note) return r.note;
    if (s.exercise) return 'Always this exercise';
    if (s.goalSkill) return 'Your goal’s skill';
    if (s.support) {
      const how = s.support.offset === -1 ? 'One step easier' : 'Near your step';
      return r ? `${how} · ${ladderName(s.support.ladder)}` : how; // without an exercise the title is the ladder
    }
    return `Follows ${ladderName(s.choose?.[0] ?? '')}`;
  };
  const titleOf = (s: TemplateSlot): string => {
    const id = now(s)?.exerciseId ?? s.exercise;
    return id ? byId.get(id)?.name ?? id : s.goalSkill ? 'Goal skill' : ladderName(s.choose?.[0] ?? s.support?.ladder ?? '');
  };
  const slot = session.slots.find((s) => s.key === open);
  const cut = resolved.dropped.filter((d) => d.kind === 'time');

  return (
    <li data-day={dayScope('cali', session.focus)} data-testid="edit-session" data-key={session.key} className="rounded-2xl bg-surface p-3">
      <div className="flex items-center gap-2">
        <span aria-hidden className="ml-1 size-3.5 shrink-0 rounded-full bg-day" />
        <input
          value={name ?? session.name}
          aria-label={`Name of ${session.name}`}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => { if (name !== null) onRename(name); setName(null); }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 font-display text-[22px] font-bold outline-none focus:border-ink"
        />
        <span className="shrink-0 text-[14px] text-muted" data-testid="edit-minutes">About {resolved.minutes} min</span>
      </div>
      {resolved.over && (
        <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[14px] font-semibold" data-testid="edit-over">
          Longer than your {view.plan.minutes} minutes.{edited ? ' Your own exercises and sets are never cut, so take something out if it is too long.' : ''}
        </p>
      )}
      <ul className="mt-2 space-y-1.5">
        {session.slots.map((s, i) => {
          const dragging = dnd.drag?.id === s.key;
          const r = now(s);
          const why = resolved.dropped.find((d) => d.key === s.key)?.reason;
          return (
            <li
              key={s.key}
              ref={dnd.register(s.key)}
              data-testid="edit-slot"
              data-slot={s.key}
              style={dragging ? { transform: `translateY(${dnd.drag!.dy}px)` } : undefined}
              className={`flex items-center rounded-xl bg-raised ${dragging ? 'relative z-10 shadow-lg' : ''} ${dnd.drag && !dragging && dnd.drag.to === i ? 'ring-2 ring-day' : ''}`}
            >
              <button {...dnd.handleProps(s.key)} aria-label={`Drag to reorder ${titleOf(s)}`} className="grid h-14 w-12 shrink-0 cursor-grab touch-none place-items-center text-muted"><IconGrip /></button>
              <button onClick={() => setOpen(s.key)} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 text-left">
                <span className="num w-7 shrink-0 text-[15px] font-bold text-muted">{s.key}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-snug">{titleOf(s)}</span>
                  <span className="block text-[13px] text-muted">{[follows(s), s.optional ? 'Optional' : null].filter(Boolean).join(' · ')}</span>
                  {!r && why && <span className="block text-[13px] text-muted">Left out for now. {why}</span>}
                </span>
                {!rounds && (
                  <span className="shrink-0 text-right">
                    <span className="num block text-[16px] font-bold">{s.sets[level]} {s.sets[level] === 1 ? 'set' : 'sets'}</span>
                    <span className="num block text-[13px] text-muted">{formatDuration(s.restS * 1000)} rest</span>
                  </span>
                )}
                <IconChevron size={16} className="shrink-0 text-muted" />
              </button>
            </li>
          );
        })}
      </ul>
      {!edited && cut.length > 0 && (
        <ul className="mt-2 space-y-1 px-1 text-[13px] text-muted" data-testid="edit-cut">{cut.map((d) => <li key={d.key}>{d.reason}</li>)}</ul>
      )}
      <button onClick={() => setAdding(true)} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line text-[15px] font-semibold"><IconPlus size={18} /> Add exercise</button>

      <Sheet open={!!slot} onClose={() => setOpen(null)} title={slot ? titleOf(slot) : ''} subtitle={slot && follows(slot)} day={dayScope('cali', session.focus)}>
        {slot && <SlotSheet key={slot.key} session={session} slot={slot} level={level} rounds={rounds} onEdit={onEdit} onClose={() => setOpen(null)} />}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add exercise" subtitle={session.name} day={dayScope('cali', session.focus)}>
        <AddSlotSheet ladders={view.ladders} locks={view.locks} onAdd={(c) => { onEdit((s) => addSlot(s, newSlot(c))); setAdding(false); }} />
      </Sheet>
    </li>
  );
}

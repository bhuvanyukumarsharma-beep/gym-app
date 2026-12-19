// The order a plan's sessions come in (calisthenics spec 14.4): drag them, take one out, or add one again.
import { IconClose, IconGrip, IconPlus } from '@/components/ui/Icons';
import { useDragReorder } from '@/components/useDragReorder';
import { dayScope } from '@/domain/cali/focus';
import type { TemplateSession } from '@/types';

export function RotationEditor({ rotation, sessions, onChange }: { rotation: readonly string[]; sessions: readonly TemplateSession[]; onChange: (keys: string[]) => void }) {
  // A session may come more than once, so each place has its own id.
  const ids = rotation.map((key, i) => `${i}:${key}`);
  const keyOf = (id: string) => id.slice(id.indexOf(':') + 1);
  const dnd = useDragReorder(ids, (next) => onChange(next.map(keyOf)));
  const byKey = new Map(sessions.map((s) => [s.key, s]));
  return (
    <div data-testid="rotation">
      <ol className="space-y-1.5">
        {ids.map((id, i) => {
          const s = byKey.get(keyOf(id));
          if (!s) return null;
          const dragging = dnd.drag?.id === id;
          return (
            <li
              key={id}
              ref={dnd.register(id)}
              data-day={dayScope('cali', s.focus)}
              data-key={s.key}
              style={dragging ? { transform: `translateY(${dnd.drag!.dy}px)` } : undefined}
              className={`flex items-center rounded-xl bg-surface ${dragging ? 'relative z-10 shadow-lg' : ''} ${dnd.drag && !dragging && dnd.drag.to === i ? 'ring-2 ring-day' : ''}`}
            >
              <button {...dnd.handleProps(id)} aria-label={`Drag to reorder ${s.name}`} className="grid size-12 shrink-0 cursor-grab touch-none place-items-center text-muted"><IconGrip /></button>
              <span aria-hidden className="size-3.5 shrink-0 rounded-full bg-day" />
              <span className="min-w-0 flex-1 truncate px-3 text-[15px] font-semibold">{i + 1}. {s.name}</span>
              <button
                disabled={rotation.length < 2}
                onClick={() => onChange(rotation.filter((_, n) => n !== i))}
                aria-label={`Take ${s.name} out of the order`}
                className="grid size-12 shrink-0 place-items-center text-muted disabled:opacity-30"
              >
                <IconClose size={18} />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {sessions.map((s) => (
          <button key={s.key} onClick={() => onChange([...rotation, s.key])} aria-label={`Add ${s.name} to the order`} className="flex min-h-12 items-center gap-1.5 rounded-xl border border-line px-3 text-[14px] font-semibold">
            <IconPlus size={16} /> {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}

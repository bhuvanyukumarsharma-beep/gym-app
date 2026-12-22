import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { PageHeader } from '@/components/PageHeader';
import { IconCheck, IconChevron, IconLock } from '@/components/ui/Icons';
import { useLadderStatuses } from '@/data/caliHooks';
import { useSettings } from '@/data/hooks';
import { AREA_LABEL, NODE_LABEL, nodeState, treeSections, type NodeState } from '@/domain/cali/ladderView';
import type { LadderStatus } from '@/domain/cali/ladders';
import type { Exercise, Ladder } from '@/types';

/** The skill tree `/cali/skills` (calisthenics spec 12.1): every ladder as a lane of steps, easiest at the bottom, or as a list. */
export function SkillTreeScreen() {
  const data = useLadderStatuses();
  const settings = useSettings();
  const showAdvanced = settings.cali?.showAdvanced ?? false;
  const [view, setView] = useState<'tree' | 'list'>('tree');
  const [openAdvanced, setOpenAdvanced] = useState(false);
  const [info, setInfo] = useState<Exercise | undefined>();

  const toggle = (
    <div role="radiogroup" aria-label="View" className="flex gap-1 rounded-full bg-raised p-1">
      {(['tree', 'list'] as const).map((v) => (
        <button key={v} role="radio" aria-checked={view === v} onClick={() => setView(v)} className={`h-12 rounded-full px-3 text-[14px] font-semibold ${view === v ? 'bg-btn text-on-btn' : ''}`}>{v === 'tree' ? 'Tree' : 'List'}</button>
      ))}
    </div>
  );

  if (!data) return <div><PageHeader title="Skill tree" back="/" /><p className="p-6 text-muted">Loading…</p></div>;
  const sections = treeSections(data.ladders, showAdvanced, data.open);
  const advancedCount = sections.reduce((n, s) => n + s.advanced.length, 0);
  const name = (id: string) => data.ctx.exercises.get(id)?.name ?? id;
  const tap = (l: Ladder, i: number) => {
    const ex = data.ctx.exercises.get(l.steps[i].exerciseId);
    if (ex) setInfo(ex); // a locked step's info sheet marks what you lack
  };

  const body = (ladders: Ladder[], advanced: boolean) =>
    view === 'tree' ? (
      <div className="scroll-x -mx-4 flex gap-3 px-4 pb-2">
        {ladders.map((l) => {
          const st = data.statuses.get(l.id);
          return st ? <Lane key={l.id} ladder={l} status={st} advanced={advanced} name={name} onNode={(i) => tap(l, i)} /> : null;
        })}
      </div>
    ) : (
      <ul className="space-y-2">
        {ladders.map((l) => {
          const st = data.statuses.get(l.id);
          return st ? <ListRow key={l.id} ladder={l} status={st} advanced={advanced} name={name} /> : null;
        })}
      </ul>
    );

  return (
    <div className="pb-10">
      <PageHeader title="Skill tree" back="/" wrap subtitle="Every ladder, easiest step at the bottom" right={toggle} />
      <div className="space-y-6 px-4 pt-4" data-testid="skill-tree" data-view={view}>
        {sections.map((s) => (
          <section key={s.area} data-day={s.area} aria-label={AREA_LABEL[s.area]}>
            <h2 className="mb-2 font-display text-[24px] font-bold">{AREA_LABEL[s.area]}</h2>
            {s.ladders.length > 0 && body(s.ladders, false)}
            {s.advanced.length > 0 && (
              <div className="mt-3">
                <button onClick={() => setOpenAdvanced((o) => !o)} aria-expanded={openAdvanced} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-line px-4 text-left font-semibold" data-testid="advanced-toggle">
                  <IconLock size={16} className="text-muted" />
                  <span className="flex-1">Advanced skills ({advancedCount})</span>
                  <IconChevron size={18} className={`text-muted transition-transform ${openAdvanced ? 'rotate-90' : ''}`} />
                </button>
                {openAdvanced && (
                  <div className="mt-3">
                    <p className="mb-2 text-[14px] text-muted">Each opens once you can do what it asks for first. To see them all now, turn on Show advanced skills in <Link to="/settings/calisthenics" className="font-semibold text-ink underline underline-offset-2">Calisthenics settings</Link>.</p>
                    {body(s.advanced, true)}
                  </div>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
      <ExerciseInfoSheet exercise={info} open={!!info} onClose={() => setInfo(undefined)} />
    </div>
  );
}

const ringR = 21;
const ringC = 2 * Math.PI * ringR;

function Node({ state, progress, index, label, reason, onClick }: { state: NodeState; progress: number; index: number; label: string; reason: string | null; onClick: () => void }) {
  const aria = `Step ${index + 1}, ${label}: ${state === 'locked' ? reason ?? NODE_LABEL.locked : NODE_LABEL[state]}${state === 'current' ? `, ${Math.round(progress * 100)}%` : ''}`;
  return (
    <li className="flex flex-col items-center">
      <button onClick={onClick} aria-label={aria} data-state={state} className="relative grid size-12 place-items-center">
        {state === 'current' && (
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 48 48" aria-hidden>
            <circle cx="24" cy="24" r={ringR} fill="none" stroke="var(--line)" strokeWidth="3" />
            <circle cx="24" cy="24" r={ringR} fill="none" stroke="var(--day)" strokeWidth="3" strokeDasharray={`${ringC * progress} ${ringC}`} strokeLinecap="round" />
          </svg>
        )}
        <span
          className={`grid size-9 place-items-center rounded-full text-[13px] font-bold ${
            state === 'done' ? 'bg-day text-on-day' : state === 'current' ? 'border-[3px] border-day bg-surface' : state === 'next' ? 'border-2 border-day bg-surface' : state === 'locked' ? 'bg-raised text-muted' : 'border border-line bg-surface text-muted'
          }`}
        >
          {state === 'done' ? <IconCheck size={16} /> : state === 'locked' ? <IconLock size={14} /> : index + 1}
        </span>
      </button>
      <span className={`mt-0.5 line-clamp-2 w-[92px] text-center text-[11px] leading-tight ${state === 'current' ? 'font-bold' : 'text-muted'}`}>{label}</span>
    </li>
  );
}

function Lane({ ladder, status, advanced, name, onNode }: { ladder: Ladder; status: LadderStatus; advanced: boolean; name: (id: string) => string; onNode: (i: number) => void }) {
  const order = ladder.steps.map((_, i) => i).reverse();
  return (
    <div className="flex w-[112px] shrink-0 flex-col rounded-2xl bg-surface p-2" data-testid="lane" data-ladder={ladder.id}>
      <Link to={`/cali/ladder/${ladder.id}`} className="mb-2 block min-h-12 text-center text-[13px] font-bold leading-tight underline-offset-2 hover:underline">
        {ladder.name.replace(/ ladder$/i, '')}
        <span className="block text-[11px] font-semibold text-muted">{status.started ? `Step ${status.workingIdx + 1} of ${ladder.steps.length}` : 'Not started'}</span>
      </Link>
      {advanced && ladder.prerequisites.length > 0 && <p className="mb-2 text-center text-[11px] text-muted">First: {ladder.prerequisites.map((p) => p.label).join('; ')}</p>}
      <ol className="flex flex-1 flex-col items-center justify-end gap-1.5">
        {order.map((i) => (
          <Node key={`${ladder.steps[i].exerciseId}-${i}`} state={nodeState(status, i)} progress={status.progress} index={i} label={name(ladder.steps[i].exerciseId)} reason={status.lockedReasons[i]} onClick={() => onNode(i)} />
        ))}
      </ol>
    </div>
  );
}

function ListRow({ ladder, status, advanced, name }: { ladder: Ladder; status: LadderStatus; advanced: boolean; name: (id: string) => string }) {
  const pct = Math.round(status.progress * 100);
  return (
    <li data-testid="ladder-row">
      <Link to={`/cali/ladder/${ladder.id}`} className="block rounded-2xl bg-surface p-3">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-semibold">{ladder.name}</span>
          {status.readyToMoveUp && <span className="shrink-0 text-[12px] font-semibold text-ok">● Ready to move up</span>}
        </span>
        <span className="block text-[13px] text-muted">
          {status.started ? `Step ${status.workingIdx + 1} of ${ladder.steps.length} · ${name(status.workingExerciseId)} · ${pct}%` : `Not started · ${ladder.steps.length} steps`}
        </span>
        {status.started && <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden><span className="block h-full rounded-full bg-day" style={{ width: `${pct}%` }} /></span>}
        {advanced && ladder.prerequisites.length > 0 && <span className="mt-1 block text-[12px] text-muted">First: {ladder.prerequisites.map((p) => p.label).join('; ')}</span>}
      </Link>
    </li>
  );
}

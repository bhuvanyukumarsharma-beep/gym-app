import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PlanView } from '@/data/caliRepo';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { dayScope } from '@/domain/cali/focus';

/** "Skill practice · 15 min" under Next up, on days that are not yours (calisthenics spec 14.6). It never moves the plan on. */
export function SkillPracticeCard({ view, blocked, onBlocked }: { view: PlanView; blocked: boolean; onBlocked: () => void }) {
  const nav = useNavigate();
  const { byId } = useExercises();
  const [starting, setStarting] = useState(false);
  const s = view.practice;
  if (!s || s.slots.length === 0) return null;
  const start = async () => {
    if (blocked) return onBlocked();
    if (starting) return;
    setStarting(true);
    try {
      nav(`/session/${await repo.cali.startPlanSession(view.plan.id, s.key)}`);
    } finally {
      setStarting(false);
    }
  };
  return (
    <section data-day={dayScope('cali', s.focus)} data-testid="skill-practice" aria-label={s.name} className="mt-3 flex items-center gap-3 rounded-2xl bg-surface p-3 pl-4">
      <span aria-hidden className="size-4 shrink-0 rounded-full bg-day" />
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">{s.name} · {s.minutes} min</h2>
        <p className="text-[13px] text-muted">{s.slots.map((x) => byId.get(x.exerciseId)?.name).filter(Boolean).join(', ')}</p>
      </div>
      <button onClick={() => void start()} disabled={starting} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold disabled:opacity-40">Start</button>
    </section>
  );
}

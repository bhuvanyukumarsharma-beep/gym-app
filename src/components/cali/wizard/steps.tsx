// The steps the plan wizard, the welcome flow and the plan editor share (calisthenics spec 3.2, 14.2): the goal, a plan you choose
// yourself, days and minutes.
import type { ReactNode } from 'react';
import { Toggle } from '@/components/ui/Toggle';
import { useGtgChoices, useLockedGoals } from '@/data/caliHooks';
import { GOALS, GOAL_BY_ID, TEMPLATES, TEMPLATE_BY_ID } from '@/data/caliSeed';
import { CALI_SESSION_MINUTES } from '@/domain/cali/constants';
import { exercisePhrase } from '@/domain/cali/format';
import { dayChoices, templateChoices, type PlanAnswers } from '@/domain/cali/onboarding';
import { TRAINING_LEVEL_WORD } from '@/domain/cali/tests';
import type { PlanTemplate, TrainingMode } from '@/types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The button bar at the bottom of a step. */
export function StepFooter({ children }: { children: ReactNode }) {
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[480px] gap-2 p-3">{children}</div>
    </div>
  );
}

function ChoiceCard({ on, title, text, note, onClick, ...data }: { on: boolean; title: string; text: string; note?: string; onClick: () => void; 'data-goal'?: string; 'data-template'?: string }) {
  return (
    <button role="radio" aria-checked={on} onClick={onClick} {...data} className={`block min-h-16 w-full rounded-2xl border-2 bg-surface px-4 py-3 text-left ${on ? 'border-day' : 'border-transparent'}`}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[17px] font-semibold">{title}</span>
        {on && <span className="shrink-0 text-[13px] font-semibold text-day">Chosen</span>}
      </span>
      <span className="block text-[14px] text-muted">{text}</span>
      {note && <span className="mt-1 block text-[13px] font-semibold">{note}</span>}
    </button>
  );
}

export function GoalList({ goalId, onPick }: { goalId: string | null; onPick: (id: string) => void }) {
  const locked = useLockedGoals();
  return (
    <div role="radiogroup" aria-label="Goal" className="space-y-2" data-testid="goals">
      {GOALS.map((g) => (
        <ChoiceCard key={g.id} data-goal={g.id} on={g.id === goalId} title={g.label} text={g.blurb} note={locked.has(g.id) ? 'Needs a base first. Your plan builds it.' : undefined} onClick={() => onPick(g.id)} />
      ))}
    </div>
  );
}

const daysText = (t: PlanTemplate): string => {
  const d = dayChoices(t);
  return d.length === 1 ? `${d[0]} days a week` : d.length === 2 ? `${d[0]} or ${d[1]} days a week` : `${d[0]} to ${d[d.length - 1]} days a week`;
};
const levelsText = (t: PlanTemplate): string =>
  t.levels.length === 3 ? 'Any level' : t.levels.map((l, i) => (i === 0 ? TRAINING_LEVEL_WORD[l] : TRAINING_LEVEL_WORD[l].toLowerCase())).join(' and ');

/** "Choose a plan myself" (spec 14.2): every plan with its days and the levels it suits. */
export function TemplateList({ templateId, mode, onPick }: { templateId: string | null; mode: TrainingMode; onPick: (t: PlanTemplate) => void }) {
  return (
    <div role="radiogroup" aria-label="Plan" className="space-y-2" data-testid="templates">
      {templateChoices(TEMPLATES, mode).map((t) => (
        <ChoiceCard key={t.id} data-template={t.id} on={t.id === templateId} title={t.name} text={t.blurb} note={`${daysText(t)} · ${levelsText(t)}`} onClick={() => onPick(t)} />
      ))}
    </div>
  );
}

export function ChoiceChips({ label, value, options, onPick }: { label: string; value: number; options: readonly number[]; onPick: (v: number) => void }) {
  return (
    <div>
      <h2 className="mb-2 font-display text-[20px] font-bold">{label}</h2>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
        {options.map((o) => (
          <button key={o} role="radio" aria-checked={o === value} onClick={() => onPick(o)} className={`num h-14 rounded-xl text-[22px] font-bold ${o === value ? 'bg-btn text-on-btn' : 'bg-surface'}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}

export function WeekdayChips({ days, onChange }: { days: readonly number[]; onChange: (days: number[]) => void }) {
  return (
    <div>
      <h2 className="font-display text-[20px] font-bold">Which days suit you?</h2>
      <p className="mb-2 text-[14px] text-muted">Optional. They only mark your week: miss a day and the plan waits for you.</p>
      <div className="grid grid-cols-4 gap-1.5" data-testid="preferred-days">
        {WEEKDAYS.map((name, i) => {
          const on = days.includes(i + 1);
          const next = on ? days.filter((d) => d !== i + 1) : [...days, i + 1].sort((a, b) => a - b);
          return (
            <button key={name} aria-pressed={on} aria-label={WEEKDAY_NAMES[i]} onClick={() => onChange(next)} className={`h-12 rounded-xl text-[14px] font-semibold ${on ? 'bg-btn text-on-btn' : 'bg-surface'}`}>
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Skill practice on rest days, for a goal with a skill (spec 14.2, 14.6). */
export function SkillPracticeToggle({ goalId, on, onChange }: { goalId: string | null; on: boolean; onChange: (on: boolean) => void }) {
  const locked = useLockedGoals();
  if (!goalId || !GOAL_BY_ID.get(goalId)?.skillLadder) return null;
  return (
    <div className="overflow-hidden rounded-2xl bg-surface" data-testid="skill-practice-toggle">
      <Toggle
        label="Skill practice on rest days"
        hint={locked.has(goalId) ? 'A short extra session. It joins once you have the base for the skill.' : 'A short extra session for your skill. It never moves your plan on.'}
        on={on}
        onChange={onChange}
      />
    </div>
  );
}

/** Greasing the groove as an extra (spec 14.2), for a goal with an exercise for it that your equipment allows. */
export function GtgToggle({ goalId, on, onChange }: { goalId: string | null; on: boolean; onChange: (on: boolean) => void }) {
  const choices = useGtgChoices();
  const id = GOAL_BY_ID.get(goalId ?? '')?.gtgExercise;
  const ex = choices?.find((c) => c.exercise.id === id)?.exercise;
  if (!ex) return null;
  return (
    <div className="overflow-hidden rounded-2xl bg-surface" data-testid="gtg-toggle">
      <Toggle label={`Grease the groove with ${exercisePhrase(ex)}`} hint="One easy set now and then through the day, from a card on Home. It stays out of your plan and your numbers." on={on} onChange={onChange} />
    </div>
  );
}

/** Changes to the answers, as address parameters. null removes one. */
export type Patch = Record<string, string | null>;

export function DaysStep({ answers: a, set }: { answers: PlanAnswers; set: (patch: Patch) => void }) {
  const t = TEMPLATE_BY_ID.get(a.templateId ?? '');
  return (
    <section className="space-y-6">
      <div>
        <ChoiceChips label="Days a week" value={a.days} options={dayChoices(t)} onPick={(d) => set({ days: String(d), on: null })} />
        {t && <p className="mt-2 text-[14px] text-muted">{t.name} is made for {daysText(t)}.</p>}
      </div>
      <ChoiceChips label="Minutes a session" value={a.minutes} options={CALI_SESSION_MINUTES} onPick={(m) => set({ min: String(m) })} />
      <WeekdayChips days={a.preferredDays} onChange={(on) => set({ on: on.join(',') })} />
      <SkillPracticeToggle goalId={a.goalId} on={a.skillPractice} onChange={(on) => set({ practice: on ? '1' : null })} />
      <GtgToggle goalId={a.goalId} on={a.gtg} onChange={(on) => set({ gtg: on ? '1' : null })} />
    </section>
  );
}

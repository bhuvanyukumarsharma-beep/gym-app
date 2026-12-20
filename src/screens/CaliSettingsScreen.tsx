import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { GoalSheet } from '@/components/cali/plan/GoalSheet';
import { IconChevron } from '@/components/ui/Icons';
import { Toggle } from '@/components/ui/Toggle';
import { useActivePlan, useCaliGoal, useGtg } from '@/data/caliHooks';
import { GOAL_BY_ID } from '@/data/caliSeed';
import { useExercises, useSettings } from '@/data/hooks';
import { DEFAULT_CALI_SETTINGS, repo } from '@/data/repo';
import { CALI_SAFETY_TEXT } from '@/domain/cali/constants';
import type { CaliSettings } from '@/types';

function Choice<T extends string | number>({ label, hint, value, options, onChange }: {
  label: string;
  hint: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="px-4 py-3">
      <p className="font-semibold">{label}</p>
      <p className="mb-2 text-[13px] text-muted">{hint}</p>
      <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-raised p-1">
        {options.map((o) => (
          <button
            key={String(o.id)}
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={`h-11 rounded-lg text-[14px] font-semibold ${value === o.id ? 'bg-btn text-on-btn' : ''}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Settings → Calisthenics settings (spec 17.3): the options that exist so far, the glossary and the safety note. */
export function CaliSettingsScreen() {
  const settings = useSettings();
  const cali: CaliSettings = { ...DEFAULT_CALI_SETTINGS, ...settings.cali };
  const plan = useActivePlan();
  const savedGoal = useCaliGoal();
  const goal = GOAL_BY_ID.get(plan?.goalId ?? savedGoal ?? '');
  const gtg = useGtg();
  const { byId } = useExercises();
  const [choosing, setChoosing] = useState(false);
  const save = (patch: Partial<CaliSettings>) => void repo.saveSettings({ cali: { ...cali, ...patch } });

  return (
    <div className="pb-6">
      <PageHeader title="Calisthenics settings" back="/settings" />
      <div className="space-y-7 px-4 pt-5">
        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Plan</h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            <button onClick={() => setChoosing(true)} data-testid="goal-row" className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left">
              <span>
                <span className="block font-semibold">Goal</span>
                <span className="block text-[13px] text-muted">{goal?.label ?? 'Not chosen yet'}</span>
              </span>
              <IconChevron size={18} className="shrink-0 text-muted" />
            </button>
            <Link to="/cali/plan" className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
              <span>
                <span className="block font-semibold">Your plan</span>
                <span className="block text-[13px] text-muted">{plan?.name ?? 'No plan yet'}</span>
              </span>
              <IconChevron size={18} className="shrink-0 text-muted" />
            </Link>
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Exercises</h2>
          <div className="overflow-hidden rounded-2xl bg-surface">
            <Toggle
              label="Show advanced skills"
              hint="Planche, front lever, one-arm work and other moves that take years. Off keeps the lists shorter."
              on={cali.showAdvanced}
              onChange={(showAdvanced) => save({ showAdvanced })}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Timers</h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            <Choice
              label="Count"
              hint="Up shows how long you have held. Down starts at the target and stops by itself."
              value={cali.holdCount}
              options={[{ id: 'up', label: 'Up' }, { id: 'down', label: 'Down' }]}
              onChange={(holdCount) => save({ holdCount })}
            />
            <Choice
              label="Count-in"
              hint="Seconds to get into position before the timer starts."
              value={cali.countInS}
              options={[{ id: 0, label: 'None' }, { id: 3, label: '3 s' }, { id: 5, label: '5 s' }]}
              onChange={(countInS) => save({ countInS })}
            />
            <Toggle label="Sounds" hint="Beeps for the count-in, before each change and when a timer ends." on={cali.sounds} onChange={(sounds) => save({ sounds })} />
            <Toggle label="Vibration" hint="A buzz when a timer ends, where your phone allows it." on={cali.vibration} onChange={(vibration) => save({ vibration })} />
          </div>
          <p className="mt-2 px-1 text-[13px] text-muted" data-testid="sound-note">Sounds come from your browser, so they follow your phone’s volume and silent switch. Some phones stay quiet or don’t vibrate; the numbers on screen always count.</p>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Pairs</h2>
          <div className="overflow-hidden rounded-2xl bg-surface">
            <Choice
              label="Rest between the two exercises of a pair"
              hint="Half: A1, half the rest, A2, half the rest. Full: all of it after each exercise."
              value={cali.pairRest}
              options={[{ id: 'half', label: 'Half' }, { id: 'full', label: 'Full' }]}
              onChange={(pairRest) => save({ pairRest })}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Extra practice</h2>
          <Link to="/cali/gtg" data-testid="gtg-row-link" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
            <span>
              <span className="block font-semibold">Greasing the groove</span>
              <span className="block text-[13px] text-muted">{gtg?.on ? `On · ${byId.get(gtg.exerciseId)?.name ?? ''}, ${gtg.dailySets} sets a day` : 'Off · one easy set now and then through the day'}</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Level test</h2>
          <div className="overflow-hidden rounded-2xl bg-surface">
            <Choice
              label="Retest reminder"
              hint="A card on Home when it is time to test again. A block is 4 weeks."
              value={cali.retest}
              options={[{ id: 'block', label: 'Every block' }, { id: '6w', label: '6 weeks' }, { id: 'off', label: 'Off' }]}
              onChange={(retest) => save({ retest })}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Help</h2>
          <Link to="/help/glossary" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
            <span>
              <span className="block font-semibold">Glossary</span>
              <span className="block text-[13px] text-muted">Tuck, straddle, GTG, EMOM and other words in plain English</span>
            </span>
            <IconChevron size={18} className="shrink-0 text-muted" />
          </Link>
        </section>

        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Safety</h2>
          <p className="rounded-2xl bg-surface p-4 text-[14px]" data-testid="cali-safety">{CALI_SAFETY_TEXT}</p>
        </section>
      </div>
      <GoalSheet open={choosing} onClose={() => setChoosing(false)} />
    </div>
  );
}

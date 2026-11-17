import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { useProfile } from '@/data/hooks';
import { repo } from '@/data/repo';
import { formatDateLong } from '@/domain/format';
import { GOALS, GOAL_RATE, goalRangeText, type Goal, type Sex } from '@/domain/profile';

const SEX: { id: Sex; label: string }[] = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'other', label: 'Other' },
];

/** Settings → Me and my goal. The goal sets the weekly body weight rate that counts as on track (logic 11). */
export function ProfileScreen() {
  const { profile, ready } = useProfile();
  const [height, setHeight] = useState('');
  const [year, setYear] = useState('');
  // Fill the boxes once, when the saved profile has loaded. Later saves must not overwrite what you are still typing in the other box.
  const filled = useRef(false);
  useEffect(() => {
    if (!ready || filled.current) return;
    filled.current = true;
    setHeight(profile?.heightCm != null ? String(profile.heightCm) : '');
    setYear(profile?.birthYear != null ? String(profile.birthYear) : '');
  }, [ready, profile?.heightCm, profile?.birthYear]);

  const goal: Goal | null = profile?.goal ?? null;
  const num = (t: string) => (t.trim() === '' ? undefined : Number(t.replace(',', '.')));

  return (
    <div className="pb-10">
      <PageHeader title="Me and my goal" back="/settings" subtitle="Used for the body weight rate, nothing else" />
      <div className="space-y-7 px-4 pt-5">
        <section>
          <h2 className="mb-2 font-display text-[20px] font-bold">Goal</h2>
          <div role="radiogroup" aria-label="Goal" className="space-y-2">
            {GOALS.map((g) => (
              <button
                key={g}
                role="radio"
                aria-checked={goal === g}
                onClick={() => void repo.saveProfile({ goal: g })}
                className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-2 text-left ${goal === g ? 'border-ink bg-surface' : 'border-line'}`}
              >
                <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${goal === g ? 'border-ink' : 'border-line'}`}>
                  {goal === g && <span className="size-3 rounded-full bg-ink" />}
                </span>
                <span>
                  <span className="block font-semibold">{GOAL_RATE[g].label}</span>
                  <span className="block text-[13px] text-muted">On track: {goalRangeText(g)} of body weight a week</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[13px] text-muted">
            {profile ? `This goal started on ${formatDateLong(profile.goalSetOn)}. Changing it starts a new band on the body weight chart from that day.` : 'Pick one and the body weight chart shows the band to stay inside, and the app tells you when your rate is off.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-[20px] font-bold">About you <span className="text-[14px] font-normal text-muted">(optional)</span></h2>
          <label className="block text-sm font-semibold text-muted">
            Height (cm)
            <input
              inputMode="numeric"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              onBlur={() => void repo.saveProfile({ heightCm: num(height) })}
              className="num mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-3 text-[18px] font-normal text-ink"
            />
          </label>
          <label className="block text-sm font-semibold text-muted">
            Year of birth
            <input
              inputMode="numeric"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              onBlur={() => void repo.saveProfile({ birthYear: num(year) })}
              className="num mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-3 text-[18px] font-normal text-ink"
            />
          </label>
          <div role="radiogroup" aria-label="Sex" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">
            {SEX.map((s) => (
              <button key={s.id} role="radio" aria-checked={profile?.sex === s.id} onClick={() => void repo.saveProfile({ sex: profile?.sex === s.id ? undefined : s.id })} className={`h-12 rounded-xl text-[15px] font-semibold ${profile?.sex === s.id ? 'bg-btn text-on-btn' : ''}`}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted">Stays on this phone and is included in your backup.</p>
        </section>
      </div>
    </div>
  );
}

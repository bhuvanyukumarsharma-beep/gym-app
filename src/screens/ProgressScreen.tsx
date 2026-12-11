import { useEffect } from 'react';
import { NavLink, Navigate, useParams } from 'react-router-dom';
import { ExercisesTab } from '@/components/progress/ExercisesTab';
import { preloadProgressCharts } from '@/components/charts/chartModules';
import { BalanceTab } from '@/components/progress/BalanceTab';
import { BodyWeightTab } from '@/components/progress/BodyWeightTab';
import { FeedTab } from '@/components/progress/FeedTab';
import { MusclesTab } from '@/components/progress/MusclesTab';
import { PhotosTab } from '@/components/progress/PhotosTab';
import { RecapsTab } from '@/components/progress/RecapsTab';
import { RecordsTab } from '@/components/progress/RecordsTab';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { useCoachState } from '@/data/hooks';

/** The Progress tabs (spec 4, and Records, Photos and Recaps from spec 7). */
const TABS = [
  { key: 'exercises', label: 'Exercises' },
  { key: 'muscles', label: 'Muscles' },
  { key: 'balance', label: 'Balance' },
  { key: 'weight', label: 'Body weight' },
  { key: 'records', label: 'Records' },
  { key: 'photos', label: 'Photos' },
  { key: 'recaps', label: 'Recaps' },
  { key: 'feed', label: 'Feed' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const SUBTITLE: Record<TabKey, string> = {
  exercises: 'Your lifts so far',
  muscles: 'Where your training lands',
  balance: 'Is it even?',
  weight: 'Body weight and measurements',
  records: 'Every personal best',
  photos: 'Stays on this phone',
  recaps: 'Month by month',
  feed: 'What changed, week by week',
};

/** Progress: the active tab lives in the URL (/progress/exercises), so Back returns to the tab you were on. */
export function ProgressScreen() {
  const { tab } = useParams();
  const coach = useCoachState();
  // Load the chart code while you look at the first tab, so Balance and Body weight draw at once when you tap them.
  useEffect(() => {
    const load = preloadProgressCharts;
    const idle = (window as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    if (idle) idle(load);
    else setTimeout(load, 300);
  }, []);
  const active = TABS.find((t) => t.key === tab)?.key as TabKey | undefined;
  if (!active) return <Navigate to="/progress/exercises" replace />;

  return (
    <div>
      <PageHeader
        title="Progress"
        subtitle={SUBTITLE[active]}
        right={coach?.enabled ? <Link to="/coach" className="grid h-11 shrink-0 place-items-center rounded-xl border border-line px-3 text-[15px] font-semibold">Coach</Link> : undefined}
      />
      <div className="scroll-x sticky top-[60px] z-10 border-b border-line bg-bg/95 backdrop-blur">
        <div role="tablist" aria-label="Progress views" className="mx-auto flex max-w-[480px] gap-1 px-3 py-2">
          {TABS.map((t) => (
            <NavLink
              key={t.key}
              to={`/progress/${t.key}`}
              role="tab"
              aria-selected={active === t.key}
              replace
              className={`grid h-12 shrink-0 place-items-center rounded-xl px-5 text-[15px] font-semibold ${active === t.key ? 'bg-btn text-on-btn' : 'text-muted'}`}
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      </div>
      {active === 'exercises' && <ExercisesTab />}
      {active === 'muscles' && <MusclesTab />}
      {active === 'balance' && <BalanceTab />}
      {active === 'weight' && <BodyWeightTab />}
      {active === 'records' && <RecordsTab />}
      {active === 'photos' && <PhotosTab />}
      {active === 'recaps' && <RecapsTab />}
      {active === 'feed' && <FeedTab />}
    </div>
  );
}

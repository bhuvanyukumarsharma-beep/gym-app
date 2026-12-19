import { Link } from 'react-router-dom';
import { ProfileList, StrengthRadar } from '@/components/cali/StrengthRadar';
import { Sparkline } from '@/components/charts/Sparkline';
import { IconChevron } from '@/components/ui/Icons';
import { useTestProgress } from '@/data/caliHooks';
import { LEVEL_NAMES } from '@/data/caliSeed';
import { dayScope } from '@/domain/cali/focus';
import { testShortName, type TestTrend } from '@/domain/cali/tests';
import { formatDateLong, formatDateShort, formatDateWeekday, pluralize } from '@/domain/format';

/** Screens opened from here go back here. */
const FROM = { from: '/progress/tests' };

function TrendRow({ t }: { t: TestTrend }) {
  const level = (x: number | null) => (x == null ? '' : ` ·\u00a0level\u00a0${x}`);
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3" data-testid="test-trend" data-test={t.test.id}>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-muted">{testShortName(t.test)}</span>
        <span className="block text-[17px] font-semibold leading-tight">{t.latest.text}{level(t.latest.level)}</span>
        <span className="mt-0.5 block text-[13px] text-muted">
          {t.before ? `${formatDateShort(t.latest.date)} · before: ${t.before.text}${level(t.before.level)}` : `First test ${formatDateShort(t.latest.date)}`}
        </span>
      </span>
      {/* Decorative: the numbers are in the text. */}
      <span aria-hidden className="shrink-0"><Sparkline values={t.values} /></span>
    </li>
  );
}

/** Progress → Tests (calisthenics spec 13.5): the latest radar, a line per test over time, and every test workout. */
export function TestsTab() {
  const data = useTestProgress();
  const scope = dayScope('cali', 'test');
  if (!data) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  const { report, trends, sessions } = data;
  if (!report) {
    return (
      <div data-day={scope} className="px-6 py-12 text-center" data-testid="tests-empty">
        <p className="text-[15px] text-muted">No level test yet. It finds the right starting steps and shows your strength profile here.</p>
        <Link to="/cali/test" state={FROM} className="mt-5 grid h-14 place-items-center rounded-2xl bg-day text-[17px] font-semibold text-on-day">Take the level test</Link>
      </div>
    );
  }
  return (
    <div data-day={scope} className="space-y-6 px-4 pb-8 pt-4" data-testid="tests-tab">
      <section aria-labelledby="tests-profile">
        <h2 id="tests-profile" className="font-display text-[22px] font-bold">Strength profile</h2>
        <p className="text-[13px] text-muted">{formatDateLong(report.date)}</p>
        <div className="mt-2 rounded-2xl bg-surface p-4">
          <StrengthRadar profile={report.profile} before={report.before} />
          {report.before && (
            <p className="mt-1 flex items-center justify-center gap-4 text-[13px] text-muted">
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-sm bg-day opacity-60" />Latest</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-dashed border-muted" />Test before</span>
            </p>
          )}
          <div className="mt-3"><ProfileList profile={report.profile} levelNames={LEVEL_NAMES} /></div>
        </div>
      </section>

      <section aria-labelledby="tests-trends">
        <h2 id="tests-trends" className="font-display text-[22px] font-bold">Each test over time</h2>
        <ul className="mt-2 space-y-2">{trends.map((t) => <TrendRow key={t.test.id} t={t} />)}</ul>
      </section>

      <Link to="/cali/test" state={FROM} className="grid h-14 place-items-center rounded-2xl bg-btn text-[17px] font-semibold text-on-btn">Test again</Link>

      <section aria-labelledby="tests-list">
        <h2 id="tests-list" className="font-display text-[22px] font-bold">Your tests</h2>
        <ul className="mt-2 space-y-2" data-testid="test-sessions">
          {sessions.map((s) => (
            <li key={s.sessionId}>
              <Link to={`/cali/test/${s.sessionId}`} state={FROM} className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{formatDateWeekday(s.date)}</span>
                  <span className="block text-[13px] text-muted">{pluralize(s.results.length, 'result')}</span>
                </span>
                <IconChevron size={18} className="shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

import { Link, useNavigate } from 'react-router-dom';
import { repo } from '@/data/repo';

/** The short welcome flow, from "What do you train?" on (spec 3.4). Both is ticked for someone who already trains in the gym. */
const TRY_LINK = '/welcome?step=train&mode=both&from=home';
const SET_UP_LINK = '/welcome?step=train&from=home';

/**
 * One card on the gym Home (spec 3.4): "New: calisthenics" for an owner updating with data, or "Set up calisthenics" for someone
 * who skipped the welcome flow. Not now on the set-up card means you train in the gym, so the mode becomes Gym.
 */
export function GymHomeCaliCard({ kind }: { kind: 'whatsNew' | 'setUp' }) {
  const nav = useNavigate();
  const whatsNew = kind === 'whatsNew';
  const notNow = () => (whatsNew ? repo.cali.dismissWhatsNew() : repo.saveSettings({ trainingMode: 'gym', homeMode: 'gym' }));
  return (
    <section data-day="full" data-testid={whatsNew ? 'whats-new' : 'set-up-cali'} className="mt-5 rounded-2xl border-2 border-day bg-surface p-4">
      <h2 className="font-display text-[22px] font-bold leading-tight">{whatsNew ? 'New: calisthenics' : 'Set up calisthenics'}</h2>
      <p className="mt-1 text-[15px] text-muted">
        {whatsNew
          ? 'Bodyweight ladders, plans and level tests. Your gym data is unchanged.'
          : 'Train with your bodyweight at home, in a park or at the gym. Choose Calisthenics or Both, then tick the equipment you have.'}
      </p>
      <div className="mt-3 flex gap-2">
        <button onClick={() => nav(whatsNew ? TRY_LINK : SET_UP_LINK)} className="h-12 flex-1 rounded-xl bg-btn text-[15px] font-bold text-on-btn">
          {whatsNew ? 'Take a look' : 'Set up'}
        </button>
        <button onClick={() => void notNow()} className="h-12 flex-1 rounded-xl border border-line text-[15px] font-semibold">
          Not now
        </button>
      </div>
    </section>
  );
}

/** The small text link at the bottom of the gym Home (spec 4.6). It goes once you choose Calisthenics or Both, or hide it. */
export function TryCalisthenicsLink() {
  return (
    <div className="mt-6 flex items-center justify-center gap-1 text-[14px]">
      <Link to={TRY_LINK} className="inline-flex min-h-12 items-center px-2 font-semibold underline underline-offset-2">
        Try calisthenics
      </Link>
      <span className="text-muted" aria-hidden>·</span>
      <button onClick={() => void repo.cali.dismissTryLink()} className="inline-flex min-h-12 items-center px-2 text-muted underline underline-offset-2">
        Hide
      </button>
    </div>
  );
}

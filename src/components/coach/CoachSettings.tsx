import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { useCoachPayload, useCoachState, useSettings } from '@/data/hooks';
import { repo } from '@/data/repo';
import { coachProblemText, isThinData } from '@/domain/coach';
import { isoDateLocal } from '@/domain/time';
import { testConnection, useCoach } from '@/state/coach';

/** The Coach row for someone who has never entered a passcode (SPEC 17.4, 20.2). */
export const COACH_PRIVATE_TEXT = 'AI review — private to the app owner. If you were given a passcode, enter it here.';

/** The Coach's server only exists on the deployed https address. */
function onDeployedAddress(): boolean {
  if (typeof location === 'undefined') return true;
  return location.protocol === 'https:' && !['localhost', '127.0.0.1'].includes(location.hostname);
}

/** Settings → Coach: on/off with a plain explanation first, the passcode, Test connection, What gets sent, Delete history. */
export function CoachSettings() {
  const state = useCoachState();
  const settings = useSettings();
  const [explaining, setExplaining] = useState(false);
  const [showing, setShowing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [test, setTest] = useState<{ kind: 'ok' | 'error' | 'busy'; text: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!state) return null;
  const passcode = typed ?? state.passcode;

  const turnOff = async () => {
    useCoach.getState().cancel(); // a request on its way stops now
    await repo.setCoachEnabled(false);
    setNote('The Coach is off. Nothing is sent.');
  };
  const savePasscode = async () => {
    await repo.setCoachPasscode(passcode);
    setTyped(null);
    setNote(passcode.trim() ? 'Passcode saved on this phone. It is never in a backup.' : 'Passcode removed.');
  };
  const runTest = async () => {
    if (!passcode.trim()) return setTest({ kind: 'error', text: 'Type the passcode first.' });
    if (passcode !== state.passcode) await savePasscode();
    setTest({ kind: 'busy', text: 'Testing…' });
    const r = await testConnection(passcode.trim());
    setTest(r.ok ? { kind: 'ok', text: 'Connected. The server is set up and the passcode is right.' } : { kind: 'error', text: r.problem === 'aborted' ? 'Cancelled.' : coachProblemText(r.problem) });
  };

  return (
    <section id="coach">
      <h2 className="mb-2 font-display text-[20px] font-bold">Coach</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        <Toggle
          label="Daily AI review"
          hint={!state.passcode ? COACH_PRIVATE_TEXT : state.enabled ? 'On. Sends a text summary of your training to Google Gemini when you ask for a review.' : 'Off. Nothing is sent. Turn on to get a short written review of your training.'}
          on={state.enabled}
          onChange={(on) => (on ? setExplaining(true) : void turnOff())}
        />
        {state.enabled && (
          <Toggle
            label="Review after each workout"
            hint="Asks once, automatically, when you finish a workout. Off: only when you tap Get today’s review."
            on={settings.coachAfterWorkout === true}
            onChange={(coachAfterWorkout) => void repo.saveSettings({ coachAfterWorkout })}
          />
        )}
      </div>

      {!onDeployedAddress() && (
        <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[13px]" data-testid="coach-local-note">
          The Coach server only runs on the deployed https address. Here, Test connection and reviews will say there is no server.
        </p>
      )}

      {/* Someone without a passcode can enter one here without turning anything on (SPEC 17.4). */}
      {(state.enabled || !state.passcode) && (
        <div className="mt-3 space-y-3 rounded-2xl bg-surface p-3">
          <div>
            <label htmlFor="coach-passcode" className="block text-[15px] font-semibold">Passcode</label>
            <p className="text-[13px] text-muted">{state.passcode || state.enabled ? 'The one you set as COACH_PASSCODE in Netlify. Saved on this phone only.' : 'Only if the app’s owner gave you one. Saved on this phone only.'}</p>
            <div className="mt-1.5 flex gap-2">
              <input
                id="coach-passcode"
                type={visible ? 'text' : 'password'}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={passcode}
                onChange={(e) => setTyped(e.target.value)}
                className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-ink outline-none focus:border-ink"
              />
              <button onClick={() => setVisible(!visible)} aria-pressed={visible} className="h-12 shrink-0 rounded-xl border border-line px-3 text-[15px] font-semibold">{visible ? 'Hide' : 'Show'}</button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={() => void savePasscode()} disabled={typed === null} className="h-12 rounded-xl border border-line font-semibold disabled:opacity-40">Save passcode</button>
              <button onClick={() => void runTest()} disabled={test?.kind === 'busy'} className="h-12 rounded-xl bg-btn font-semibold text-on-btn disabled:opacity-40">Test connection</button>
            </div>
            {test && <p role="status" data-testid="coach-test-result" className={`mt-2 rounded-xl px-3 py-2 text-[14px] ${test.kind === 'ok' ? 'bg-ok/15' : test.kind === 'error' ? 'bg-danger/15' : 'bg-raised'}`}>{test.text}</p>}
          </div>
        </div>
      )}

      <div className="mt-2 space-y-2">
        <button onClick={() => setShowing(true)} className="h-12 w-full rounded-xl border border-line font-semibold">What gets sent</button>
        {state.enabled || state.history.length > 0 || state.latest ? (
          <button onClick={() => setClearing(true)} disabled={state.history.length === 0 && !state.latest} className="h-12 w-full rounded-xl border border-line font-semibold disabled:opacity-40">Delete Coach history</button>
        ) : null}
      </div>
      {note && <p role="status" className="mt-2 text-[13px] text-muted">{note}</p>}

      <CoachExplainSheet
        open={explaining}
        onClose={() => setExplaining(false)}
        onShow={() => setShowing(true)}
        onTurnOn={async () => {
          await repo.setCoachEnabled(true);
          setExplaining(false);
          setNote(state.passcode ? 'The Coach is on.' : 'The Coach is on. Enter the passcode below, then tap Test connection.');
        }}
      />
      <CoachPayloadSheet open={showing} onClose={() => setShowing(false)} />
      <ConfirmDialog
        open={clearing}
        danger
        title="Delete Coach history?"
        confirmLabel="Delete history"
        onCancel={() => setClearing(false)}
        onConfirm={async () => {
          await repo.clearCoachData();
          setClearing(false);
          setNote('Coach history deleted. Your workouts did not change.');
        }}
      >
        This removes today’s review and the reviews of the last 14 days from this phone. Your workouts, and the on/off setting, stay.
      </ConfirmDialog>
    </section>
  );
}

/** The plain explanation you read before the Coach is turned on. Only "Turn on" turns it on. */
function CoachExplainSheet({ open, onClose, onTurnOn, onShow }: { open: boolean; onClose: () => void; onTurnOn: () => void; onShow: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Turn on the Coach?" subtitle="Read this first">
      <ul className="space-y-2.5 text-[15px] leading-snug">
        <li><strong>What is sent:</strong> when you ask for a review, a text summary of the last few weeks goes to your app’s server and on to Google Gemini: dates, exercise names, kg, reps, sets per muscle, felt and pain marks, body weight and the app’s own suggestions. In Calisthenics or Both mode, also your ladder steps and scores, your plan’s week and your level test levels; exercises you made yourself go as “Custom exercise”. No name, no email, no notes, no times of day.</li>
        <li><strong>Photos are never sent.</strong> Progress photos stay on this phone.</li>
        <li><strong>Google’s free tier:</strong> Google may use what is sent to improve its products.</li>
        <li><strong>Offline:</strong> the app works exactly as before. Only the review needs a connection.</li>
        <li><strong>Advice, not medical advice.</strong> The review never replaces the app’s pain safety message, and it does not change your data, targets or suggestions.</li>
        <li>Nothing is sent until you tap Get today’s review (or turn on Review after each workout). Turn the Coach off at any time to stop it.</li>
      </ul>
      <button onClick={onShow} className="mt-4 h-12 w-full rounded-xl border border-line font-semibold">See exactly what gets sent</button>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={onClose} className="h-12 rounded-xl border border-line font-semibold">Not now</button>
        <button onClick={onTurnOn} className="h-12 rounded-xl bg-btn font-semibold text-on-btn">Turn on</button>
      </div>
    </Sheet>
  );
}

/** The exact JSON the Coach would send today, read-only, with Copy. Worked out only while the sheet is open. */
function CoachPayloadSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = isoDateLocal(new Date());
  const payload = useCoachPayload(open, today);
  const [copied, setCopied] = useState(false);
  const text = payload ? JSON.stringify(payload, null, 2) : '';
  return (
    <Sheet open={open} onClose={() => { setCopied(false); onClose(); }} title="What gets sent" subtitle={`Today, ${today}. This exact text, nothing else.`}>
      {payload === undefined || payload === null ? (
        <p className="text-muted">Working it out…</p>
      ) : (
        <>
          {isThinData(payload) && <p className="mb-2 rounded-xl bg-raised px-3 py-2 text-[14px]">With fewer than 3 workouts in the last 4 weeks, nothing is sent: the app asks for a few more workouts first.</p>}
          <pre data-testid="coach-payload" tabIndex={0} aria-label="The summary the Coach sends" className="max-h-[50dvh] overflow-auto rounded-xl bg-raised p-3 text-[12px] leading-snug">{text}</pre>
          <button
            onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false))}
            className="mt-3 h-12 w-full rounded-xl border border-line font-semibold"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          <p className="mt-2 text-[13px] text-muted">The passcode is sent in a separate header so the server knows the request is yours. It is not part of this summary.</p>
        </>
      )}
    </Sheet>
  );
}

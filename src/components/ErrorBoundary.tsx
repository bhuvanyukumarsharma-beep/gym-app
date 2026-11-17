import { Component, type ReactNode } from 'react';
import { saveBackupFile } from '@/state/saveBackup';

interface State {
  error: Error | null;
  saved: string | null;
}

/**
 * The safety net around the whole app: if a screen crashes, you can still go home and save a backup, so data is never trapped
 * behind a bug. The error is logged to the console.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, saved: null };

  static getDerivedStateFromError(error: Error): State {
    return { error, saved: null };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('Gym App: a screen crashed', error, info.componentStack);
  }

  private backup = async () => {
    try {
      const r = await saveBackupFile();
      this.setState({ saved: r.method === 'cancelled' ? 'Not saved.' : `Backup saved: ${r.workouts} workouts.` });
    } catch (e) {
      console.error('Gym App: backup from the error screen failed', e);
      this.setState({ saved: 'The backup could not be saved. Your data is still on this phone.' });
    }
  };

  private home = () => {
    window.location.assign(import.meta.env.BASE_URL);
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto min-h-dvh max-w-[480px] bg-bg p-6 text-ink">
        <h1 className="font-display text-[32px] font-bold leading-tight">Something went wrong on this screen</h1>
        <p className="mt-2 text-[15px] text-muted">Your workouts are safe on this phone. Go back to Home, and save a backup if you like.</p>
        <div className="mt-5 space-y-3">
          <button onClick={this.home} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Go home</button>
          <button onClick={() => void this.backup()} className="h-14 w-full rounded-2xl border border-line text-[17px] font-semibold">Save a backup</button>
        </div>
        {this.state.saved && <p role="status" className="mt-3 rounded-xl bg-raised px-3 py-2 text-[14px]">{this.state.saved}</p>}
        <p className="mt-5 break-words text-[12px] text-muted">{this.state.error.message}</p>
      </div>
    );
  }
}

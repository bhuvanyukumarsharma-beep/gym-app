import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { BottomNav } from '@/components/BottomNav';
import { repo } from '@/data/repo';
import { useTheme } from '@/state/theme';
import { ExerciseFormScreen } from '@/screens/ExerciseFormScreen';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { LoggerScreen } from '@/screens/LoggerScreen';
import { PickerScreen } from '@/screens/PickerScreen';
import { ProgressScreen } from '@/screens/ProgressScreen';
import { SessionScreen } from '@/screens/SessionScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { SummaryScreen } from '@/screens/SummaryScreen';

function Shell() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-bg">
      <Outlet />
    </div>
  );
}

/** Screens with the bottom tab bar. */
function Tabs() {
  return (
    <>
      <div className="pb-24">
        <Outlet />
      </div>
      <BottomNav />
    </>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    useTheme.getState().start();
    repo
      .init()
      .then(() => {
        setReady(true);
        // Ask the browser not to clear our data when the phone is low on space. Silent; may be refused.
        void navigator.storage?.persist?.();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-[480px] p-8">
        <h1 className="font-display text-3xl font-bold">The app could not open its storage</h1>
        <p className="mt-2 text-muted">{error}</p>
        <p className="mt-2 text-muted">If you are in a private tab, open the app in a normal tab. Nothing was deleted.</p>
      </div>
    );
  }
  if (!ready) return <div className="grid min-h-dvh place-items-center text-muted">Loading…</div>;

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route element={<Shell />}>
          <Route element={<Tabs />}>
            <Route index element={<HomeScreen />} />
            <Route path="history" element={<HistoryScreen />} />
            <Route path="progress" element={<ProgressScreen />} />
            <Route path="settings" element={<SettingsScreen />} />
          </Route>
          <Route path="exercise/new" element={<ExerciseFormScreen />} />
          <Route path="exercise/:id/edit" element={<ExerciseFormScreen />} />
          <Route path="start/:day" element={<PickerScreen mode="start" />} />
          <Route path="session/:sessionId" element={<SessionScreen />} />
          <Route path="session/:sessionId/add" element={<PickerScreen mode="add" />} />
          <Route path="session/:sessionId/log/:entryId" element={<LoggerScreen />} />
          <Route path="session/:sessionId/summary" element={<SummaryScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

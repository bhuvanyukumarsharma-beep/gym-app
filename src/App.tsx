import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { BottomNav } from '@/components/BottomNav';
import { SafetyBanner } from '@/components/SafetyBanner';
import { repo } from '@/data/repo';
import { useTheme } from '@/state/theme';
import { ExerciseFormScreen } from '@/screens/ExerciseFormScreen';
import { GymScreen } from '@/screens/GymScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { RecapScreen } from '@/screens/RecapScreen';
import { ReportScreen } from '@/screens/ReportScreen';
import { TargetsScreen } from '@/screens/TargetsScreen';
import { IntervalTimerScreen } from '@/screens/IntervalTimerScreen';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { MuscleScreen } from '@/screens/MuscleScreen';
import { LogRoute } from '@/screens/LogRoute';
import { LadderScreen } from '@/screens/LadderScreen';
import { SkillTreeScreen } from '@/screens/SkillTreeScreen';
import { TestIntroScreen } from '@/screens/TestIntroScreen';
import { TestResultsScreen } from '@/screens/TestResultsScreen';
import { TestRunScreen } from '@/screens/TestRunScreen';
import { PlanScreen } from '@/screens/PlanScreen';
import { PlanEditorScreen } from '@/screens/PlanEditorScreen';
import { PlansScreen } from '@/screens/PlansScreen';
import { PlanWizardScreen } from '@/screens/PlanWizardScreen';
import { WelcomeScreen } from '@/screens/WelcomeScreen';
import { PickerScreen } from '@/screens/PickerScreen';
import { ProgressScreen } from '@/screens/ProgressScreen';
import { SessionScreen } from '@/screens/SessionScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { SummaryScreen } from '@/screens/SummaryScreen';
import { CoachScreen } from '@/screens/CoachScreen';
import { AddExercisesRoute } from '@/screens/AddExercisesRoute';
import { CaliPickerScreen } from '@/screens/CaliPickerScreen';
import { CaliSettingsScreen } from '@/screens/CaliSettingsScreen';
import { GtgScreen } from '@/screens/GtgScreen';
import { GlossaryScreen } from '@/screens/GlossaryScreen';
import { KitScreen } from '@/screens/KitScreen';

// The chart screens load on demand, so the charting library does not slow down opening the app.
const ExerciseDetailScreen = lazy(() => import('@/screens/ExerciseDetailScreen').then((m) => ({ default: m.ExerciseDetailScreen })));

function Shell() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-bg">
      <SafetyBanner />
      <Suspense fallback={<div className="grid min-h-dvh place-items-center text-muted">Loading…</div>}>
        <Outlet />
      </Suspense>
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
      // Works out the training mode on first open after the calisthenics update (spec 17.1) before Home draws.
      .then(() => repo.cali.applyStartupMode())
      .then(() => {
        setReady(true);
        // Date-based rules look again, in the background: the app does not wait for them.
        void repo.openedApp();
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
            <Route path="progress" element={<Navigate to="/progress/exercises" replace />} />
            <Route path="progress/:tab" element={<ProgressScreen />} />
            <Route path="settings" element={<SettingsScreen />} />
            <Route path="settings/gym" element={<GymScreen />} />
            <Route path="settings/profile" element={<ProfileScreen />} />
            <Route path="settings/targets" element={<TargetsScreen />} />
            <Route path="settings/kit" element={<KitScreen />} />
            <Route path="settings/calisthenics" element={<CaliSettingsScreen />} />
            <Route path="help/glossary" element={<GlossaryScreen />} />
          </Route>
          <Route path="progress/exercise/:id" element={<ExerciseDetailScreen />} />
          <Route path="muscle/:id" element={<MuscleScreen />} />
          <Route path="coach" element={<CoachScreen />} />
          <Route path="recap" element={<RecapScreen />} />
          <Route path="recap/:month" element={<RecapScreen />} />
          <Route path="report" element={<ReportScreen />} />
          <Route path="report/:weekStart" element={<ReportScreen />} />
          <Route path="exercise/new" element={<ExerciseFormScreen />} />
          <Route path="exercise/:id/edit" element={<ExerciseFormScreen />} />
          <Route path="start/:day" element={<PickerScreen mode="start" />} />
          <Route path="cali/start/:focus" element={<CaliPickerScreen mode="start" />} />
          <Route path="cali/plan" element={<PlanScreen />} />
          <Route path="cali/plan/new" element={<PlanWizardScreen />} />
          <Route path="cali/plan/:id/edit" element={<PlanEditorScreen />} />
          <Route path="cali/plans" element={<PlansScreen />} />
          <Route path="cali/gtg" element={<GtgScreen />} />
          <Route path="welcome" element={<WelcomeScreen />} />
          <Route path="cali/skills" element={<SkillTreeScreen />} />
          <Route path="cali/ladder/:id" element={<LadderScreen />} />
          <Route path="cali/test" element={<TestIntroScreen />} />
          <Route path="cali/test/run/:sessionId" element={<TestRunScreen />} />
          <Route path="cali/test/:sessionId" element={<TestResultsScreen />} />
          <Route path="session/:sessionId" element={<SessionScreen />} />
          <Route path="session/:sessionId/timer" element={<IntervalTimerScreen />} />
          <Route path="session/:sessionId/add" element={<AddExercisesRoute />} />
          <Route path="session/:sessionId/log/:entryId" element={<LogRoute />} />
          <Route path="session/:sessionId/summary" element={<SummaryScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

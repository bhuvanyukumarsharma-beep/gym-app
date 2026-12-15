import { useParams } from 'react-router-dom';
import { useSession } from '@/data/hooks';
import { CaliPickerScreen } from '@/screens/CaliPickerScreen';
import { PickerScreen } from '@/screens/PickerScreen';

/** session/:id/add: a calisthenics workout gets the calisthenics picker; every gym workout keeps the gym picker as it was. */
export function AddExercisesRoute() {
  const { sessionId } = useParams();
  const { session, ready } = useSession(sessionId);
  if (!ready) return <div className="grid min-h-dvh place-items-center text-muted">Loading…</div>;
  return session?.day === 'cali' ? <CaliPickerScreen mode="add" /> : <PickerScreen mode="add" />;
}

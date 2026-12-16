import { useParams } from 'react-router-dom';
import { useExercises, useSession, useSessionEntries } from '@/data/hooks';
import { CaliLoggerScreen } from '@/screens/CaliLoggerScreen';
import { LoggerScreen } from '@/screens/LoggerScreen';

/**
 * session/:id/log/:entryId. A calisthenics exercise in a calisthenics workout gets the calisthenics logger (spec 8);
 * everything else, including shared exercises in a gym workout, keeps the gym logger exactly as it was.
 */
export function LogRoute() {
  const { sessionId, entryId } = useParams();
  const { session, ready } = useSession(sessionId);
  const { entries, ready: entriesReady } = useSessionEntries(sessionId);
  const { byId, ready: exReady } = useExercises();
  // Decide only once everything has loaded, so a calisthenics exercise never flashes the gym logger.
  if (!ready || !entriesReady || !exReady) return null;
  const entry = entries.find((e) => e.id === entryId);
  const exercise = entry ? byId.get(entry.exerciseId) : undefined;
  if (session?.day === 'cali' && entry && exercise?.cali) {
    return <CaliLoggerScreen key={entry.id} session={session} entry={entry} entries={entries} exercise={exercise} />;
  }
  return <LoggerScreen />;
}

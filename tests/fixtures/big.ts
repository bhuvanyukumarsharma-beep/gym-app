import type { EntryStat, PainMark } from '@/types';
import type { FeedHistory } from '@/domain/feed';

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Five years of training: 750 workouts, 6 exercises each, progressive loads with noise. Deterministic. */
export function bigHistory(sessions = 750, exercisesPerSession = 6): { history: FeedHistory; exerciseIds: string[] } {
  const exerciseIds = Array.from({ length: 24 }, (_, i) => `ex${i}`);
  let seed = 12345;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const start = Date.UTC(2021, 10, 1);
  const stats: EntryStat[] = [];
  const hist: FeedHistory = { stats, sessions: [], pain: [] as PainMark[], weights: [] };
  for (let s = 0; s < sessions; s++) {
    const date = iso(start + Math.floor((s * 5 * 365) / sessions) * DAY);
    hist.sessions.push({ id: `s${s}`, date, isDeload: s % 40 === 39 });
    for (let k = 0; k < exercisesPerSession; k++) {
      const ex = exerciseIds[(s * 3 + k) % exerciseIds.length];
      const load = 40 + (s / sessions) * 40 + Math.round(rand() * 4) * 2.5;
      stats.push({
        entryId: `s${s}e${k}`, exerciseId: ex, date, workingSets: 3, topLoadKg: load, bestE1rm: load * 1.3, volumeKg: load * 24,
        bestReps: 8 + Math.floor(rand() * 3), repsBySet: [10, 9, 8], bestRepsByLoad: { [String(load)]: 10 },
        prFlags: rand() > 0.9 ? ['e1rm'] : [],
      });
    }
    if (s % 2 === 0) hist.weights.push({ date, weightKg: 72 + (s / sessions) * 4 + rand() });
  }
  return { history: hist, exerciseIds };
}

import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { syncWatchPayload, useExercises, useHistory, useRoutines } from '../lib/data';
import { computeRecords } from '../lib/stats';
import type { Exercise, Muscle, Routine, Workout } from '../lib/types';

export interface AppData {
  user: User;
  uid: string;
  name: string;
  history: Workout[] | null;
  exercises: Exercise[];
  routines: Routine[] | null;
  records: ReturnType<typeof computeRecords>;
  muscleOf: Map<string, Muscle>;
  exerciseById: Map<string, Exercise>;
}

const Ctx = createContext<AppData>(null as never);
export const useData = () => useContext(Ctx);

/** Loads everything once and shares it, so screens don't each open their own listeners. */
export function DataProvider({ user, children }: { user: User; children: ReactNode }) {
  const uid = user.uid;
  const history = useHistory(uid);
  const exercises = useExercises(uid);
  const routines = useRoutines(uid);
  const records = useMemo(() => computeRecords(history), [history]);
  const exKey = exercises.map((e) => e.id).join();
  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exKey]); // eslint-disable-line
  const muscleOf = useMemo(() => new Map(exercises.map((e) => [e.id, e.muscle])), [exKey]); // eslint-disable-line
  // Keep the watch's copy of the routines up to date.
  useEffect(() => {
    if (routines && history) syncWatchPayload(uid, routines, history, exercises);
  }, [uid, routines, history, exKey]); // eslint-disable-line
  const name = user.displayName || (user.email ?? 'me').split('@')[0];
  return (
    <Ctx.Provider value={{ user, uid, name, history, exercises, routines, records, muscleOf, exerciseById }}>{children}</Ctx.Provider>
  );
}

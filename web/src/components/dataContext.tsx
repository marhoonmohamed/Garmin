import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { clearUpdateRoutine, seedRoutines, syncWatchPayload, useExercises, useHistory, usePrefs, useRoutines } from '../lib/data';
import { perGym } from '../lib/gyms';
import { updateRoutineFrom } from './FinishFlow';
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
  /** Exercises done left and right separately. */
  sides: string[];
}

const Ctx = createContext<AppData>(null as never);
export const useData = () => useContext(Ctx);

/** Loads everything once and shares it, so screens don't each open their own listeners. */
export function DataProvider({ user, children }: { user: User; children: ReactNode }) {
  const uid = user.uid;
  const history = useHistory(uid);
  const exercises = useExercises(uid);
  const routines = useRoutines(uid);
  const prefs = usePrefs(uid);
  const sides = prefs.sides;
  const exKey = exercises.map((e) => e.id).join();
  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exKey]); // eslint-disable-line
  const records = useMemo(
    () =>
      computeRecords(
        history,
        new Set(exercises.filter((e) => e.equipment === 'Bodyweight').map((e) => e.id)),
        new Set(exercises.filter((e) => perGym(e.equipment)).map((e) => e.id)),
      ),
    [history, exKey], // eslint-disable-line
  );
  const muscleOf = useMemo(() => new Map(exercises.map((e) => [e.id, e.muscle])), [exKey]); // eslint-disable-line
  // Keep the watch's copy of the routines up to date.
  useEffect(() => {
    if (routines && history) syncWatchPayload(uid, routines, history, exercises, records.best, sides);
  }, [uid, routines, history, exKey, records, sides.join()]); // eslint-disable-line
  // Add Mohamed's routines once.
  const seeded = useRef(false);
  useEffect(() => {
    if (!routines || seeded.current) return;
    seeded.current = true;
    seedRoutines(uid, routines).catch(console.error);
  }, [uid, routines]);
  // A workout finished on the watch can ask to update its routine.
  useEffect(() => {
    if (!routines || !history) return;
    for (const w of history) {
      if (!w.updateRoutine || !w.id) continue;
      const r = routines.find((x) => x.id === w.routineId);
      if (r) updateRoutineFrom(uid, r, w);
      clearUpdateRoutine(uid, w.id).catch(console.error);
    }
  }, [uid, routines, history]);
  const name = user.displayName || (user.email ?? 'me').split('@')[0];
  return (
    <Ctx.Provider value={{ user, uid, name, history, exercises, routines, records, muscleOf, exerciseById, sides }}>{children}</Ctx.Provider>
  );
}

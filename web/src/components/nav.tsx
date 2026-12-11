import { createContext, useContext } from 'react';
import type { Exercise, Routine, Workout } from '../lib/types';

export type Tab = 'home' | 'workout' | 'profile';
export type Screen =
  | { kind: 'workout'; id: string }
  | { kind: 'routine'; id: string }
  | { kind: 'exercise'; exercise: Exercise }
  | { kind: 'exercises' }
  | { kind: 'calendar' }
  | { kind: 'measures' }
  | { kind: 'statistics' }
  | { kind: 'settings' };

export interface Nav {
  tab: Tab;
  setTab: (t: Tab) => void;
  push: (s: Screen) => void;
  pop: () => void;
  /** Opens a routine editor sheet (new routine when `routine` has no id). */
  editRoutine: (r: Routine) => void;
  editWorkout: (w: Workout) => void;
  /** Fill in a workout done earlier, starting from this routine. */
  logPast: (r: Routine) => void;
  /** Starts a workout, asking first if one is already running. */
  startWorkout: (w: import('../lib/types').Workout) => void;
}

export const NavContext = createContext<Nav>(null as never);
export const useNav = () => useContext(NavContext);

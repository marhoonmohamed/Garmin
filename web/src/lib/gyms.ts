// Two gyms, Sitra (main) and Salmaniya. Each has its own routines. An exercise is
// either shared between both gyms (one history, same weights) or kept per gym
// (different machines, so 60 kg at one can be 40 kg at the other).
import type { Equipment, Workout } from './types';

export type Gym = 'sitra' | 'salmaniya';
export const GYMS: [Gym, string][] = [
  ['sitra', 'Sitra'],
  ['salmaniya', 'Salmaniya'],
];
export const DEFAULT_GYM: Gym = 'sitra';
export const isGym = (g: unknown): g is Gym => g === 'sitra' || g === 'salmaniya';
export const gymName = (g: Gym) => GYMS.find(([id]) => id === g)?.[1] ?? 'Sitra';
export const otherGym = (g: Gym): Gym => (g === 'sitra' ? 'salmaniya' : 'sitra');

/** Routines and workouts with "Salmaniya" in the name belong to that gym. */
export const gymOfName = (name: string): Gym => (/salmaniya/i.test(name) ? 'salmaniya' : 'sitra');
export const gymOf = (w: { gym?: string; name: string }): Gym => (isGym(w.gym) ? w.gym : gymOfName(w.name));

/** A routine is in one gym's folder, or in both (gym: 'both'). */
type RoutineLike = { gym?: string; name: string };
export const routineGyms = (r: RoutineLike): Gym[] => (r.gym === 'both' ? ['sitra', 'salmaniya'] : [gymOf(r)]);
export const routineGymLabel = (r: RoutineLike) => (r.gym === 'both' ? 'Both gyms' : gymName(gymOf(r)));
/** Keeps 'both' as it is; otherwise the routine's one gym. */
export const routineGymValue = (r: RoutineLike): string => (r.gym === 'both' ? 'both' : gymOf(r));
/** Where a routine is done: its own gym, or the gym you picked if it's in both. */
export const startGym = (r: RoutineLike, picked: Gym): Gym => (r.gym === 'both' ? picked : gymOf(r));

/** Free weights weigh the same everywhere, so they start out shared; machines start per gym. */
const SHARED_BY_DEFAULT: Equipment[] = ['Barbell', 'Dumbbell', 'Kettlebell', 'Bodyweight', 'Band'];
export type IsShared = (exerciseId: string) => boolean;
/** `choices` holds the ticks you set; anything you haven't set follows the equipment. */
export const sharedFn =
  (choices: Record<string, boolean>, equipmentOf: (id: string) => Equipment | undefined): IsShared =>
  (id) =>
    choices[id] ?? SHARED_BY_DEFAULT.includes(equipmentOf(id) as Equipment);

/** Earlier workouts that count for this exercise at this gym. */
export const historyAt = (history: Workout[] | null, gym: Gym, shared: boolean) =>
  shared ? (history ?? []) : (history ?? []).filter((w) => gymOf(w) === gym);

/** Record key: exercises kept per gym have one set of records per gym. */
export const recKey = (exerciseId: string, gym: Gym, shared: boolean) => (shared ? exerciseId : `${exerciseId}@${gym}`);

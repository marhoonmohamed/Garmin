// Two gyms with different machines: the same exercise can need 60 kg at one and
// 40 kg at the other. Machine-type exercises keep separate numbers per gym;
// free weights (barbell, dumbbell, bodyweight...) are the same anywhere.
import type { Equipment, Workout } from './types';

export type Gym = 'main' | 'salmaniya';
export const GYMS: [Gym, string][] = [
  ['main', 'Main gym'],
  ['salmaniya', 'Salmaniya'],
];
export const gymName = (g: Gym) => GYMS.find(([id]) => id === g)?.[1] ?? 'Main gym';

/** Routines and workouts with "Salmaniya" in the name belong to that gym. */
export const gymOfName = (name: string): Gym => (/salmaniya/i.test(name) ? 'salmaniya' : 'main');
export const gymOf = (w: { gym?: string; name: string }): Gym =>
  w.gym === 'main' || w.gym === 'salmaniya' ? w.gym : gymOfName(w.name);

// On hold: how gyms should work is still being decided, so nothing is kept per gym yet.
const PER_GYM: Equipment[] = [];
export const perGym = (eq?: Equipment) => !!eq && PER_GYM.includes(eq);

/** Earlier workouts that count for this exercise at this gym. */
export const historyAt = (history: Workout[] | null, gym: Gym, eq?: Equipment) =>
  perGym(eq) ? (history ?? []).filter((w) => gymOf(w) === gym) : (history ?? []);

/** Record key: machine exercises have one per gym. */
export const recKey = (exerciseId: string, gym: Gym, separate: boolean) => (separate ? `${exerciseId}@${gym}` : exerciseId);

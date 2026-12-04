import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { BUILT_IN } from './exercises';
import type { Exercise, WSet, Workout } from './types';

export const uid4 = () => Math.random().toString(36).slice(2, 10);

const userCol = (uid: string, name: string) => collection(db, 'users', uid, name);
const activeDoc = (uid: string) => doc(db, 'users', uid, 'state', 'active');

// Firestore rejects `undefined`; strip it before writing.
const clean = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** Finished workouts, newest first. */
export function useHistory(uid: string) {
  const [items, setItems] = useState<Workout[] | null>(null);
  useEffect(
    () =>
      onSnapshot(query(userCol(uid, 'workouts'), orderBy('endedAt', 'desc'), limit(200)), (snap) =>
        setItems(snap.docs.map((d) => ({ ...(d.data() as Workout), id: d.id }))),
      ),
    [uid],
  );
  return items;
}

/** Built-in library plus your custom exercises, sorted by name. */
export function useExercises(uid: string) {
  const [custom, setCustom] = useState<Exercise[]>([]);
  useEffect(
    () =>
      onSnapshot(userCol(uid, 'exercises'), (snap) =>
        setCustom(snap.docs.map((d) => ({ ...(d.data() as Exercise), id: d.id, custom: true }))),
      ),
    [uid],
  );
  return [...BUILT_IN, ...custom].sort((a, b) => a.name.localeCompare(b.name));
}

export const addCustomExercise = (uid: string, e: Omit<Exercise, 'id'>) =>
  addDoc(userCol(uid, 'exercises'), clean({ ...e, custom: true }));

export const deleteWorkout = (uid: string, id: string) => deleteDoc(doc(db, 'users', uid, 'workouts', id));

export async function loadActive(uid: string): Promise<Workout | null> {
  const snap = await getDoc(activeDoc(uid));
  return snap.exists() ? (snap.data() as Workout) : null;
}

export const saveActive = (uid: string, w: Workout | null) =>
  w ? setDoc(activeDoc(uid), clean(w)) : deleteDoc(activeDoc(uid));

export async function finishWorkout(uid: string, w: Workout) {
  const done: Workout = {
    ...w,
    endedAt: Date.now(),
    exercises: w.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
      .filter((e) => e.sets.length > 0),
  };
  await addDoc(userCol(uid, 'workouts'), clean(done));
  await saveActive(uid, null);
}

/** Sets from the most recent finished workout that included this exercise. */
export function previousSets(history: Workout[] | null, exerciseId: string): WSet[] {
  for (const w of history ?? []) {
    const e = w.exercises.find((x) => x.exerciseId === exerciseId);
    if (e) return e.sets;
  }
  return [];
}

export const volume = (w: Workout) =>
  w.exercises.reduce(
    (sum, e) => sum + e.sets.filter((s) => s.done).reduce((a, s) => a + (s.kg ?? 0) * (s.reps ?? 0), 0),
    0,
  );

export const doneSets = (w: Workout) => w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}min` : `${m}min ${s % 60}s`;
}

export const fmtKg = (n: number) => `${Math.round(n * 10) / 10}`;

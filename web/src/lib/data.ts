import { useEffect, useRef, useState } from 'react';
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
  updateDoc,
  deleteField,
  writeBatch,
  arrayRemove,
  arrayUnion,
  runTransaction,
} from 'firebase/firestore';
import { db } from './firebase';
import { BUILT_IN } from './exercises';
import { alternativesFor } from './alternatives';
import drawings from './drawings.json';

const DRAWINGS = drawings as Record<string, string>;
import type { Exercise, Measurement, Routine, WSet, Workout } from './types';
import type { Best } from './stats';
import { applySides, pairCount, plain } from './sides';
import { DEFAULT_GYM, gymOf, historyAt, isGym, recKey, routineGyms, startGym, type Gym, type IsShared } from './gyms';
import { suggestNext } from './suggest';
import { liveChange, mergeActive, savedId, withRemoved } from './merge';

export const uid4 = () => Math.random().toString(36).slice(2, 10);

const userCol = (uid: string, name: string) => collection(db, 'users', uid, name);
const activeDoc = (uid: string) => doc(db, 'users', uid, 'state', 'active');
const prefsDoc = (uid: string) => doc(db, 'users', uid, 'state', 'prefs');

/**
 * Your settings that both devices use: exercises done left/right separately,
 * "shared between both gyms" ticks, and the gym you picked last (with when).
 */
export interface Prefs {
  sides: string[];
  share: Record<string, boolean>;
  gym?: Gym;
  gymAt?: number;
}
export function usePrefs(uid: string) {
  const [p, setP] = useState<Prefs>({ sides: [], share: {} });
  useEffect(
    () =>
      onSnapshot(prefsDoc(uid), (snap) => {
        const d = snap.data() ?? {};
        setP({
          sides: Array.isArray(d.sides) ? d.sides : [],
          share: d.share && typeof d.share === 'object' ? d.share : {},
          gym: isGym(d.gym) ? d.gym : undefined,
          gymAt: typeof d.gymAt === 'number' ? d.gymAt : undefined,
        });
      }),
    [uid],
  );
  return p;
}
export const setSidesFor = (uid: string, exerciseId: string, on: boolean) =>
  setDoc(prefsDoc(uid), { sides: on ? arrayUnion(exerciseId) : arrayRemove(exerciseId) }, { merge: true });
/** Ticked = one history for both gyms; unticked = numbers kept per gym. */
export const setSharedFor = (uid: string, exerciseId: string, on: boolean) =>
  setDoc(prefsDoc(uid), { share: { [exerciseId]: on } }, { merge: true });
/** Remembers the gym you picked, so both devices open on it next time. */
export const pickGym = (uid: string, gym: Gym) => setDoc(prefsDoc(uid), { gym, gymAt: Date.now() }, { merge: true });

// Firestore rejects `undefined`; strip it before writing.
const clean = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** Finished workouts, newest first. */
export function useHistory(uid: string) {
  const [items, setItems] = useState<Workout[] | null>(null);
  useEffect(
    () =>
      onSnapshot(query(userCol(uid, 'workouts'), orderBy('endedAt', 'desc'), limit(500)), (snap) =>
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

/**
 * Writes the live workout without losing what the watch changed meanwhile: reads
 * the stored copy and merges it in (same workout only). A workout that was ended
 * on the watch, or replaced by a newer one, is not brought back: then this returns
 * what is live now (null = nothing). Offline, it just writes.
 */
async function saveActiveMerged(uid: string, w: Workout, wasStored: boolean): Promise<Workout | null | undefined> {
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(activeDoc(uid));
      const cur = snap.exists() ? (snap.data() as Workout) : null;
      const what = liveChange(w, cur, wasStored);
      if (what === 'ended' || what === 'replaced') return cur;
      tx.set(activeDoc(uid), clean(what === 'merge' ? mergeActive(w, cur!) : w));
      return undefined;
    });
  } catch {
    await saveActive(uid, w);
    return undefined;
  }
}

/**
 * Saves a finished workout. Writes go to the local cache at once and sync later, so this never waits on the network.
 * `live` is the workout as it was running (its start gives the id). If the watch already saved it, the two copies are joined.
 */
export function finishWorkout(uid: string, w: Workout, live: Workout, history: Workout[] | null) {
  const id = savedId(live);
  const saved = history?.find((h) => h.id === id);
  if (saved) {
    const { id: _, ...both } = { ...saved, ...w, exercises: mergeActive(w, saved).exercises };
    w = both;
  }
  const done: Workout = {
    ...w,
    endedAt: w.endedAt ?? Date.now(),
    exercises: w.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
      .filter((e) => e.sets.length > 0),
  };
  setDoc(doc(db, 'users', uid, 'workouts', id), clean(done)).catch(console.error);
  saveActive(uid, null).catch(console.error);
  return done;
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

/** Sets done; a left + right pair counts as one set. */
export const doneSets = (w: Workout) => w.exercises.reduce((n, e) => n + pairCount(e.sets.filter((s) => s.done)), 0);

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}min` : `${m}min ${s % 60}s`;
}

export const fmtKg = (n: number) => `${Math.round(n * 10) / 10}`;

/** Live list of a user collection, ordered by one field. */
function useList<T>(uid: string, name: string, field: string, dir: 'asc' | 'desc') {
  const [items, setItems] = useState<T[] | null>(null);
  useEffect(
    () =>
      onSnapshot(query(userCol(uid, name), orderBy(field, dir)), (snap) =>
        setItems(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }))),
      ),
    [uid, name, field, dir],
  );
  return items;
}

export const useRoutines = (uid: string) => useList<Routine>(uid, 'routines', 'name', 'asc');

export function saveRoutine(uid: string, r: Routine) {
  const { id, ...data } = { ...r, updatedAt: Date.now() };
  return id ? setDoc(doc(db, 'users', uid, 'routines', id), clean(data)) : addDoc(userCol(uid, 'routines'), clean(data));
}

export const deleteRoutine = (uid: string, id: string) => deleteDoc(doc(db, 'users', uid, 'routines', id));

/** Turns a finished workout into a routine (same exercises and sets, no ticks). */
/** A finished workout in the routine editor's shape (every set kept, in order). */
export const editableWorkout = (w: Workout): Routine => ({
  id: w.id,
  name: w.name,
  gym: gymOf(w),
  notes: w.notes ?? '',
  updatedAt: Date.now(),
  exercises: w.exercises.map((e) => ({
    id: e.id,
    exerciseId: e.exerciseId,
    name: e.name,
    note: e.note,
    restSeconds: e.restSeconds,
    sets: e.sets.map((s) => ({ kind: s.kind, kg: s.kg, reps: s.reps })),
  })),
});

/** Saves edits to a finished workout (all sets count as done). Keeps set ids, sides and RPE where the set is still there. */
export function saveEditedWorkout(uid: string, w: Workout, r: Routine, startedAt = w.startedAt, endedAt = w.endedAt) {
  const exercises = r.exercises
    .map((e) => {
      const old = w.exercises.find((x) => x.id === e.id && x.exerciseId === e.exerciseId);
      return {
        ...(old ?? {}),
        id: e.id,
        exerciseId: e.exerciseId,
        name: e.name,
        note: e.note ?? '',
        restSeconds: e.restSeconds,
        sets: e.sets.map((s, i) => {
          const o = old?.sets[i];
          return { ...(o ?? {}), id: o?.id ?? uid4(), kind: s.kind, kg: s.kg, reps: s.reps, rpe: o?.rpe ?? null, done: true };
        }),
      };
    })
    .filter((e) => e.sets.length > 0);
  return setDoc(doc(db, 'users', uid, 'workouts', w.id!), clean({ ...w, name: r.name.trim() || w.name, startedAt, endedAt, exercises }));
}

/** Adds a workout done earlier (filled in by hand from a routine). Sets with no kg and no reps are left out. */
export function savePastWorkout(uid: string, r: Routine, when: number, gym: string, routineId?: string, ended = when + 60 * 60e3) {
  const exercises = r.exercises
    .map((e) => ({
      id: e.id,
      exerciseId: e.exerciseId,
      name: e.name,
      note: e.note ?? '',
      restSeconds: e.restSeconds,
      sets: e.sets
        .filter((s) => s.kg != null || s.reps != null)
        .map((s) => ({ id: uid4(), kind: s.kind, kg: s.kg, reps: s.reps, rpe: null, done: true })),
    }))
    .filter((e) => e.sets.length > 0);
  const w: Workout = { name: r.name.trim() || 'Workout', startedAt: when, endedAt: ended, notes: '', source: 'web', gym, routineId, exercises };
  return addDoc(userCol(uid, 'workouts'), clean(w));
}

export const routineFromWorkout = (w: Workout): Routine => ({
  name: w.name,
  gym: gymOf(w),
  notes: '',
  updatedAt: Date.now(),
  exercises: w.exercises.map((e) => ({
    id: uid4(),
    exerciseId: e.exerciseId,
    name: e.name,
    restSeconds: e.restSeconds,
    sets: plain(e.sets).map((s) => ({ kind: s.kind, kg: s.kg, reps: s.reps })),
  })),
});

/**
 * Starts a workout from a routine, at the routine's gym. Each set starts with last
 * time's numbers (from that gym only, unless the exercise is shared between both
 * gyms); sets with no last time keep the routine's numbers. Left/right exercises
 * get both sides.
 */
export function workoutFromRoutine(
  r: Routine,
  history: Workout[] | null,
  sides: string[] = [],
  isShared: IsShared = () => true,
  picked: Gym = DEFAULT_GYM,
): Workout {
  const gym = startGym(r, picked);
  const w: Workout = {
    name: r.name,
    startedAt: Date.now(),
    notes: '',
    source: 'web',
    routineId: r.id,
    gym,
    exercises: r.exercises.map((e) => {
      const prev = plain(previousSets(historyAt(history, gym, isShared(e.exerciseId)), e.exerciseId));
      return {
        id: uid4(),
        exerciseId: e.exerciseId,
        name: e.name,
        note: '',
        restSeconds: e.restSeconds,
        sets: e.sets.map((s, i) => ({
          id: uid4(),
          kind: s.kind,
          kg: prev[i]?.kg ?? s.kg ?? null,
          reps: prev[i]?.reps ?? s.reps ?? null,
          rpe: null,
          done: false,
        })),
      };
    }),
  };
  return applySides(w, new Set(sides));
}

export const useMeasurements = (uid: string) => useList<Measurement>(uid, 'measurements', 'date', 'desc');

export const addMeasurement = (uid: string, m: Measurement) => addDoc(userCol(uid, 'measurements'), clean(m));

export const deleteMeasurement = (uid: string, id: string) => deleteDoc(doc(db, 'users', uid, 'measurements', id));

/** Estimated one-rep max (Epley). */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

/** Start of the week (Monday 00:00 local) for a time. */
export function weekStart(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * The workout in progress, kept live in users/{uid}/state/active so the phone and
 * the watch see the same one. Local edits are saved after a short pause; while one
 * is waiting, incoming copies are ignored so typing isn't overwritten.
 */
export function useActive(uid: string) {
  const [w, setW] = useState<Workout | null | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef(false);
  const stored = useRef<number | null>(null); // start of the workout last seen on the server
  useEffect(
    () =>
      onSnapshot(activeDoc(uid), (snap) => {
        if (snap.exists() && !snap.metadata.hasPendingWrites) stored.current = (snap.data() as Workout).startedAt;
        if (pending.current || snap.metadata.hasPendingWrites) return;
        setW(snap.exists() ? (snap.data() as Workout) : null);
      }),
    [uid],
  );
  const update = (next: Workout | null) => {
    if (next) next = withRemoved(w, { ...next, updatedAt: Date.now() });
    setW(next);
    pending.current = true;
    clearTimeout(timer.current);
    const mine = window.setTimeout(async () => {
      try {
        if (next) {
          const live = await saveActiveMerged(uid, next, stored.current === next.startedAt);
          // Ended or replaced from the watch meanwhile: show what's live now.
          if (live !== undefined && timer.current === mine) setW(live);
        } else await saveActive(uid, null);
      } catch (e) {
        console.error(e);
      } finally {
        if (timer.current === mine) pending.current = false;
      }
    }, 400);
    timer.current = mine;
  };
  return { w, update };
}

/**
 * A compact copy of the routines for the watch (users/{uid}/state/watch): each set's
 * planned kg/reps (routine target, else last time) and the exercise's records, all
 * from the routine's gym (or both gyms for shared exercises). Written only when it changes.
 */
export function syncWatchPayload(
  uid: string,
  routines: Routine[],
  history: Workout[],
  exercises: Exercise[],
  bests: Map<string, Best>,
  sides: string[] = [],
  isShared: IsShared = () => true,
  last: { gym: Gym; at: number } = { gym: DEFAULT_GYM, at: 0 },
) {
  const bw = new Set(exercises.filter((e) => e.equipment === 'Bodyweight').map((e) => e.id));
  const eqOf = new Map(exercises.map((x) => [x.id, x.equipment]));
  // [heaviest kg, best 1RM, best set volume, best session volume, most reps, most session reps, bodyweight 1/0]
  const best = (id: string, gym: Gym) => {
    const b = bests.get(recKey(id, gym, isShared(id)));
    const flag = bw.has(id) ? 1 : 0;
    if (!b && !flag) return null;
    const r = (n: number) => Math.round(n * 10) / 10;
    return b ? [b.kg, r(b.orm), r(b.vol), r(b.sess), b.reps, b.sreps, flag] : [0, 0, 0, 0, 0, 0, flag];
  };
  const histAt = (id: string, gym: Gym) => historyAt(history, gym, isShared(id));
  const prevAt = (id: string, gym: Gym) => plain(previousSets(histAt(id, gym), id));
  // Last time's sets as "80x6,80x6,75x8" (empty kg or reps as ""), one per set (left side for left/right).
  const prevText = (id: string, gym: Gym) =>
    prevAt(id, gym)
      .map((s) => `${s.kg ?? ''}x${s.reps ?? ''}`)
      .join(',');
  // Next-weight hint shown on the watch before each exercise.
  const tipText = (id: string, gym: Gym) => {
    const t = suggestNext(histAt(id, gym), id, eqOf.get(id));
    return t ? `${t.up ? 'Go up: ' : 'Try '}${Math.round(t.kg * 10) / 10} kg x ${t.reps}` : '';
  };
  const ids = new Set<string>();
  // A routine in both gyms goes once per gym, each with that gym's numbers.
  const list = routines.flatMap((r) => routineGyms(r).map((gym) => {
      return {
        id: r.id,
        name: r.name,
        g: gym,
        ex: r.exercises.map((e) => {
          const prev = prevAt(e.exerciseId, gym);
          ids.add(e.exerciseId);
          return {
            e: e.exerciseId,
            n: e.name,
            r: e.restSeconds,
            s: e.sets.map((s, i) => ({ k: s.kind, w: s.kg ?? prev[i]?.kg ?? null, r: s.reps ?? prev[i]?.reps ?? null })),
            b: best(e.exerciseId, gym),
            p: prevText(e.exerciseId, gym),
            a: alternativesFor(e.exerciseId, exercises, 6).map((x) => x.id).join(','),
            t: tipText(e.exerciseId, gym),
          };
        }),
      };
  }));
  const payload = {
    // Exercises done left and right separately.
    sides: sides.join(','),
    // Routine exercises shared between both gyms: their numbers count at either gym.
    shared: [...ids].filter((id) => isShared(id)).join(','),
    // The gym picked last (and when), so the watch opens on it.
    gym: last.gym,
    gymAt: last.at,
    routines: list,
  };
  // Library for "replace" and "add exercise": one string per muscle group, entries
  // "id|Name|drawing|previous|best" separated by ";". Exercises kept per gym add
  // "|previous|best" at Salmaniya (the first pair is Sitra).
  const groups: Record<string, string> = {};
  for (const x of exercises) {
    const fields = [x.id, x.name.replace(/[|;]/g, ' '), DRAWINGS[x.id] ?? ''];
    const add = (gym: Gym) => {
      const b = best(x.id, gym);
      fields.push(prevText(x.id, gym), b ? b.join('/') : '');
    };
    add('sitra');
    if (!isShared(x.id)) add('salmaniya');
    const entry = fields.join('|');
    groups[x.muscle] = groups[x.muscle] ? `${groups[x.muscle]};${entry}` : entry;
  }
  const lib = { groups };
  const put = (name: string, data: object) => {
    const json = JSON.stringify(data);
    const key = `liftlog.${name}.${uid}`;
    if (localStorage.getItem(key) === json) return;
    localStorage.setItem(key, json);
    setDoc(doc(db, 'users', uid, 'state', name), { ...data, updatedAt: Date.now() }).catch(() => localStorage.removeItem(key));
  };
  put('watch', payload);
  put('watchlib', lib);
}

/** Clears the watch's "update routine" request once the phone has applied it. */
export const clearUpdateRoutine = (uid: string, id: string) =>
  updateDoc(doc(db, 'users', uid, 'workouts', id), { updateRoutine: deleteField() });

/** Adds the starter routines once per account (skips names that already exist). */
export async function seedRoutines(uid: string, existing: Routine[]) {
  const flag = doc(db, 'users', uid, 'state', 'seed');
  const snap = await getDoc(flag);
  const done = snap.exists() ? snap.data() : {};
  if (!done.routines1) {
    const { seedRoutineList } = await import('./seed');
    const have = new Set(existing.map((r) => r.name.trim().toLowerCase()));
    for (const r of seedRoutineList()) if (!have.has(r.name.toLowerCase())) await saveRoutine(uid, r);
    await setDoc(flag, { routines1: true }, { merge: true });
  }
  // His main routines were in Sitra only; he asked for them in both gyms
  // (even ones already saved as Sitra; anything named Salmaniya stays there).
  if (!done.gyms2) {
    for (const r of existing) if (r.id && r.gym !== 'both' && r.gym !== 'salmaniya' && gymOf({ name: r.name }) === 'sitra') await saveRoutine(uid, { ...r, gym: 'both' });
    await setDoc(flag, { gyms1: true, gyms2: true }, { merge: true });
  }
  // Exercises Mohamed does one side at a time (set once; he can switch them off later).
  if (!done.sides1) {
    const ids = ['lateral-raise-cable', 'triceps-kickback-cable', 'seated-row-machine', 'hammer-curl-dumbbell'];
    await setDoc(prefsDoc(uid), { sides: arrayUnion(...ids) }, { merge: true });
    await setDoc(flag, { sides1: true }, { merge: true });
  }
}

/**
 * Saves a Hevy import: adds missing exercises as your own, then writes each
 * workout as workouts/hevy-<start time>, so importing twice doesn't duplicate.
 */
export async function importHevy(uid: string, plan: import('./hevyImport').HevyPlan, onProgress: (done: number) => void, history: Workout[] = []) {
  const ids = new Map<string, string>();
  for (const m of plan.missing) {
    const ref = await addCustomExercise(uid, { name: m.name, muscle: 'Full body', equipment: m.equipment });
    ids.set(`custom:${m.name.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()}`, ref.id);
  }
  let done = 0;
  for (let i = 0; i < plan.workouts.length; i += 400) {
    const batch = writeBatch(db);
    for (const w of plan.workouts.slice(i, i + 400)) {
      const fixed = { ...w, exercises: w.exercises.map((e) => ({ ...e, exerciseId: ids.get(e.exerciseId) ?? e.exerciseId })) };
      // The same session already logged in Lift (started within 30 min): fill in its
      // sets from Hevy and keep its heart rate, calories, gym and times. No duplicate.
      const same = history.find((h) => h.id && !h.id.startsWith('hevy-') && Math.abs(h.startedAt - w.startedAt) < 30 * 60e3);
      if (same) batch.set(doc(db, 'users', uid, 'workouts', same.id!), clean({ ...same, exercises: fixed.exercises }));
      else batch.set(doc(db, 'users', uid, 'workouts', `hevy-${w.startedAt}`), clean(fixed));
    }
    await batch.commit();
    done = Math.min(plan.workouts.length, i + 400);
    onProgress(done);
  }
  return done;
}

import { e1rm, weekStart } from './data';
import type { Muscle, WSet, Workout } from './types';
import { gymOf, recKey, type IsShared } from './gyms';
import { pairCount } from './sides';

/** Record names exactly as Hevy shows them. */
export type PR =
  | 'Heaviest Weight'
  | 'Best 1RM'
  | 'Best Set Volume'
  | 'Best Session Volume'
  | 'Most Reps'
  | 'Most Session Reps';

/** Older live badges used short names. */
const LEGACY: Record<string, PR> = { Weight: 'Heaviest Weight', '1RM': 'Best 1RM', Volume: 'Best Set Volume' };
export const prLabel = (p: string) => LEGACY[p] ?? p;

/** Whole-session records: listed on the finished workout, never as a live trophy on a set (same as Hevy). */
const isSession = (p: string) => p === 'Best Session Volume' || p === 'Most Session Reps';
/** The records a set beat on its own. */
export const setOnly = <T extends string>(prs: T[] | undefined): T[] => (prs ?? []).filter((p) => !isSession(p));

/** Best values for one exercise (0 = nothing logged yet for that record). */
export interface Best {
  kg: number;
  orm: number;
  vol: number;
  sess: number;
  reps: number;
  sreps: number;
}
const zero = (): Best => ({ kg: 0, orm: 0, vol: 0, sess: 0, reps: 0, sreps: 0 });

/** A set that can count: done-or-logged, not a warm-up, with reps. */
const counts = (s: WSet) => s.kind !== 'warmup' && !!s.reps;

/** Folds one set into the per-set bests (weighted sets vs. bodyweight sets). */
function addSet(b: Best, s: WSet) {
  const kg = s.kg ?? 0;
  const reps = s.reps ?? 0;
  if (kg > 0) {
    b.kg = Math.max(b.kg, kg);
    b.orm = Math.max(b.orm, e1rm(kg, reps));
    b.vol = Math.max(b.vol, kg * reps);
  } else b.reps = Math.max(b.reps, reps);
}

/**
 * Which records a set beats, using Hevy's rules:
 * - weight & reps exercises: Heaviest Weight, Best 1RM, Best Set Volume, Best Session Volume
 * - bodyweight exercises: Most Reps and Most Session Reps (unweighted sets),
 *   Heaviest Weight and Best Set Volume (sets with added weight)
 * A record needs something earlier to beat, so the first time never counts.
 * `today` is this exercise's volume / reps from the other sets already done this session;
 * the session record goes to the set that pushes the total past the old best.
 */
export function setRecords(b: Best, s: WSet, today: { vol: number; reps: number }, bodyweight: boolean): PR[] {
  if (!counts(s)) return [];
  const kg = s.kg ?? 0;
  const reps = s.reps!;
  const out: PR[] = [];
  if (kg > 0) {
    if (b.kg > 0 && kg > b.kg) out.push('Heaviest Weight');
    if (!bodyweight && b.orm > 0 && e1rm(kg, reps) > b.orm + 1e-9) out.push('Best 1RM');
    if (b.vol > 0 && kg * reps > b.vol) out.push('Best Set Volume');
    if (!bodyweight && b.sess > 0 && today.vol <= b.sess && today.vol + kg * reps > b.sess) out.push('Best Session Volume');
  } else if (bodyweight) {
    if (b.reps > 0 && reps > b.reps) out.push('Most Reps');
    if (b.sreps > 0 && today.reps <= b.sreps && today.reps + reps > b.sreps) out.push('Most Session Reps');
  }
  return out;
}

const tally = (t: { vol: number; reps: number }, s: WSet) => {
  if ((s.kg ?? 0) > 0) t.vol += (s.kg ?? 0) * s.reps!;
  else t.reps += s.reps!;
};

/**
 * Personal records, replayed oldest to newest, plus each exercise's all-time bests.
 * `bodyweight` holds the ids of bodyweight exercises. Exercises that aren't shared
 * between both gyms get their records per gym.
 */
export function computeRecords(history: Workout[] | null, bodyweight: Set<string> = new Set(), isShared: IsShared = () => true) {
  const bySet = new Map<string, PR[]>();
  const byWorkout = new Map<string, number>();
  const best = new Map<string, Best>();
  for (const w of [...(history ?? [])].sort((a, b) => a.startedAt - b.startedAt)) {
    let count = 0;
    const today = new Map<string, { vol: number; reps: number }>();
    const gym = gymOf(w);
    const key = (id: string) => recKey(id, gym, isShared(id));
    for (const e of w.exercises) {
      const b = best.get(key(e.exerciseId)) ?? zero();
      best.set(key(e.exerciseId), b);
      const t = today.get(e.exerciseId) ?? { vol: 0, reps: 0 };
      today.set(e.exerciseId, t);
      for (const s of e.sets) {
        if (!counts(s)) continue;
        const prs = setRecords(b, s, t, bodyweight.has(e.exerciseId));
        addSet(b, s);
        tally(t, s);
        if (prs.length) {
          bySet.set(s.id, prs);
          count += prs.length;
        }
      }
    }
    for (const [id, t] of today) {
      const b = best.get(key(id))!;
      b.sess = Math.max(b.sess, t.vol);
      b.sreps = Math.max(b.sreps, t.reps);
    }
    if (w.id) byWorkout.set(w.id, count);
  }
  return { bySet, byWorkout, best };
}

/**
 * Live check while ticking a set: records against all earlier workouts and the
 * sets already done today (the set itself left out). Like Hevy, only what the set
 * beats on its own counts; session totals show on the finished workout.
 */
export function liveRecords(history: Workout[], w: Workout, exerciseId: string, set: WSet, bodyweight: boolean) {
  const b = { ...(computeRecords(history.filter((h) => h.id !== w.id), new Set()).best.get(exerciseId) ?? zero()) };
  const t = { vol: 0, reps: 0 };
  for (const e of w.exercises)
    if (e.exerciseId === exerciseId)
      for (const s of e.sets)
        if (s.id !== set.id && s.done && counts(s)) {
          addSet(b, s);
          tally(t, s);
        }
  const prs = setOnly(setRecords(b, set, t, bodyweight));
  return { prs, text: prs.length ? prText(prs[0], set) : '' };
}

/** Toast text for the most important record a set beat. */
function prText(p: PR, s: WSet) {
  const kg = Math.round((s.kg ?? 0) * 10) / 10;
  if (p === 'Heaviest Weight') return `${p} · ${kg} kg`;
  if (p === 'Best 1RM') return `${p} · ${Math.round(e1rm(s.kg ?? 0, s.reps ?? 0) * 10) / 10} kg`;
  if (p === 'Best Set Volume') return `${p} · ${kg} kg x ${s.reps}`;
  return `${p} · ${s.reps} reps`;
}

export type Group = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Legs' | 'Core' | 'Other';
export const GROUPS: Group[] = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Other'];

export function muscleGroup(m: Muscle | undefined): Group {
  switch (m) {
    case 'Chest':
    case 'Back':
    case 'Shoulders':
      return m;
    case 'Biceps':
    case 'Triceps':
    case 'Forearms':
      return 'Arms';
    case 'Quadriceps':
    case 'Hamstrings':
    case 'Glutes':
    case 'Calves':
      return 'Legs';
    case 'Abs':
      return 'Core';
    default:
      return 'Other';
  }
}

/** Share of working sets per muscle group, biggest first. */
export function muscleSplit(workouts: Workout[], muscleOf: Map<string, Muscle>) {
  const n = new Map<Group, number>();
  let total = 0;
  for (const w of workouts)
    for (const e of w.exercises) {
      const k = pairCount(e.sets.filter((s) => s.kind !== 'warmup'));
      const g = muscleGroup(muscleOf.get(e.exerciseId));
      n.set(g, (n.get(g) ?? 0) + k);
      total += k;
    }
  return [...n]
    .filter(([, k]) => k > 0)
    .map(([g, k]) => ({ group: g, sets: k, pct: total ? Math.round((k / total) * 100) : 0 }))
    .sort((a, b) => b.sets - a.sets);
}

const DAY = 864e5;
export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Consecutive weeks (ending this week or last) with at least one workout. */
export function weekStreak(history: Workout[]) {
  const weeks = new Set(history.map((w) => weekStart(w.startedAt)));
  let wk = weekStart(Date.now());
  if (!weeks.has(wk)) wk = weekStart(wk - DAY);
  let n = 0;
  while (weeks.has(wk)) {
    n += 1;
    wk = weekStart(wk - DAY);
  }
  return n;
}

/** Whole days since the last workout (0 = trained today). */
export function restDays(history: Workout[]) {
  if (!history.length) return 0;
  const last = Math.max(...history.map((w) => w.startedAt));
  const a = new Date(last).setHours(0, 0, 0, 0);
  const b = new Date().setHours(0, 0, 0, 0);
  return Math.round((b - a) / DAY);
}

/** "Today", "Yesterday", or "Friday, Dec 4, 2026". */
export function relativeDay(t: number) {
  const d0 = new Date().setHours(0, 0, 0, 0);
  const d = new Date(t).setHours(0, 0, 0, 0);
  if (d === d0) return 'Today';
  if (d0 - d === DAY) return 'Yesterday';
  return new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
}

export const fullDate = (t: number) =>
  `${new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;

/** "6,143.5" */
export const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US');

/** "1h 1min" / "41min" */
export function shortDuration(ms: number) {
  const m = Math.round(ms / 6e4);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m}min`;
}

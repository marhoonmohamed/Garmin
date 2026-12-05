// Exercises done one side at a time (e.g. single-arm rows). The sets alternate:
// 1st set left, 2nd right, 3rd left... (warm-ups have no side). A Left + Right
// pair counts as one set.
import type { WExercise, WSet, Workout } from './types';

const rid = () => Math.random().toString(36).slice(2, 10);

/** Pair number of each set: a Right joins the Left just before it. */
export function pairIndex(sets: WSet[]) {
  const out: number[] = [];
  let k = -1;
  let open = false;
  for (const s of sets) {
    if (s.side === 'R' && open) {
      out.push(k);
      open = false;
    } else {
      k += 1;
      out.push(k);
      open = s.side === 'L';
    }
  }
  return out;
}

export interface Pair {
  L?: WSet;
  R?: WSet;
}
export function pairsOf(sets: WSet[]): Pair[] {
  const ix = pairIndex(sets);
  const out: Pair[] = [];
  sets.forEach((s, j) => {
    const p = (out[ix[j]] ??= {});
    if (s.side === 'R') p.R = s;
    else p.L = s;
  });
  return out;
}

/** Number of sets, counting a Left + Right pair once. */
export const pairCount = (sets: WSet[]) => pairsOf(sets).length;

/** Sets without their side labels (routines don't store sides). */
export const plain = <T extends { side?: 'L' | 'R' }>(sets: T[]): T[] =>
  sets.map((x) => {
    const { side: _side, ...rest } = x;
    return rest as T;
  });

/** Side of each set by position: L, R, L, R… (warm-ups have none). */
export function sidesByPosition(sets: { kind: string }[]): ('L' | 'R' | undefined)[] {
  let k = 0;
  return sets.map((x) => (x.kind === 'warmup' ? undefined : k++ % 2 === 0 ? 'L' : 'R'));
}

/** Labels the sets L, R, L, R… in order; a last Left without its Right gets one. */
export function labelSides(sets: WSet[]): WSet[] {
  const by = sidesByPosition(sets);
  const out: WSet[] = sets.map((x, j) => {
    const { side: _side, ...rest } = x;
    return by[j] ? { ...rest, side: by[j] } : rest;
  });
  if (by.filter(Boolean).length % 2 === 1) {
    const last = out.filter((x) => x.side).at(-1)!;
    out.push({ ...last, id: rid(), side: 'R', done: false, prs: undefined });
  }
  return out;
}

/** For each set, last time's set in the same position. */
export const prevMatches = (sets: WSet[], prev: WSet[]) => sets.map((_, j) => prev[j]);

/** Marks an exercise's sets left/right (in order), or back to plain sets. */
export const withSides = (e: WExercise, on: boolean): WExercise =>
  on ? { ...e, sides: true, sets: labelSides(e.sets) } : { ...e, sides: undefined, sets: plain(e.sets) };

/** Applies your left/right choices to a workout that's about to start. */
export const applySides = (w: Workout, sides: Set<string>): Workout => ({
  ...w,
  exercises: w.exercises.map((e) => (sides.has(e.exerciseId) && !e.sides ? withSides(e, true) : e)),
});

/** "1 L" / "1 R" style label part for a set. */
export const sideLabel = (s: WSet) => (s.side === 'L' ? 'L' : s.side === 'R' ? 'R' : '');

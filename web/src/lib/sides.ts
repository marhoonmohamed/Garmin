// Exercises done one side at a time (e.g. single-arm rows): each set is logged as a
// Left then a Right. "Sets" always means pairs, so 2 sets = 2 left + 2 right.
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

/** One set per pair (the left one), without sides: for routines. */
export const collapse = (sets: WSet[]): WSet[] =>
  pairsOf(sets).map((p) => {
    const { side: _side, ...rest } = (p.L ?? p.R)!;
    return rest;
  });

/** Every set without a side becomes a Left and a Right with the same numbers. */
export const expand = (sets: WSet[]): WSet[] =>
  sets.flatMap((s) => (s.side ? [s] : [{ ...s, side: 'L' as const }, { ...s, id: rid(), side: 'R' as const, prs: undefined, done: false }]));

/** For each set, last time's matching set: same pair number, same side when there is one. */
export function prevMatches(sets: WSet[], prev: WSet[]) {
  const pp = pairsOf(prev);
  const ix = pairIndex(sets);
  return sets.map((s, j) => {
    const p = pp[ix[j]];
    if (!p) return undefined;
    return s.side === 'R' ? (p.R ?? p.L) : (p.L ?? p.R);
  });
}

/** Turns an exercise into left/right sets, or back into plain sets. */
export const withSides = (e: WExercise, on: boolean): WExercise =>
  on ? { ...e, sides: true, sets: expand(e.sets) } : { ...e, sides: undefined, sets: collapse(e.sets) };

/** Applies your left/right choices to a workout that's about to start. */
export const applySides = (w: Workout, sides: Set<string>): Workout => ({
  ...w,
  exercises: w.exercises.map((e) => (sides.has(e.exerciseId) && !e.sides ? withSides(e, true) : e)),
});

/** "1 L" / "1 R" style label part for a set. */
export const sideLabel = (s: WSet) => (s.side === 'L' ? 'L' : s.side === 'R' ? 'R' : '');

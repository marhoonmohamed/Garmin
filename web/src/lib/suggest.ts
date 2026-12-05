import type { Equipment, Workout } from './types';

/**
 * "Next weight" hint (double progression): keep the weight and add a rep until every
 * top set reaches the top of your rep range, then go up one step and drop back to the
 * bottom of the range. The step is the next weight you've used before on this exercise
 * (machine stacks differ), else 2.5 kg.
 */
export function suggestNext(history: Workout[] | null, exerciseId: string, equipment?: Equipment) {
  const sessions: { kg: number; reps: number }[][] = [];
  for (const w of history ?? []) {
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue;
      const sets = e.sets
        .filter((s) => s.kind !== 'warmup' && (s.kg ?? 0) > 0 && (s.reps ?? 0) > 0 && s.done !== false)
        .map((s) => ({ kg: s.kg!, reps: s.reps! }));
      if (sets.length) sessions.push(sets);
    }
    if (sessions.length >= 6) break;
  }
  if (!sessions.length || equipment === 'Bodyweight') return null;

  // Rep range from your usual reps on this exercise.
  const all = sessions.flat().map((s) => s.reps).sort((a, b) => a - b);
  const usual = all[Math.floor(all.length / 2)];
  const high = usual <= 12 ? 12 : usual <= 15 ? 15 : 20;
  const low = high - 4;

  const last = sessions[0];
  const top = Math.max(...last.map((s) => s.kg));
  const tops = last.filter((s) => s.kg === top);
  if (tops.every((s) => s.reps >= high)) return { from: top, kg: nextWeight(history, exerciseId, top), reps: low, up: true };
  return { from: top, kg: top, reps: Math.min(tops[0].reps + 1, high), up: false };
}

function nextWeight(history: Workout[] | null, exerciseId: string, kg: number) {
  const used = new Set<number>();
  for (const w of history ?? [])
    for (const e of w.exercises)
      if (e.exerciseId === exerciseId) for (const s of e.sets) if ((s.kg ?? 0) > 0) used.add(s.kg!);
  const above = [...used].filter((x) => x > kg + 0.01).sort((a, b) => a - b);
  // A weight you've used before that is a small jump (at most ~10%) is a real step on that machine.
  if (above.length && above[0] <= kg * 1.1 + 2.5) return above[0];
  return Math.round((kg + 2.5) * 10) / 10;
}

export const suggestText = (s: { kg: number; reps: number }) => `${Math.round(s.kg * 10) / 10} kg × ${s.reps}`;

import { howTo } from './howto';
import type { Exercise } from './types';

// Exercises that train the same muscles, best match first: same main muscle
// group, same detailed primary muscles, most shared secondary muscles, then a
// similar movement name (press, row, curl...).
const MOVES = ['press', 'fly', 'row', 'pulldown', 'pull', 'curl', 'extension', 'raise', 'squat', 'lunge', 'deadlift', 'dip', 'crossover', 'pushdown', 'shrug', 'thrust', 'bridge', 'crunch', 'calf'];

export function alternativesFor(id: string, all: Exercise[], limit = 8): Exercise[] {
  const me = all.find((e) => e.id === id);
  if (!me) return [];
  const h = howTo(id);
  const move = MOVES.find((m) => me.name.toLowerCase().includes(m));
  const score = (e: Exercise) => {
    let s = 0;
    const o = howTo(e.id);
    if (h && o) {
      if (o.primary.join() === h.primary.join()) s += 10;
      else if (o.primary.some((p) => h.primary.includes(p))) s += 5;
      s += o.secondary.filter((x) => h.secondary.includes(x)).length * 2;
    }
    if (move && e.name.toLowerCase().includes(move)) s += 4;
    if (e.equipment === me.equipment) s += 1;
    return s;
  };
  return all
    .filter((e) => e.id !== id && e.muscle === me.muscle)
    .map((e) => [e, score(e)] as const)
    .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
    .slice(0, limit)
    .map(([e]) => e);
}

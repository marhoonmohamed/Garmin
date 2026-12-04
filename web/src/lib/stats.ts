import { e1rm, weekStart } from './data';
import type { Muscle, Workout } from './types';

export type PR = 'Weight' | '1RM' | 'Volume';

/**
 * Personal records, replayed oldest to newest. A set earns a badge when it beats
 * everything logged before it for that exercise (the very first set ever earns none).
 */
export function computeRecords(history: Workout[] | null) {
  const bySet = new Map<string, PR[]>();
  const byWorkout = new Map<string, number>();
  const best = new Map<string, { kg: number; orm: number; vol: number }>();
  for (const w of [...(history ?? [])].sort((a, b) => a.startedAt - b.startedAt)) {
    let count = 0;
    for (const e of w.exercises)
      for (const s of e.sets) {
        if (s.kind === 'warmup' || !s.reps || s.kg == null) continue;
        const cur = { kg: s.kg, orm: e1rm(s.kg, s.reps), vol: s.kg * s.reps };
        const b = best.get(e.exerciseId);
        if (!b) {
          best.set(e.exerciseId, cur);
          continue;
        }
        const prs: PR[] = [];
        if (cur.kg > b.kg) prs.push('Weight');
        if (cur.orm > b.orm + 1e-9) prs.push('1RM');
        if (cur.vol > b.vol) prs.push('Volume');
        best.set(e.exerciseId, { kg: Math.max(b.kg, cur.kg), orm: Math.max(b.orm, cur.orm), vol: Math.max(b.vol, cur.vol) });
        if (prs.length) {
          bySet.set(s.id, prs);
          count += prs.length;
        }
      }
    if (w.id) byWorkout.set(w.id, count);
  }
  return { bySet, byWorkout };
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
      const k = e.sets.filter((s) => s.kind !== 'warmup').length;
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

/** Best weight, est. 1RM and set volume for an exercise across the given workouts. */
export function bestFor(workouts: Workout[], exerciseId: string, skipSetId?: string) {
  let b: { kg: number; orm: number; vol: number } | null = null;
  for (const w of workouts)
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue;
      for (const s of e.sets) {
        if (s.id === skipSetId || s.kind === 'warmup' || !s.reps || s.kg == null || !s.done) continue;
        const c = { kg: s.kg, orm: e1rm(s.kg, s.reps), vol: s.kg * s.reps };
        b = b ? { kg: Math.max(b.kg, c.kg), orm: Math.max(b.orm, c.orm), vol: Math.max(b.vol, c.vol) } : c;
      }
    }
  return b;
}

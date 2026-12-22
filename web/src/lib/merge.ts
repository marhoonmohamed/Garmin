import type { Workout } from './types';

/** One id per workout, used by both devices, so finishing it on both never saves it twice. */
export const savedId = (w: Workout) => `auto-${w.startedAt}`;

/** What to do with a change to the live workout, given what's stored now. */
export function liveChange(w: Workout, stored: Workout | null, wasStored: boolean): 'write' | 'merge' | 'ended' | 'replaced' {
  if (!stored) return wasStored ? 'ended' : 'write';
  if (stored.startedAt === w.startedAt) return 'merge';
  return stored.startedAt > w.startedAt ? 'replaced' : 'write';
}

/**
 * Joins two copies of the same live workout (phone and watch) instead of letting
 * one replace the other: exercises and sets are matched by id, anything added on
 * either side is kept, a ticked set beats an unticked one, ids in `removed` stay
 * removed, and for everything else the copy changed last wins. Same rules as the
 * watch's Session.merge.
 */
export function mergeActive(local: Workout, remote: Workout): Workout {
  const remoteNewer = (remote.updatedAt ?? 0) > (local.updatedAt ?? 0);
  const removed = [...new Set([...(local.removed ?? []), ...(remote.removed ?? [])])];
  const gone = new Set(removed);
  function join<T extends { id: string }>(ls: T[], rs: T[], pick: (l: T, r: T) => T): T[] {
    const out: T[] = [];
    for (const l of ls) {
      if (gone.has(l.id)) continue;
      const r = rs.find((x) => x.id === l.id);
      out.push(r ? pick(l, r) : l);
    }
    for (const r of rs) if (!gone.has(r.id) && !ls.some((l) => l.id === r.id)) out.push(r);
    return out;
  }
  const exercises = join(local.exercises ?? [], remote.exercises ?? [], (l, r) => ({
    ...(remoteNewer ? r : l),
    sets: join(l.sets ?? [], r.sets ?? [], (a, b) => (b.done && !a.done ? b : a.done && !b.done ? a : remoteNewer ? b : a)),
  }));
  const max = (k: 'updatedAt' | 'lastSetAt' | 'aliveAt') => Math.max(local[k] ?? 0, remote[k] ?? 0) || undefined;
  return {
    ...(remoteNewer ? remote : local),
    exercises,
    removed,
    updatedAt: max('updatedAt'),
    lastSetAt: max('lastSetAt'),
    aliveAt: max('aliveAt'),
  };
}

/** Ids (exercises and sets) in `prev` that `next` no longer has: removed on purpose. */
export function withRemoved(prev: Workout | null | undefined, next: Workout): Workout {
  if (!prev || prev.startedAt !== next.startedAt) return next;
  const ids = (w: Workout) => w.exercises.flatMap((e) => [e.id, ...e.sets.map((s) => s.id)]);
  const now = new Set(ids(next));
  const lost = ids(prev).filter((id) => !now.has(id));
  if (!lost.length) return next;
  return { ...next, removed: [...new Set([...(next.removed ?? []), ...lost])] };
}

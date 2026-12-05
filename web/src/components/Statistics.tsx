import { muscleSplit } from '../lib/stats';
import { pairCount } from '../lib/sides';
import { WeeklyMuscleMap } from './MuscleMap';
import { useData } from './dataContext';
import { useNav } from './nav';
import { ExThumb, ScreenHeader } from './ui';

const DAY = 864e5;

export function Statistics() {
  const { history, muscleOf, exerciseById } = useData();
  const nav = useNav();
  const all = history ?? [];
  const now = Date.now();
  const last = all.filter((w) => w.startedAt >= now - 30 * DAY);
  const before = all.filter((w) => w.startedAt < now - 30 * DAY && w.startedAt >= now - 60 * DAY);
  const cur = muscleSplit(last, muscleOf);
  const prev = new Map(muscleSplit(before, muscleOf).map((m) => [m.group, m.sets]));
  const max = Math.max(1, ...cur.map((m) => m.sets), ...prev.values());

  // Detailed muscles (sets per muscle) and most-used exercises, last 30 days.
  const perMuscle = new Map<string, number>();
  const perExercise = new Map<string, number>();
  for (const w of last)
    for (const e of w.exercises) {
      const k = pairCount(e.sets.filter((s) => s.kind !== 'warmup'));
      const m = muscleOf.get(e.exerciseId) ?? 'Other';
      perMuscle.set(m, (perMuscle.get(m) ?? 0) + k);
      perExercise.set(e.exerciseId, (perExercise.get(e.exerciseId) ?? 0) + 1);
    }
  const muscles = [...perMuscle].sort((a, b) => b[1] - a[1]);
  const maxM = Math.max(1, ...muscles.map((x) => x[1]));
  const main = [...perExercise].sort((a, b) => b[1] - a[1]).slice(0, 8);

  return (
    <>
      <ScreenHeader title="Statistics" />
      <h3 className="section-title">Last 7 days</h3>
      <WeeklyMuscleMap workouts={all.filter((w) => w.startedAt >= now - 7 * DAY)} groupOf={muscleOf} />
      <h3 className="section-title">Muscle distribution</h3>
      <p className="muted small">Working sets, last 30 days compared with the 30 days before.</p>
      {cur.length === 0 && <p className="muted">No workouts in the last 30 days.</p>}
      {cur.map((m) => (
        <div key={m.group} className="cmp-row">
          <span>{m.group}</span>
          <div>
            <div className="hbar-fill" style={{ width: `${(m.sets / max) * 100}%` }} />
            <div className="hbar-prev" style={{ width: `${((prev.get(m.group) ?? 0) / max) * 100}%` }} />
          </div>
          <b>
            {m.sets}
            <span className="muted small"> / {prev.get(m.group) ?? 0}</span>
          </b>
        </div>
      ))}
      {cur.length > 0 && (
        <p className="muted small legend">
          <span className="key now" /> Last 30 days <span className="key before" /> 30 days before
        </p>
      )}

      <h3 className="section-title">Set count per muscle</h3>
      {muscles.map(([m, n]) => (
        <div key={m} className="hbar">
          <span>{m}</span>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(n / maxM) * 100}%` }} />
          </div>
          <b>{n}</b>
        </div>
      ))}

      <h3 className="section-title">Main exercises</h3>
      {main.map(([id, n]) => {
        const ex = exerciseById.get(id);
        return (
          <div key={id} className="list-row" onClick={() => ex && nav.push({ kind: 'exercise', exercise: ex })}>
            <ExThumb id={id} muscle={muscleOf.get(id)} />
            <span className="grow">{ex?.name ?? id}</span>
            <span className="muted small">{n} workouts</span>
          </div>
        );
      })}
    </>
  );
}

import { useMemo, useState } from 'react';
import { e1rm, fmtKg, shortDate } from '../lib/data';
import type { Exercise, Workout, WSet } from '../lib/types';
import { LineChart } from './Charts';

type Metric = 'e1rm' | 'heaviest' | 'volume' | 'reps';
const METRICS: [Metric, string, string][] = [
  ['e1rm', 'Best est. 1RM', 'kg'],
  ['heaviest', 'Heaviest weight', 'kg'],
  ['volume', 'Session volume', 'kg'],
  ['reps', 'Most reps in a set', 'reps'],
];

const working = (sets: WSet[]) => sets.filter((s) => s.kind !== 'warmup' && (s.reps ?? 0) > 0);

/** One exercise: personal records, progress chart and every past session. */
export function ExerciseDetail({ exercise, history, onClose }: { exercise: Exercise; history: Workout[] | null; onClose: () => void }) {
  const sessions = useMemo(
    () =>
      (history ?? [])
        .map((w) => ({ w, sets: w.exercises.filter((e) => e.exerciseId === exercise.id).flatMap((e) => e.sets) }))
        .filter((x) => x.sets.length > 0),
    [history, exercise.id],
  );
  const bodyweight = exercise.equipment === 'Bodyweight';
  const [metric, setMetric] = useState<Metric>(bodyweight ? 'reps' : 'e1rm');

  const value = (sets: WSet[], m: Metric) => {
    const ws = working(sets);
    if (!ws.length) return null;
    const kg = (s: WSet) => s.kg ?? 0;
    if (m === 'e1rm') return Math.max(...ws.map((s) => e1rm(kg(s), s.reps!)));
    if (m === 'heaviest') return Math.max(...ws.map(kg));
    if (m === 'volume') return ws.reduce((a, s) => a + kg(s) * s.reps!, 0);
    return Math.max(...ws.map((s) => s.reps!));
  };

  const all = sessions.flatMap((x) => working(x.sets));
  const best = (fn: (s: WSet) => number) => all.reduce<WSet | null>((b, s) => (!b || fn(s) > fn(b) ? s : b), null);
  const heaviest = best((s) => s.kg ?? 0);
  const top1rm = best((s) => e1rm(s.kg ?? 0, s.reps ?? 0));
  const bestSet = best((s) => (s.kg ?? 0) * (s.reps ?? 0));
  const mostReps = best((s) => s.reps ?? 0);
  const bestSession = Math.max(0, ...sessions.map((x) => value(x.sets, 'volume') ?? 0));

  const [, label, unit] = METRICS.find((m) => m[0] === metric)!;
  const points = sessions
    .map((x) => ({ x: x.w.startedAt, y: value(x.sets, metric), label: shortDate(x.w.startedAt) }))
    .filter((p): p is { x: number; y: number; label: string } => p.y !== null);

  return (
    <div className="sheet">
      <div className="sheet-head">
        <button className="secondary small-btn" onClick={onClose}>
          Back
        </button>
        <h2>{exercise.name}</h2>
        <span style={{ width: 60 }} />
      </div>
      <div className="sheet-body">
        <p className="muted small">
          {exercise.muscle} · {exercise.equipment} · {sessions.length} session{sessions.length === 1 ? '' : 's'}
        </p>
        {sessions.length === 0 ? (
          <p className="muted">You haven't logged this exercise yet.</p>
        ) : (
          <>
            <h3>Personal records</h3>
            <div className="records">
              {!bodyweight && (
                <>
                  <Record title="Heaviest weight" v={heaviest && `${fmtKg(heaviest.kg ?? 0)} kg`} sub={heaviest && `× ${heaviest.reps}`} />
                  <Record title="Best est. 1RM" v={top1rm && `${fmtKg(e1rm(top1rm.kg ?? 0, top1rm.reps ?? 0))} kg`} sub={top1rm && `from ${fmtKg(top1rm.kg ?? 0)} kg × ${top1rm.reps}`} />
                  <Record title="Best set volume" v={bestSet && `${fmtKg((bestSet.kg ?? 0) * (bestSet.reps ?? 0))} kg`} sub={bestSet && `${fmtKg(bestSet.kg ?? 0)} kg × ${bestSet.reps}`} />
                  <Record title="Best session volume" v={`${fmtKg(bestSession)} kg`} />
                </>
              )}
              <Record title="Most reps in a set" v={mostReps && `${mostReps.reps} reps`} sub={mostReps && !bodyweight ? `at ${fmtKg(mostReps.kg ?? 0)} kg` : null} />
            </div>

            <div className="ex-head section-head">
              <h3>Progress</h3>
              <select className="compact-select" value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                {METRICS.filter(([m]) => !bodyweight || m === 'reps').map(([m, l]) => (
                  <option key={m} value={m}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="card">
              <span className="muted small">{label} per session</span>
              <LineChart points={points} unit={unit} />
            </div>

            <h3>History</h3>
            {sessions.map(({ w, sets }) => (
              <section key={w.id} className="card">
                <div className="ex-head">
                  <b>{w.name}</b>
                  <span className="muted small">{shortDate(w.startedAt)}</span>
                </div>
                <ol className="plain">
                  {sets.map((s) => (
                    <li key={s.id}>
                      <span className="muted">{s.kind === 'normal' ? '' : `${s.kind} · `}</span>
                      {fmtKg(s.kg ?? 0)} kg × {s.reps ?? 0}
                      {s.rpe ? <span className="muted"> @ RPE {s.rpe}</span> : null}
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function Record({ title, v, sub }: { title: string; v: string | null | false | undefined; sub?: string | null | false }) {
  return (
    <div>
      <span className="muted small">{title}</span>
      <b>{v || '–'}</b>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  );
}

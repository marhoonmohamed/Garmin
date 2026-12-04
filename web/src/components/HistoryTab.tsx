import { useState } from 'react';
import { deleteWorkout, doneSets, fmtKg, formatDuration, routineFromWorkout, useExercises, useHistory, volume } from '../lib/data';
import type { Routine, Workout } from '../lib/types';
import { RoutineEditor } from './RoutineEditor';

export function HistoryTab({ uid }: { uid: string }) {
  const history = useHistory(uid);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Routine | null>(null);
  const exercises = useExercises(uid);
  if (!history) return <p className="muted">Loading…</p>;
  return (
    <>
      <h1>History</h1>
      {history.length === 0 && <p className="muted">No workouts yet. Finish one and it shows up here.</p>}
      {history.map((w) => (
        <section key={w.id} className="card" onClick={() => setOpen(open === w.id ? null : w.id!)}>
          <div className="ex-head">
            <h2>{w.name}</h2>
            <span className="muted small">
              {new Date(w.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
              {w.source === 'watch' && <span className="tag">watch</span>}
            </span>
          </div>
          <div className="stats compact">
            <div>
              <span className="muted small">Duration</span>
              <b>{formatDuration((w.endedAt ?? w.startedAt) - w.startedAt)}</b>
            </div>
            <div>
              <span className="muted small">Volume</span>
              <b>{fmtKg(volume(w))} kg</b>
            </div>
            <div>
              <span className="muted small">Sets</span>
              <b>{doneSets(w)}</b>
            </div>
          </div>
          {open === w.id ? <Details w={w} uid={uid} onSaveRoutine={() => setDraft(routineFromWorkout(w))} /> : <Summary w={w} />}
        </section>
      ))}
      {draft && <RoutineEditor uid={uid} routine={draft} exercises={exercises} onClose={() => setDraft(null)} />}
    </>
  );
}

function Summary({ w }: { w: Workout }) {
  return (
    <ul className="plain">
      {w.exercises.map((e) => (
        <li key={e.id} className="muted">
          {e.sets.length} × {e.name}
        </li>
      ))}
    </ul>
  );
}

function Details({ w, uid, onSaveRoutine }: { w: Workout; uid: string; onSaveRoutine: () => void }) {
  return (
    <div onClick={(e) => e.stopPropagation()}>
      {w.exercises.map((e) => (
        <div key={e.id} className="detail-ex">
          <b>{e.name}</b>
          {e.note && <p className="muted small">{e.note}</p>}
          <ol className="plain">
            {e.sets.map((s) => (
              <li key={s.id}>
                <span className="muted">{s.kind === 'normal' ? '' : `${s.kind} · `}</span>
                {fmtKg(s.kg ?? 0)} kg × {s.reps ?? 0}
                {s.rpe ? <span className="muted"> @ RPE {s.rpe}</span> : null}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {w.notes && <p className="muted">{w.notes}</p>}
      <div className="row">
        <button className="secondary" onClick={onSaveRoutine}>
          Save as routine
        </button>
        <button className="secondary danger" onClick={() => confirm('Delete this workout for good?') && deleteWorkout(uid, w.id!)}>
          Delete workout
        </button>
      </div>
    </div>
  );
}

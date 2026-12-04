import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  doneSets,
  finishWorkout,
  fmtKg,
  formatDuration,
  loadActive,
  previousSets,
  saveActive,
  uid4,
  useExercises,
  useHistory,
  useRoutines,
  workoutFromRoutine,
  shortDate,
  volume,
} from '../lib/data';
import type { Exercise, Routine, WExercise, WSet, Workout } from '../lib/types';
import { RoutineEditor } from './RoutineEditor';
import { ExerciseDetail } from './ExerciseDetail';
import { ExercisePicker } from './ExercisePicker';
import { RestTimer, type Rest } from './RestTimer';
import { KIND_LABEL, KIND_ORDER, NumInput, REST_CHOICES, newSet, restLabel } from './shared';

export function WorkoutTab({ user }: { user: User }) {
  const uid = user.uid;
  const history = useHistory(uid);
  const exercises = useExercises(uid);
  const [w, setW] = useState<Workout | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [rest, setRest] = useState<Rest | null>(null);
  const routines = useRoutines(uid);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [detail, setDetail] = useState<Exercise | null>(null);
  const [, tick] = useState(0);
  const saveTimer = useRef<number | undefined>(undefined);

  // Load an unfinished workout (from this or another device) once.
  useEffect(() => {
    loadActive(uid).then((a) => setW(a));
  }, [uid]);

  // Live duration.
  useEffect(() => {
    if (!w) return;
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [w]);

  // Every change is saved (debounced) so a reload or a dead battery loses nothing.
  const update = (next: Workout | null) => {
    setW(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveActive(uid, next), 400);
  };

  if (w === undefined) return <p className="muted">Loading…</p>;

  if (!w) {
    return (
      <>
        <h1>Workout</h1>
        <button
          onClick={() => update({ name: defaultName(), startedAt: Date.now(), notes: '', source: 'web', exercises: [] })}
        >
          + Start empty workout
        </button>

        <div className="ex-head section-head">
          <h2>Routines</h2>
          <button className="secondary small-btn" onClick={() => setEditing({ name: '', notes: '', exercises: [], updatedAt: 0 })}>
            + New routine
          </button>
        </div>
        {routines?.length === 0 && (
          <p className="muted">
            No routines yet. Make one here, or open a past workout in History and tap “Save as routine”.
          </p>
        )}
        {routines?.map((r) => {
          const last = history?.find((h) => h.routineId === r.id);
          return (
            <section key={r.id} className="card">
              <div className="ex-head">
                <h3>{r.name}</h3>
                <button className="secondary small-btn" onClick={() => setEditing(r)}>
                  Edit
                </button>
              </div>
              <p className="muted small">
                {r.exercises.map((e) => e.name.replace(/ \(.*\)$/, '')).join(', ')}
              </p>
              {last && <p className="muted small">Last done {shortDate(last.startedAt)}</p>}
              <button onClick={() => update(workoutFromRoutine(r, history))}>Start routine</button>
            </section>
          );
        })}
        {editing && <RoutineEditor uid={uid} routine={editing} exercises={exercises} onClose={() => setEditing(null)} />}
      </>
    );
  }

  const setEx = (exId: string, fn: (e: WExercise) => WExercise) =>
    update({ ...w, exercises: w.exercises.map((e) => (e.id === exId ? fn(e) : e)) });
  const setSet = (exId: string, setId: string, patch: Partial<WSet>) =>
    setEx(exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));

  const addExercises = (picked: Exercise[]) => {
    const added: WExercise[] = picked.map((ex) => {
      const prev = previousSets(history, ex.id);
      const sets = prev.length ? prev.map((p) => ({ ...newSet(p), kind: p.kind })) : [newSet()];
      return { id: uid4(), exerciseId: ex.id, name: ex.name, note: '', restSeconds: 90, sets };
    });
    update({ ...w, exercises: [...w.exercises, ...added] });
    setPicking(false);
  };

  return (
    <>
      <header className="workout-head">
        <button className="secondary small-btn" onClick={() => confirm('Discard this workout?') && update(null)}>
          Discard
        </button>
        <input className="title-input" value={w.name} onChange={(e) => update({ ...w, name: e.target.value })} />
        <button
          className="small-btn"
          onClick={async () => {
            if (doneSets(w) === 0 && !confirm('No sets are ticked. Finish anyway? Nothing will be saved.')) return;
            if (doneSets(w) === 0) return update(null);
            clearTimeout(saveTimer.current);
            await finishWorkout(uid, w);
            setRest(null);
            setW(null);
          }}
        >
          Finish
        </button>
      </header>

      <div className="stats">
        <div>
          <span className="muted small">Duration</span>
          <b className="accent">{formatDuration(Date.now() - w.startedAt)}</b>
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

      {w.exercises.map((ex) => {
        const prev = previousSets(history, ex.exerciseId);
        let n = 0;
        return (
          <section key={ex.id} className="card exercise">
            <div className="ex-head">
              <h2 className="link" onClick={() => setDetail(exercises.find((e) => e.id === ex.exerciseId) ?? null)}>
                {ex.name}
              </h2>
              <button
                className="icon-btn"
                title="Remove exercise"
                onClick={() => confirm(`Remove ${ex.name}?`) && update({ ...w, exercises: w.exercises.filter((e) => e.id !== ex.id) })}
              >
                ✕
              </button>
            </div>
            <input
              className="note-input"
              placeholder="Add a note"
              value={ex.note}
              onChange={(e) => setEx(ex.id, (x) => ({ ...x, note: e.target.value }))}
            />
            <label className="rest-select muted small">
              Rest timer:{' '}
              <select value={ex.restSeconds} onChange={(e) => setEx(ex.id, (x) => ({ ...x, restSeconds: Number(e.target.value) }))}>
                {REST_CHOICES.map((r) => (
                  <option key={r} value={r}>
                    {restLabel(r)}
                  </option>
                ))}
              </select>
            </label>

            <div className="set-grid head">
              <span>Set</span>
              <span>Previous</span>
              <span>kg</span>
              <span>Reps</span>
              <span>RPE</span>
              <span>✓</span>
            </div>
            {ex.sets.map((s, i) => {
              if (s.kind !== 'warmup') n += 1;
              const p = prev[i];
              return (
                <div key={s.id} className={`set-grid ${s.done ? 'done' : ''}`}>
                  <button
                    className={`kind ${s.kind}`}
                    title="Tap to change set type"
                    onClick={() => setSet(ex.id, s.id, { kind: KIND_ORDER[(KIND_ORDER.indexOf(s.kind) + 1) % KIND_ORDER.length] })}
                  >
                    {KIND_LABEL[s.kind] || n}
                  </button>
                  <button
                    className="prev"
                    disabled={!p}
                    onClick={() => p && setSet(ex.id, s.id, { kg: p.kg, reps: p.reps })}
                  >
                    {p ? `${fmtKg(p.kg ?? 0)}kg × ${p.reps ?? 0}` : '–'}
                  </button>
                  <NumInput value={s.kg} placeholder={p?.kg} decimal onChange={(v) => setSet(ex.id, s.id, { kg: v })} />
                  <NumInput value={s.reps} placeholder={p?.reps} onChange={(v) => setSet(ex.id, s.id, { reps: v })} />
                  <select
                    className="rpe"
                    value={s.rpe ?? ''}
                    onChange={(e) => setSet(ex.id, s.id, { rpe: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">–</option>
                    {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <button
                    className={`tick ${s.done ? 'on' : ''}`}
                    onClick={() => {
                      const done = !s.done;
                      // Ticking an empty set takes the previous values, like a quick "same as last time".
                      const patch: Partial<WSet> = { done };
                      if (done && s.kg == null && p) patch.kg = p.kg;
                      if (done && s.reps == null && p) patch.reps = p.reps;
                      setSet(ex.id, s.id, patch);
                      if (done && ex.restSeconds > 0) setRest({ endsAt: Date.now() + ex.restSeconds * 1000, total: ex.restSeconds });
                    }}
                  >
                    ✓
                  </button>
                </div>
              );
            })}
            <div className="row">
              <button className="secondary" onClick={() => setEx(ex.id, (x) => ({ ...x, sets: [...x.sets, newSet(x.sets.at(-1))] }))}>
                + Add set
              </button>
              {ex.sets.length > 0 && (
                <button
                  className="secondary"
                  onClick={() => setEx(ex.id, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}
                >
                  − Remove last
                </button>
              )}
            </div>
          </section>
        );
      })}

      <button onClick={() => setPicking(true)}>+ Add exercise</button>
      <textarea
        className="card notes"
        placeholder="Workout notes"
        value={w.notes}
        onChange={(e) => update({ ...w, notes: e.target.value })}
      />

      {picking && <ExercisePicker exercises={exercises} multi onPick={addExercises} onClose={() => setPicking(false)} />}
      {rest && <RestTimer rest={rest} onChange={setRest} />}
      {detail && <ExerciseDetail exercise={detail} history={history} onClose={() => setDetail(null)} />}
    </>
  );
}

function defaultName() {
  const h = new Date().getHours();
  return h < 5 ? 'Night workout' : h < 12 ? 'Morning workout' : h < 17 ? 'Afternoon workout' : h < 22 ? 'Evening workout' : 'Night workout';
}

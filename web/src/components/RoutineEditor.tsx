import { useState } from 'react';
import { deleteRoutine, saveRoutine, uid4 } from '../lib/data';
import type { Exercise, RExercise, RSet, Routine } from '../lib/types';
import { ExercisePicker } from './ExercisePicker';
import { KIND_LABEL, KIND_ORDER, NumInput, REST_CHOICES, restLabel } from './shared';

/** Full-screen editor for a new or existing routine. */
export function RoutineEditor({
  uid,
  routine,
  exercises,
  onClose,
}: {
  uid: string;
  routine: Routine;
  exercises: Exercise[];
  onClose: () => void;
}) {
  const [r, setR] = useState<Routine>(routine);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);

  const setEx = (id: string, fn: (e: RExercise) => RExercise | null) =>
    setR({ ...r, exercises: r.exercises.map((e) => (e.id === id ? fn(e) : e)).filter((e): e is RExercise => !!e) });
  const setSet = (id: string, i: number, patch: Partial<RSet>) =>
    setEx(id, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (i: number, by: number) => {
    const list = [...r.exercises];
    const [x] = list.splice(i, 1);
    list.splice(i + by, 0, x);
    setR({ ...r, exercises: list });
  };

  return (
    <div className="sheet">
      <div className="sheet-head">
        <button className="secondary small-btn" onClick={onClose}>
          Cancel
        </button>
        <h2>{routine.id ? 'Edit routine' : 'New routine'}</h2>
        <button
          className="small-btn"
          disabled={saving || !r.name.trim() || r.exercises.length === 0}
          onClick={async () => {
            setSaving(true);
            await saveRoutine(uid, { ...r, name: r.name.trim() });
            onClose();
          }}
        >
          Save
        </button>
      </div>
      <div className="sheet-body">
        <input className="title-input" placeholder="Routine name, e.g. Push day" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} />
        <textarea className="note-input" placeholder="Notes (optional)" value={r.notes} onChange={(e) => setR({ ...r, notes: e.target.value })} />

        {r.exercises.map((ex, i) => (
          <section key={ex.id} className="card exercise">
            <div className="ex-head">
              <h3>{ex.name}</h3>
              <span className="row nowrap">
                <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                  ↑
                </button>
                <button className="icon-btn" disabled={i === r.exercises.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                  ↓
                </button>
                <button className="icon-btn" onClick={() => setEx(ex.id, () => null)} aria-label="Remove exercise">
                  ✕
                </button>
              </span>
            </div>
            <label className="rest-select muted small">
              Rest timer
              <select value={ex.restSeconds} onChange={(e) => setEx(ex.id, (x) => ({ ...x, restSeconds: Number(e.target.value) }))}>
                {REST_CHOICES.map((s) => (
                  <option key={s} value={s}>
                    {restLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <div className="plan-grid head">
              <span>Set</span>
              <span>kg</span>
              <span>Reps</span>
            </div>
            {(() => {
              let n = 0;
              return ex.sets.map((s, j) => {
                if (s.kind !== 'warmup') n += 1;
                return (
                  <div key={j} className="plan-grid">
                    <button
                      className={`kind ${s.kind}`}
                      onClick={() => setSet(ex.id, j, { kind: KIND_ORDER[(KIND_ORDER.indexOf(s.kind) + 1) % KIND_ORDER.length] })}
                    >
                      {KIND_LABEL[s.kind] || n}
                    </button>
                    <NumInput value={s.kg} placeholder="last" decimal onChange={(v) => setSet(ex.id, j, { kg: v })} />
                    <NumInput value={s.reps} placeholder="last" onChange={(v) => setSet(ex.id, j, { reps: v })} />
                  </div>
                );
              });
            })()}
            <div className="row">
              <button className="secondary" onClick={() => setEx(ex.id, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets.at(-1) ?? { kg: null, reps: null }), kind: 'normal' }] }))}>
                + Add set
              </button>
              {ex.sets.length > 1 && (
                <button className="secondary" onClick={() => setEx(ex.id, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}>
                  − Remove last
                </button>
              )}
            </div>
          </section>
        ))}

        <button onClick={() => setPicking(true)}>+ Add exercise</button>
        <p className="muted small">Leave kg or reps blank to use what you did last time.</p>

        {routine.id && (
          <button
            className="secondary danger"
            onClick={async () => {
              if (!confirm(`Delete the routine "${routine.name}"? Your past workouts stay.`)) return;
              await deleteRoutine(uid, routine.id!);
              onClose();
            }}
          >
            Delete routine
          </button>
        )}
      </div>
      {picking && (
        <ExercisePicker
          exercises={exercises}
          multi
          onClose={() => setPicking(false)}
          onPick={(picked) => {
            const added: RExercise[] = picked.map((e) => ({
              id: uid4(),
              exerciseId: e.id,
              name: e.name,
              restSeconds: 90,
              sets: [0, 1, 2].map(() => ({ kind: 'normal' as const, kg: null, reps: null })),
            }));
            setR({ ...r, exercises: [...r.exercises, ...added] });
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

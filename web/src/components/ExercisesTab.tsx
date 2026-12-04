import { useState } from 'react';
import { addCustomExercise, useExercises, useHistory } from '../lib/data';
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '../lib/types';
import { ExerciseDetail } from './ExerciseDetail';
import { ExerciseFilter } from './ExercisePicker';

export function ExercisesTab({ uid }: { uid: string }) {
  const exercises = useExercises(uid);
  const [adding, setAdding] = useState(false);
  const history = useHistory(uid);
  const [open, setOpen] = useState<Exercise | null>(null);
  const logged = new Set(history?.flatMap((w) => w.exercises.map((e) => e.exerciseId)));
  return (
    <>
      <h1>Exercises</h1>
      {adding ? (
        <NewExercise uid={uid} onDone={() => setAdding(false)} />
      ) : (
        <button className="secondary" onClick={() => setAdding(true)}>
          + Create custom exercise
        </button>
      )}
      <ExerciseFilter exercises={exercises}>
        {(list) => (
          <ul className="ex-list">
            {list.map((e) => (
              <li key={e.id} onClick={() => setOpen(e)}>
                <span>
                  {e.name}
                  {e.custom && <span className="tag">custom</span>}
                  {logged.has(e.id) && <span className="dot-mark" title="You've done this" />}
                </span>
                <span className="muted small">{e.muscle}</span>
              </li>
            ))}
          </ul>
        )}
      </ExerciseFilter>
      {open && <ExerciseDetail exercise={open} history={history} onClose={() => setOpen(null)} />}
    </>
  );
}

function NewExercise({ uid, onDone }: { uid: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Muscle>('Chest');
  const [equipment, setEquipment] = useState<Equipment>('Barbell');
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        await addCustomExercise(uid, { name: `${name.trim()} (${equipment})`, muscle, equipment });
        onDone();
      }}
    >
      <input placeholder="Exercise name" value={name} onChange={(e) => setName(e.target.value)} required />
      <div className="row">
        <select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
          {EQUIPMENT.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle)}>
          {MUSCLES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="row">
        <button type="button" className="secondary" onClick={onDone}>
          Cancel
        </button>
        <button type="submit">Save</button>
      </div>
    </form>
  );
}

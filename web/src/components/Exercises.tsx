import { useState } from 'react';
import { addCustomExercise } from '../lib/data';
import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from '../lib/types';
import { useData } from './dataContext';
import { ExerciseFilter } from './ExercisePicker';
import { useNav } from './nav';
import { ExThumb, ScreenHeader } from './ui';

export function Exercises() {
  const { exercises, history, uid } = useData();
  const nav = useNav();
  const [adding, setAdding] = useState(false);
  const count = new Map<string, number>();
  for (const w of history ?? []) for (const e of w.exercises) count.set(e.exerciseId, (count.get(e.exerciseId) ?? 0) + 1);
  return (
    <>
      <ScreenHeader
        title="Exercises"
        right={
          <button className="text-btn" onClick={() => setAdding(!adding)}>
            {adding ? 'Close' : 'Create'}
          </button>
        }
      />
      {adding && <NewExercise uid={uid} onDone={() => setAdding(false)} />}
      <ExerciseFilter exercises={exercises}>
        {(list) => (
          <ul className="ex-list">
            {list.map((e) => (
              <li key={e.id} onClick={() => nav.push({ kind: 'exercise', exercise: e })}>
                <ExThumb id={e.id} muscle={e.muscle} />
                <span className="grow">
                  {e.name}
                  {e.custom && <span className="tag">custom</span>}
                  <span className="muted small block">{e.muscle}</span>
                </span>
                {count.get(e.id) ? <span className="muted small">{count.get(e.id)}×</span> : null}
              </li>
            ))}
          </ul>
        )}
      </ExerciseFilter>
    </>
  );
}

function NewExercise({ uid, onDone }: { uid: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Muscle>('Chest');
  const [equipment, setEquipment] = useState<Equipment>('Machine');
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        await addCustomExercise(uid, { name: `${name.trim()} (${equipment})`, muscle, equipment });
        onDone();
      }}
    >
      <b>Create Custom Exercise</b>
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
      <button type="submit">Save</button>
    </form>
  );
}

import { useMemo, useState } from 'react';
import { ExThumb } from './ui';
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '../lib/types';

export function ExerciseFilter({
  exercises,
  children,
}: {
  exercises: Exercise[];
  children: (list: Exercise[]) => React.ReactNode;
}) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | ''>('');
  const [equipment, setEquipment] = useState<Equipment | ''>('');
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return exercises.filter(
      (e) =>
        (!muscle || e.muscle === muscle) &&
        (!equipment || e.equipment === equipment) &&
        words.every((w) => e.name.toLowerCase().includes(w)),
    );
  }, [exercises, q, muscle, equipment]);
  return (
    <>
      <input type="search" placeholder="Search exercise" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row">
        <select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment | '')}>
          <option value="">All equipment</option>
          {EQUIPMENT.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle | '')}>
          <option value="">All muscles</option>
          {MUSCLES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {children(list)}
    </>
  );
}

export function ExercisePicker({
  exercises,
  multi,
  title = 'Add Exercise',
  onPick,
  onClose,
}: {
  exercises: Exercise[];
  multi?: boolean;
  title?: string;
  onPick: (e: Exercise[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Exercise[]>([]);
  return (
    <div className="sheet">
      <div className="sheet-head">
        <button className="secondary small-btn" onClick={onClose}>
          Cancel
        </button>
        <b>{title}</b>
        {multi ? (
          <button className="small-btn" disabled={!picked.length} onClick={() => onPick(picked)}>
            Add{picked.length ? ` (${picked.length})` : ''}
          </button>
        ) : (
          <span style={{ width: 60 }} />
        )}
      </div>
      <div className="sheet-body">
        <ExerciseFilter exercises={exercises}>
          {(list) => (
            <ul className="ex-list">
              {list.map((e) => {
                const on = picked.some((p) => p.id === e.id);
                return (
                  <li
                    key={e.id}
                    className={on ? 'picked' : ''}
                    onClick={() =>
                      multi
                        ? setPicked(on ? picked.filter((p) => p.id !== e.id) : [...picked, e])
                        : onPick([e])
                    }
                  >
                    <ExThumb id={e.id} muscle={e.muscle} />
                    <span className="grow">
                      {e.name}
                      <span className="muted small block">{e.muscle}</span>
                    </span>
                    {on && <span className="accent">✓</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </ExerciseFilter>
      </div>
    </div>
  );
}

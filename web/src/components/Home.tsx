import { useState } from 'react';
import { useData } from './dataContext';
import { WorkoutCard } from './WorkoutCard';

export function Home() {
  const { history } = useData();
  const [shown, setShown] = useState(20);
  return (
    <>
      <header className="tab-head">
        <h1>Home</h1>
      </header>
      {!history && <p className="muted">Loading…</p>}
      {history?.length === 0 && <p className="muted pad">No workouts yet. Go to Workout and start one.</p>}
      {history?.slice(0, shown).map((w) => <WorkoutCard key={w.id} w={w} />)}
      {history && history.length > shown && (
        <button className="secondary wide" onClick={() => setShown(shown + 20)}>
          Show more
        </button>
      )}
    </>
  );
}

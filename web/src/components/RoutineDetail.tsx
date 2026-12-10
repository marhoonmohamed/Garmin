import { useState } from 'react';
import { sidesByPosition } from '../lib/sides';
import { fmtKg, setSharedFor, shortDate, volume, workoutFromRoutine } from '../lib/data';
import { gymName, gymOf, routineGymLabel } from '../lib/gyms';
import { IconPin } from './icons';
import { GymTag, ShareTick, SideTag } from './shared';
import { num } from '../lib/stats';
import { LineChart } from './Charts';
import { useData } from './dataContext';
import { useNav } from './nav';
import { ExThumb, MoreMenu, Pills, ScreenHeader } from './ui';
import { routineMenu } from './WorkoutHome';

type M = 'volume' | 'reps' | 'duration';

export function RoutineDetail({ id }: { id: string }) {
  const { routines, history, uid, muscleOf, exerciseById, sides, isShared, lastGym } = useData();
  const nav = useNav();
  const [m, setM] = useState<M>('volume');
  const r = routines?.find((x) => x.id === id);
  if (!r) return <ScreenHeader title="Routine" />;
  // Workouts of this routine. Imported Hevy workouts have no routine id, so match those by name.
  const key = r.name.trim().toLowerCase();
  const all = (history ?? [])
    .filter((w) => w.routineId === id || (!w.routineId && w.name.trim().toLowerCase() === key))
    .reverse();
  const since = Date.now() - 92 * 864e5;
  const recent = all.filter((w) => w.startedAt >= since);
  const done = recent.length > 1 ? recent : all.slice(-10);
  const val = (w: (typeof done)[number]) =>
    m === 'volume'
      ? Math.round(volume(w))
      : m === 'reps'
        ? w.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.reps ?? 0), 0), 0)
        : Math.round(((w.endedAt ?? w.startedAt) - w.startedAt) / 6e4);
  const unit = m === 'volume' ? 'kg' : m === 'reps' ? 'reps' : 'min';
  return (
    <>
      <ScreenHeader title="Routine" right={<MoreMenu title={r.name} items={routineMenu(r, uid, nav)} />} />
      <h2 className="feed-title">{r.name}</h2>
      <span className="gym-label">
        <GymTag gym={r.gym === 'both' ? 'both' : gymOf(r)} label={routineGymLabel(r)} />
        {r.gym === 'both' && ` · starts at ${gymName(lastGym.gym)}`}
      </span>
      {r.notes && <p className="muted">{r.notes}</p>}
      <button className="wide" onClick={() => nav.startWorkout(workoutFromRoutine(r, history, sides, isShared, lastGym.gym))}>
        Start Routine
      </button>

      {done.length > 0 ? (
        <>
          <div className="rd-range muted small">{recent.length > 1 ? 'Last 3 months' : `Last ${done.length} times`}</div>
          <LineChart points={done.map((w) => ({ x: w.startedAt, y: val(w), label: shortDate(w.startedAt) }))} unit={unit} />
          <Pills value={m} onChange={setM} options={[['volume', 'Volume'], ['reps', 'Reps'], ['duration', 'Duration']]} />
        </>
      ) : (
        <p className="muted small pad">Do this routine once and its chart shows up here.</p>
      )}

      <div className="ex-head">
        <h3 className="section-title">Exercises</h3>
        <button className="text-btn" onClick={() => nav.editRoutine(r)}>
          Edit Routine
        </button>
      </div>
      {r.exercises.map((e) => {
        const ex = exerciseById.get(e.exerciseId);
        let n = 0;
        return (
          <section key={e.id} className="ex-block rd-ex">
            <div className="rd-name-row">
              <div className="ex-name" onClick={() => ex && nav.push({ kind: 'exercise', exercise: ex })}>
                <ExThumb id={e.exerciseId} muscle={muscleOf.get(e.exerciseId)} />
                <span>{e.name}</span>
              </div>
              <ShareTick mini on={isShared(e.exerciseId)} onChange={(on) => setSharedFor(uid, e.exerciseId, on).catch(console.error)} />
            </div>
            {e.note && <p className="muted small">{e.note}</p>}
            <div className="set-table three head">
              <span>SET</span>
              <span>KG</span>
              <span>REPS</span>
            </div>
            {(() => {
              // Single-side exercises: the sets alternate left, right, left...
              const sd = sides.includes(e.exerciseId) ? sidesByPosition(e.sets) : [];
              return e.sets.map((s, i) => {
                if (s.kind !== 'warmup' && sd[i] !== 'R') n += 1;
                return (
                  <div key={i} className="set-table three">
                    <span className={`kind-text ${s.kind}`}>
                      {s.kind === 'normal' ? n : s.kind[0].toUpperCase()}
                      <SideTag side={sd[i]} />
                    </span>
                    <span>{s.kg == null ? '–' : fmtKg(s.kg)}</span>
                    <span>{s.reps ?? '–'}</span>
                  </div>
                );
              });
            })()}
          </section>
        );
      })}
      {done.length > 0 && <p className="muted small pad">Done {done.length} time{done.length === 1 ? '' : 's'} · last {shortDate(done.at(-1)!.startedAt)} · {num(volume(done.at(-1)!))} kg</p>}
    </>
  );
}

import { useState } from 'react';
import { deleteRoutine, pickGym, saveRoutine, workoutFromRoutine } from '../lib/data';
import { GYMS, gymName, gymOf, otherGym, type Gym } from '../lib/gyms';
import type { Routine } from '../lib/types';
import { useData } from './dataContext';
import { IconCopy, IconEdit, IconList, IconPin, IconPlus, IconSearch, IconTrash } from './icons';
import { useNav } from './nav';
import { MoreMenu, Pills } from './ui';
import { ask } from './ask';

export const emptyRoutine = (gym: Gym): Routine => ({ name: '', gym, notes: '', exercises: [], updatedAt: 0 });

export function routineMenu(r: Routine, uid: string, nav: ReturnType<typeof useNav>) {
  const to = otherGym(gymOf(r));
  return [
    { label: 'Duplicate Routine', icon: <IconCopy />, onClick: () => saveRoutine(uid, { ...r, id: undefined, gym: gymOf(r), name: `${r.name} (copy)` }) },
    { label: 'Edit Routine', icon: <IconEdit />, onClick: () => nav.editRoutine(r) },
    { label: `Move to ${gymName(to)}`, icon: <IconPin />, onClick: () => saveRoutine(uid, { ...r, gym: to }) },
    {
      label: 'Delete Routine',
      icon: <IconTrash />,
      danger: true,
      onClick: () => {
        ask({ title: `Delete "${r.name}"?`, message: 'Your past workouts stay.', ok: 'Delete Routine', danger: true }).then((y) => {
          if (!y) return;
          deleteRoutine(uid, r.id!);
          if (nav.tab === 'workout') nav.pop();
        });
      },
    },
  ];
}

export function WorkoutHome() {
  const { routines, history, uid, sides, isShared, lastGym } = useData();
  const nav = useNav();
  const [open, setOpen] = useState(true);
  // Opens on the gym you used last; switching it is remembered on both devices.
  const [pick, setPick] = useState<Gym | null>(null);
  const gym = pick ?? lastGym.gym;
  const mine = routines?.filter((r) => gymOf(r) === gym);
  return (
    <>
      <header className="tab-head">
        <h1>Workout</h1>
      </header>
      <div className="gym-tabs">
        <Pills
          value={gym}
          options={GYMS}
          onChange={(g) => {
            setPick(g);
            pickGym(uid, g).catch(console.error);
          }}
        />
      </div>
      <button
        className="ghost-btn wide"
        onClick={() => nav.startWorkout({ name: defaultName(), startedAt: Date.now(), notes: '', source: 'web', gym, exercises: [] })}
      >
        <IconPlus /> Start Empty Workout
      </button>

      <h3 className="section-title">Routines</h3>
      <div className="row">
        <button className="ghost-btn" onClick={() => nav.editRoutine(emptyRoutine(gym))}>
          <IconList /> New Routine
        </button>
        <button className="ghost-btn" onClick={() => nav.push({ kind: 'exercises' })}>
          <IconSearch /> Explore
        </button>
      </div>

      <button className="fold" onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} {gymName(gym)} Routines ({mine?.length ?? 0})
      </button>
      {open &&
        mine?.map((r) => (
          <section key={r.id} className="routine-card" onClick={() => nav.push({ kind: 'routine', id: r.id! })}>
            <div className="ex-head">
              <b>{r.name}</b>
              <MoreMenu title={r.name} items={routineMenu(r, uid, nav)} />
            </div>
            <p className="muted small clamp2">{r.exercises.map((e) => e.name).join(', ')}</p>
            <button
              className="wide"
              onClick={(e) => {
                e.stopPropagation();
                nav.startWorkout(workoutFromRoutine(r, history, sides, isShared));
              }}
            >
              Start Routine
            </button>
          </section>
        ))}
      {open && mine?.length === 0 && (
        <p className="muted small pad">
          No {gymName(gym)} routines yet. Tap New Routine, or use ••• on a routine and Move to {gymName(gym)}.
        </p>
      )}
    </>
  );
}

export function defaultName() {
  const h = new Date().getHours();
  return h < 5 ? 'Night workout' : h < 12 ? 'Morning workout' : h < 17 ? 'Afternoon workout' : h < 22 ? 'Evening workout' : 'Night workout';
}

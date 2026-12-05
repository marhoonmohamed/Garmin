import { useState } from 'react';
import { deleteRoutine, saveRoutine, workoutFromRoutine } from '../lib/data';
import type { Routine } from '../lib/types';
import { useData } from './dataContext';
import { IconCopy, IconEdit, IconList, IconPlus, IconSearch, IconTrash } from './icons';
import { useNav } from './nav';
import { MoreMenu } from './ui';
import { ask } from './ask';

export const emptyRoutine = (): Routine => ({ name: '', notes: '', exercises: [], updatedAt: 0 });

export function routineMenu(r: Routine, uid: string, nav: ReturnType<typeof useNav>) {
  return [
    { label: 'Duplicate Routine', icon: <IconCopy />, onClick: () => saveRoutine(uid, { ...r, id: undefined, name: `${r.name} (copy)` }) },
    { label: 'Edit Routine', icon: <IconEdit />, onClick: () => nav.editRoutine(r) },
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
  const { routines, history, uid, exercises, sides } = useData();
  const nav = useNav();
  const [open, setOpen] = useState(true);
  return (
    <>
      <header className="tab-head">
        <h1>Workout</h1>
      </header>
      <button
        className="ghost-btn wide"
        onClick={() => nav.startWorkout({ name: defaultName(), startedAt: Date.now(), notes: '', source: 'web', exercises: [] })}
      >
        <IconPlus /> Start Empty Workout
      </button>

      <h3 className="section-title">Routines</h3>
      <div className="row">
        <button className="ghost-btn" onClick={() => nav.editRoutine(emptyRoutine())}>
          <IconList /> New Routine
        </button>
        <button className="ghost-btn" onClick={() => nav.push({ kind: 'exercises' })}>
          <IconSearch /> Explore
        </button>
      </div>

      <button className="fold" onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} My Routines ({routines?.length ?? 0})
      </button>
      {open &&
        routines?.map((r) => (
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
                nav.startWorkout(workoutFromRoutine(r, history, exercises, sides));
              }}
            >
              Start Routine
            </button>
          </section>
        ))}
      {open && routines?.length === 0 && (
        <p className="muted small pad">No routines yet. Tap New Routine, or open a past workout and use ••• then Save as Routine.</p>
      )}
    </>
  );
}

export function defaultName() {
  const h = new Date().getHours();
  return h < 5 ? 'Night workout' : h < 12 ? 'Morning workout' : h < 17 ? 'Afternoon workout' : h < 22 ? 'Evening workout' : 'Night workout';
}

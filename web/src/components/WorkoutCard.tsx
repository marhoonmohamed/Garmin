import { deleteWorkout, routineFromWorkout, volume } from '../lib/data';
import { num, relativeDay, shortDuration } from '../lib/stats';
import type { Workout } from '../lib/types';
import { useData } from './dataContext';
import { IconCopy, IconEdit, IconTrash, Trophy } from './icons';
import { useNav } from './nav';
import { Avatar, ExThumb, MoreMenu } from './ui';
import { ask } from './ask';
import { pairCount } from '../lib/sides';
import { gymOf } from '../lib/gyms';
import { GymTag } from './shared';

/** Feed card: who/when, title, Time · Volume · Records, first 3 exercises. */
export function WorkoutCard({ w }: { w: Workout }) {
  const { name, uid, records, muscleOf } = useData();
  const nav = useNav();
  const prs = records.byWorkout.get(w.id!) ?? 0;
  return (
    <article className="feed-card" onClick={() => nav.push({ kind: 'workout', id: w.id! })}>
      <div className="who">
        <Avatar name={name} />
        <div>
          <b>{name}</b>
          <span className="muted small">
            {relativeDay(w.startedAt)} · <GymTag gym={gymOf(w)} />
            {w.source === 'watch' && ' · from watch'}
          </span>
        </div>
        <MoreMenu items={workoutMenu(w, uid, nav)} />
      </div>
      <h3 className="feed-title">{w.name}</h3>
      <StatLine
        items={[
          ['Time', shortDuration((w.endedAt ?? w.startedAt) - w.startedAt)],
          ['Volume', `${num(volume(w))} kg`],
          ['Records', <><Trophy /> {prs}</>],
        ]}
      />
      <div className="feed-ex">
        {w.exercises.slice(0, 3).map((e) => (
          <div key={e.id} className="feed-ex-row">
            <ExThumb id={e.exerciseId} muscle={muscleOf.get(e.exerciseId)} />
            <span>
              {pairCount(e.sets)} set{pairCount(e.sets) === 1 ? '' : 's'}
              {e.sides ? ' each side' : ''} {e.name}
            </span>
          </div>
        ))}
        {w.exercises.length > 3 && (
          <p className="muted small center">
            See {w.exercises.length - 3} more exercise{w.exercises.length - 3 === 1 ? '' : 's'}
          </p>
        )}
      </div>
    </article>
  );
}

export function StatLine({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="stat-line">
      {items.map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}

export function workoutMenu(w: Workout, uid: string, nav: ReturnType<typeof useNav>) {
  return [
    { label: 'Edit Workout', icon: <IconEdit />, onClick: () => nav.editWorkout(w) },
    { label: 'Save as Routine', icon: <IconCopy />, onClick: () => nav.editRoutine(routineFromWorkout(w)) },
    {
      label: 'Delete Workout',
      icon: <IconTrash />,
      danger: true,
      onClick: () => {
        ask({ title: 'Delete workout?', message: 'This removes it from your history for good.', ok: 'Delete Workout', danger: true }).then((y) => {
          if (!y) return;
          deleteWorkout(uid, w.id!);
          nav.pop();
        });
      },
    },
  ];
}

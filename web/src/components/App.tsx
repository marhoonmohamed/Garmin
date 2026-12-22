import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { editableWorkout, savePastWorkout, saveEditedWorkout, uid4, useActive } from '../lib/data';
import { gymOf } from '../lib/gyms';
import type { Routine, Workout } from '../lib/types';
import { ActiveWorkout } from './ActiveWorkout';
import { Calendar } from './Calendar';
import { DataProvider, useData } from './dataContext';
import { ExerciseDetail } from './ExerciseDetail';
import { Exercises } from './Exercises';
import { Home } from './Home';
import { IconHome, IconLift, IconUser } from './icons';
import { Measures } from './Measures';
import { NavContext, type Nav, type Screen, type Tab } from './nav';
import { Profile } from './Profile';
import { RoutineDetail } from './RoutineDetail';
import { RoutineEditor } from './RoutineEditor';
import { Settings } from './Settings';
import { SignIn } from './SignIn';
import { Statistics } from './Statistics';
import { WorkoutDetail } from './WorkoutDetail';
import { WorkoutHome } from './WorkoutHome';
import { AskHost, ask } from './ask';
import { IdleCheck } from './IdleCheck';
import { Splash } from './Splash';

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  // The opening animation plays once, slowly (about 1.6 s), holds, then fades out at 2 s.
  const [splash, setSplash] = useState<'on' | 'leaving' | 'off'>('on');
  useEffect(() => {
    const t1 = setTimeout(() => setSplash('leaving'), 2000);
    const t2 = setTimeout(() => setSplash('off'), 2400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);
  const cover = splash !== 'off' || user === undefined ? <Splash leaving={splash === 'leaving' && user !== undefined} /> : null;
  // Same tree while signing in, so the splash never restarts (it used to play twice).
  return (
    <>
      {user === undefined ? null : user ? (
        <DataProvider user={user}>
          <Shell />
        </DataProvider>
      ) : (
        <SignIn />
      )}
      {cover}
    </>
  );
}

const TABS: [Tab, string, () => React.ReactNode][] = [
  ['home', 'Home', () => <IconHome />],
  ['workout', 'Workout', () => <IconLift />],
  ['profile', 'Profile', () => <IconUser />],
];

export function Shell() {
  const { uid, user, history } = useData();
  const active = useActive(uid);
  const [tab, setTabState] = useState<Tab>('workout');
  // One stack of pushed screens per tab, like a phone app.
  const [stacks, setStacks] = useState<Record<Tab, Screen[]>>({ home: [], workout: [], profile: [] });
  const [editing, setEditing] = useState<Routine | null>(null);
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [past, setPast] = useState<Routine | null>(null);
  const stack = stacks[tab];
  const top = stack.at(-1);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, stack.length]);

  const nav: Nav = {
    tab,
    setTab: (t) => {
      // Tapping the tab you're on goes back to its first screen.
      if (t === tab) setStacks({ ...stacks, [t]: [] });
      setTabState(t);
    },
    push: (s) => setStacks({ ...stacks, [tab]: [...stack, s] }),
    pop: () => setStacks({ ...stacks, [tab]: stack.slice(0, -1) }),
    editRoutine: setEditing,
    editWorkout: setEditingWorkout,
    logPast: setPast,
    startWorkout: async (w: Workout) => {
      if (
        active.w &&
        !(await ask({ title: 'Workout in progress', message: `"${active.w.name}" is still going. Discard it and start this one?`, ok: 'Discard and Start', danger: true }))
      )
        return;
      active.update(w);
      setStacks({ ...stacks, workout: [] });
      setTabState('workout');
    },
  };

  const loggerVisible = tab === 'workout' && !top && !!active.w;
  let body: React.ReactNode;
  if (top) body = <ScreenView s={top} user={user} />;
  else if (tab === 'home') body = <Home />;
  else if (tab === 'profile') body = <Profile />;
  else body = active.w ? null : <WorkoutHome />;

  return (
    <NavContext.Provider value={nav}>
      <main className={`page ${active.w && !loggerVisible ? 'has-resume' : ''}`}>
        {body}
        <ActiveWorkout
          w={active.w}
          update={active.update}
          visible={loggerVisible}
          onOpen={() => {
            setStacks({ ...stacks, workout: [] });
            setTabState('workout');
          }}
        />
      </main>
      <AskHost />
      <IdleCheck uid={uid} history={history} w={active.w} update={active.update} />
      <nav className="tabbar">
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => nav.setTab(id)}>
            {icon()}
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {editing && <RoutineEditor routine={editing} onClose={() => setEditing(null)} />}
      {past && (
        <RoutineEditor
          routine={{ ...past, id: undefined, exercises: past.exercises.map((e) => ({ ...e, id: uid4() })) }}
          title="Log Past Workout"
          time={{ start: Date.now() - 60 * 60e3, end: Date.now() }}
          onSave={(r, t) => savePastWorkout(uid, r, t!.start, past.gym === 'both' || !past.gym ? gymOf(past) : past.gym, past.id, t!.end)}
          onClose={() => setPast(null)}
        />
      )}
      {editingWorkout && (
        <RoutineEditor
          routine={editableWorkout(editingWorkout)}
          title="Edit Workout"
          time={{ start: editingWorkout.startedAt, end: editingWorkout.endedAt ?? editingWorkout.startedAt }}
          onSave={(r, t) => saveEditedWorkout(uid, editingWorkout, r, t!.start, t!.end)}
          onClose={() => setEditingWorkout(null)}
        />
      )}
    </NavContext.Provider>
  );
}

function ScreenView({ s, user }: { s: Screen; user: User }) {
  switch (s.kind) {
    case 'workout':
      return <WorkoutDetail id={s.id} />;
    case 'routine':
      return <RoutineDetail id={s.id} />;
    case 'exercise':
      return <ExerciseDetail exercise={s.exercise} />;
    case 'exercises':
      return <Exercises />;
    case 'calendar':
      return <Calendar />;
    case 'measures':
      return <Measures />;
    case 'statistics':
      return <Statistics />;
    case 'settings':
      return <Settings user={user} />;
  }
}

import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { SignIn } from './SignIn';
import { WorkoutTab } from './WorkoutTab';
import { HistoryTab } from './HistoryTab';
import { ExercisesTab } from './ExercisesTab';
import { SettingsTab } from './SettingsTab';

type Tab = 'workout' | 'history' | 'exercises' | 'settings';
const TABS: [Tab, string][] = [
  ['workout', 'Workout'],
  ['history', 'History'],
  ['exercises', 'Exercises'],
  ['settings', 'Settings'],
];

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('workout');
  useEffect(() => onAuthStateChanged(auth, setUser), []);

  if (user === undefined) return <main className="page muted">Loading…</main>;
  if (!user) return <SignIn />;

  return (
    <>
      <main className="page">
        {/* Kept mounted so the live workout and rest timer survive tab switches. */}
        <div hidden={tab !== 'workout'}>
          <WorkoutTab user={user} />
        </div>
        {tab === 'history' && <HistoryTab uid={user.uid} />}
        {tab === 'exercises' && <ExercisesTab uid={user.uid} />}
        {tab === 'settings' && <SettingsTab user={user} />}
      </main>
      <nav className="tabbar">
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

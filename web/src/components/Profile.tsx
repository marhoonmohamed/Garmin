import { useState } from 'react';
import { shortDate, volume, weekStart } from '../lib/data';
import { num } from '../lib/stats';
import type { Workout } from '../lib/types';
import { BarChart } from './Charts';
import { useData } from './dataContext';
import { IconCalendar, IconChart, IconCopy, IconGear, IconLift, IconPlus, IconRuler } from './icons';
import { Sheet } from './ask';
import { PasteImport } from './PasteImport';
import { useNav } from './nav';
import { ActionSheet, Avatar, Pills } from './ui';
import { WorkoutCard } from './WorkoutCard';

type M = 'duration' | 'volume' | 'reps';
const WEEK = 7 * 864e5;
const reps = (w: Workout) => w.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.reps ?? 0), 0), 0);
const hours = (w: Workout) => ((w.endedAt ?? w.startedAt) - w.startedAt) / 36e5;

export function Profile() {
  const { name, history, routines } = useData();
  const nav = useNav();
  const [m, setM] = useState<M>('duration');
  const [shown, setShown] = useState(10);
  const [adding, setAdding] = useState<'menu' | 'paste' | 'routine' | null>(null);
  const all = history ?? [];
  const now = weekStart(Date.now());
  const val = (ws: Workout[]) =>
    m === 'duration'
      ? Math.round(ws.reduce((a, w) => a + hours(w), 0) * 10) / 10
      : m === 'volume'
        ? Math.round(ws.reduce((a, w) => a + volume(w), 0))
        : ws.reduce((a, w) => a + reps(w), 0);
  const bars = Array.from({ length: 13 }, (_, i) => {
    const start = now - (12 - i) * WEEK;
    const ws = all.filter((w) => weekStart(w.startedAt) === weekStart(start + 12 * 36e5));
    return { x: start, y: val(ws), label: `week of ${shortDate(start)}` };
  });
  const unit = m === 'duration' ? 'hours' : m === 'volume' ? 'kg' : 'reps';
  return (
    <>
      <header className="tab-head">
        <div className="who big">
          <Avatar name={name} />
          <div>
            <h1>{name}</h1>
            <span className="muted small">
              {all.length} workout{all.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <span className="row">
          <button className="round-btn" aria-label="Add workout" onClick={() => setAdding('menu')}>
            <IconPlus />
          </button>
          <button className="round-btn" aria-label="Settings" onClick={() => nav.push({ kind: 'settings' })}>
            <IconGear />
          </button>
        </span>
        {adding === 'menu' && (
          <ActionSheet
            title="Add a workout"
            onClose={() => setAdding(null)}
            items={[
              { label: 'Paste from Hevy', icon: <IconCopy />, onClick: () => setAdding('paste') },
              { label: 'Fill in from a routine', icon: <IconLift />, onClick: () => setAdding('routine') },
            ]}
          />
        )}
        {adding === 'routine' && (
          <ActionSheet
            title="Which routine did you do?"
            onClose={() => setAdding(null)}
            items={(routines ?? []).map((r) => ({ label: r.name, icon: <IconLift />, onClick: () => nav.logPast(r) }))}
          />
        )}
        {adding === 'paste' && (
          <Sheet onClose={() => setAdding(null)}>
            <div className="action-title">Paste from Hevy</div>
            <PasteImport />
          </Sheet>
        )}
      </header>

      <div className="ex-head">
        <span>
          <b>{num(bars[12].y)}</b> {unit} <span className="muted">this week</span>
        </span>
        <span className="muted small">Last 3 months</span>
      </div>
      <BarChart bars={bars} unit={unit} />
      <Pills value={m} onChange={setM} options={[['duration', 'Duration'], ['volume', 'Volume'], ['reps', 'Reps']]} />

      <h3 className="section-title">Dashboard</h3>
      <div className="dash">
        <button className="ghost-btn" onClick={() => nav.push({ kind: 'statistics' })}>
          <IconChart /> Statistics
        </button>
        <button className="ghost-btn" onClick={() => nav.push({ kind: 'exercises' })}>
          <IconLift /> Exercises
        </button>
        <button className="ghost-btn" onClick={() => nav.push({ kind: 'measures' })}>
          <IconRuler /> Measures
        </button>
        <button className="ghost-btn" onClick={() => nav.push({ kind: 'calendar' })}>
          <IconCalendar /> Calendar
        </button>
      </div>

      <h3 className="section-title">Workouts</h3>
      {all.slice(0, shown).map((w) => (
        <WorkoutCard key={w.id} w={w} />
      ))}
      {all.length > shown && (
        <button className="secondary wide" onClick={() => setShown(shown + 10)}>
          Show more
        </button>
      )}
    </>
  );
}

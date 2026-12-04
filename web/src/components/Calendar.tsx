import { dayKey, restDays, weekStreak } from '../lib/stats';
import type { Workout } from '../lib/types';
import { useData } from './dataContext';
import { useNav } from './nav';
import { ScreenHeader } from './ui';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Calendar() {
  const { history } = useData();
  const nav = useNav();
  const all = history ?? [];
  const byDay = new Map<string, Workout[]>();
  for (const w of all) byDay.set(dayKey(w.startedAt), [...(byDay.get(dayKey(w.startedAt)) ?? []), w]);
  const today = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(today.getFullYear(), today.getMonth() - i, 1));
  return (
    <>
      <ScreenHeader title="Calendar" />
      <div className="streaks">
        <div>
          🔥 <b>{weekStreak(all)}</b> week streak
        </div>
        <div>
          🌙 <b>{restDays(all)}</b> rest day{restDays(all) === 1 ? '' : 's'}
        </div>
      </div>
      {months.map((m) => {
        const first = (m.getDay() + 6) % 7; // Monday first
        const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
        return (
          <section key={m.getTime()} className="month">
            <h3 className="section-title">{m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
            <div className="cal-grid head">
              {DOW.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="cal-grid">
              {Array.from({ length: first }, (_, i) => (
                <span key={`e${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const d = new Date(m.getFullYear(), m.getMonth(), i + 1);
                const ws = byDay.get(dayKey(d.getTime()));
                const isToday = dayKey(d.getTime()) === dayKey(Date.now());
                return (
                  <span key={i} className="cal-day" onClick={() => ws && nav.push({ kind: 'workout', id: ws[0].id! })}>
                    <span className={`cal-num ${ws ? 'on' : ''} ${isToday ? 'today' : ''}`}>{i + 1}</span>
                    {ws && <span className="cal-label">{ws[0].name}</span>}
                  </span>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

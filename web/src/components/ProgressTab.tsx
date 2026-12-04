import { useMemo, useState } from 'react';
import {
  addMeasurement,
  deleteMeasurement,
  doneSets,
  fmtKg,
  formatDuration,
  shortDate,
  useExercises,
  useHistory,
  useMeasurements,
  volume,
  weekStart,
} from '../lib/data';
import { MEASURES, type MeasureKey, type Measurement, type Workout } from '../lib/types';
import { BarChart, LineChart } from './Charts';
import { NumInput } from './shared';

type WeekMetric = 'hours' | 'volume' | 'workouts' | 'sets';
const WEEK_METRICS: [WeekMetric, string, string][] = [
  ['hours', 'Training time', 'h'],
  ['volume', 'Volume', 'kg'],
  ['workouts', 'Workouts', ''],
  ['sets', 'Sets', ''],
];
const WEEK = 7 * 864e5;
const hours = (w: Workout) => ((w.endedAt ?? w.startedAt) - w.startedAt) / 36e5;

export function ProgressTab({ uid }: { uid: string }) {
  const history = useHistory(uid);
  const exercises = useExercises(uid);
  const [metric, setMetric] = useState<WeekMetric>('hours');

  const weeks = useMemo(() => {
    const now = weekStart(Date.now());
    return Array.from({ length: 12 }, (_, i) => {
      const start = now - (11 - i) * WEEK;
      // Re-derive Monday so daylight-saving shifts don't drift the buckets.
      const ws = (history ?? []).filter((w) => weekStart(w.startedAt) === weekStart(start + 36e5 * 12));
      return { start, ws };
    });
  }, [history]);

  if (!history) return <p className="muted">Loading…</p>;

  const val = (ws: Workout[], m: WeekMetric) =>
    m === 'hours'
      ? ws.reduce((a, w) => a + hours(w), 0)
      : m === 'volume'
        ? ws.reduce((a, w) => a + volume(w), 0)
        : m === 'workouts'
          ? ws.length
          : ws.reduce((a, w) => a + doneSets(w), 0);
  const [, mLabel, mUnit] = WEEK_METRICS.find((m) => m[0] === metric)!;
  const bars = weeks.map(({ start, ws }) => ({
    x: start,
    y: metric === 'hours' ? Math.round(val(ws, metric) * 10) / 10 : val(ws, metric),
    label: `week of ${shortDate(start)}`,
  }));
  const thisWeek = weeks[11].ws;
  const lastWeek = weeks[10].ws;

  // Working sets per muscle over the last 30 days.
  const muscleOf = new Map(exercises.map((e) => [e.id, e.muscle]));
  const since = Date.now() - 30 * 864e5;
  const perMuscle = new Map<string, number>();
  for (const w of history.filter((h) => h.startedAt >= since))
    for (const e of w.exercises) {
      const m = muscleOf.get(e.exerciseId) ?? 'Other';
      perMuscle.set(m, (perMuscle.get(m) ?? 0) + e.sets.filter((s) => s.kind !== 'warmup').length);
    }
  const muscles = [...perMuscle].sort((a, b) => b[1] - a[1]);
  const maxSets = Math.max(1, ...muscles.map((m) => m[1]));

  return (
    <>
      <h1>Progress</h1>
      <p className="muted small">This week, Monday to now</p>
      <div className="stats">
        <div>
          <span className="muted small">Workouts</span>
          <b>{thisWeek.length}</b>
          <span className="muted small">last week {lastWeek.length}</span>
        </div>
        <div>
          <span className="muted small">Time</span>
          <b>{formatDuration(val(thisWeek, 'hours') * 36e5)}</b>
          <span className="muted small">last week {formatDuration(val(lastWeek, 'hours') * 36e5)}</span>
        </div>
        <div>
          <span className="muted small">Volume</span>
          <b>{fmtKg(val(thisWeek, 'volume'))} kg</b>
          <span className="muted small">last week {fmtKg(val(lastWeek, 'volume'))}</span>
        </div>
      </div>

      <div className="ex-head section-head">
        <h2>Last 12 weeks</h2>
        <select className="compact-select" value={metric} onChange={(e) => setMetric(e.target.value as WeekMetric)}>
          {WEEK_METRICS.map(([m, l]) => (
            <option key={m} value={m}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="card">
        <span className="muted small">{mLabel} per week · tap a bar</span>
        <BarChart bars={bars} unit={mUnit} />
      </div>

      <h2 className="section-head">Sets per muscle, last 30 days</h2>
      <div className="card">
        {muscles.length === 0 && <p className="muted">No workouts in the last 30 days.</p>}
        {muscles.map(([m, n]) => (
          <div key={m} className="hbar">
            <span>{m}</span>
            <div className="hbar-track">
              <div className="hbar-fill" style={{ width: `${(n / maxSets) * 100}%` }} />
            </div>
            <b>{n}</b>
          </div>
        ))}
      </div>

      <Body uid={uid} />
    </>
  );
}

function Body({ uid }: { uid: string }) {
  const list = useMeasurements(uid);
  const [key, setKey] = useState<MeasureKey>('weight');
  const [adding, setAdding] = useState(false);
  const [, label, unit] = MEASURES.find((m) => m[0] === key)!;
  const points = (list ?? [])
    .filter((m) => m[key] != null)
    .map((m) => ({ x: m.date, y: m[key]!, label: shortDate(m.date) }));

  return (
    <>
      <div className="ex-head section-head">
        <h2>Body</h2>
        <button className="secondary small-btn" onClick={() => setAdding(!adding)}>
          {adding ? 'Close' : '+ Log'}
        </button>
      </div>
      {adding && <MeasureForm uid={uid} onDone={() => setAdding(false)} />}
      <div className="card">
        <select className="compact-select" value={key} onChange={(e) => setKey(e.target.value as MeasureKey)}>
          {MEASURES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <LineChart points={points} unit={unit} />
      </div>
      {(list ?? []).slice(0, 30).map((m) => (
        <div key={m.id} className="measure-row">
          <span className="muted small">{shortDate(m.date)}</span>
          <span>
            {MEASURES.filter(([k]) => m[k] != null)
              .map(([k, l, u]) => `${l.replace('Body weight', 'Weight')} ${fmtKg(m[k]!)}${u === '%' ? '%' : ` ${u}`}`)
              .join(' · ')}
          </span>
          <button className="icon-btn" aria-label="Delete" onClick={() => confirm('Delete this entry?') && deleteMeasurement(uid, m.id!)}>
            ✕
          </button>
        </div>
      ))}
      {list?.length === 0 && <p className="muted">Log your body weight to see it here as a {label.toLowerCase()} chart.</p>}
    </>
  );
}

function MeasureForm({ uid, onDone }: { uid: string; onDone: () => void }) {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [m, setM] = useState<Partial<Record<MeasureKey, number | null>>>({});
  const filled = Object.values(m).some((v) => v != null);
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        const entry: Measurement = { date: new Date(`${date}T12:00:00`).getTime() };
        for (const [k, v] of Object.entries(m)) if (v != null) entry[k as MeasureKey] = v;
        await addMeasurement(uid, entry);
        onDone();
      }}
    >
      <label>
        Date
        <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required />
      </label>
      <div className="measure-grid">
        {MEASURES.map(([k, l, u]) => (
          <label key={k}>
            {l} ({u})
            <NumInput value={m[k] ?? null} decimal onChange={(v) => setM({ ...m, [k]: v })} />
          </label>
        ))}
      </div>
      <button type="submit" disabled={!filled}>
        Save
      </button>
    </form>
  );
}

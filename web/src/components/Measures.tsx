import { useState } from 'react';
import { addMeasurement, deleteMeasurement, fmtKg, shortDate, useMeasurements } from '../lib/data';
import { MEASURES, type MeasureKey, type Measurement } from '../lib/types';
import { LineChart } from './Charts';
import { useData } from './dataContext';
import { IconPlus } from './icons';
import { NumInput } from './shared';
import { ScreenHeader } from './ui';
import { ask } from './ask';

export function Measures() {
  const { uid } = useData();
  const list = useMeasurements(uid);
  const [key, setKey] = useState<MeasureKey>('weight');
  const [adding, setAdding] = useState(false);
  const [, label, unit] = MEASURES.find((m) => m[0] === key)!;
  const points = (list ?? []).filter((m) => m[key] != null).map((m) => ({ x: m.date, y: m[key]!, label: shortDate(m.date) }));
  const history = (list ?? []).filter((m) => m[key] != null);

  if (adding) return <MeasureForm uid={uid} onDone={() => setAdding(false)} />;
  return (
    <>
      <ScreenHeader
        title="Measurements"
        right={
          <button className="round-btn" aria-label="Log measurements" onClick={() => setAdding(true)}>
            <IconPlus />
          </button>
        }
      />
      <select className="compact-select" value={key} onChange={(e) => setKey(e.target.value as MeasureKey)}>
        {MEASURES.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      <div className="chart-box">
        <LineChart points={points} unit={unit} />
      </div>
      <h3 className="section-title">{label} History</h3>
      {history.map((m) => (
        <div key={m.id} className="list-row">
          <span>{new Date(m.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          <span className="grow right">
            {fmtKg(m[key]!)}
            {unit}
          </span>
          <button className="icon-btn" aria-label="Delete" onClick={() => ask({ title: 'Delete this entry?', ok: 'Delete', danger: true }).then((y) => { if (y) deleteMeasurement(uid, m.id!); })}>
            ✕
          </button>
        </div>
      ))}
      {history.length === 0 && <p className="muted pad">Nothing logged yet. Tap + to log your {label.toLowerCase()}.</p>}
    </>
  );
}

function MeasureForm({ uid, onDone }: { uid: string; onDone: () => void }) {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [m, setM] = useState<Partial<Record<MeasureKey, number | null>>>({});
  const filled = Object.values(m).some((v) => v != null);
  const save = async () => {
    const entry: Measurement = { date: new Date(`${date}T12:00:00`).getTime() };
    for (const [k, v] of Object.entries(m)) if (v != null) entry[k as MeasureKey] = v;
    await addMeasurement(uid, entry);
    onDone();
  };
  return (
    <>
      <header className="screen-head">
        <button className="secondary small-btn" onClick={onDone}>
          Cancel
        </button>
        <span className="screen-title">New Entry</span>
        <button className="small-btn" disabled={!filled} onClick={save}>
          Save
        </button>
      </header>
      <div className="list-row">
        <span>Date</span>
        <input className="inline-input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      </div>
      <h3 className="section-title">Measurements</h3>
      {MEASURES.map(([k, l, u]) => (
        <div key={k} className="list-row">
          <span className="grow">
            {l} ({u})
          </span>
          <span className="inline-num">
            <NumInput value={m[k] ?? null} placeholder="-" decimal onChange={(v) => setM({ ...m, [k]: v })} />
          </span>
        </div>
      ))}
    </>
  );
}

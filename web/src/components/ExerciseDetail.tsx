import { useEffect, useMemo, useState } from 'react';
import { e1rm, fmtKg, shortDate } from '../lib/data';
import { exImage, howTo } from '../lib/howto';
import { MuscleMap } from './MuscleMap';
import { fullDate, num } from '../lib/stats';
import type { Exercise, WSet } from '../lib/types';
import { LineChart } from './Charts';
import { useData } from './dataContext';
import { Trophy } from './icons';
import { useNav } from './nav';
import { Pills, ScreenHeader } from './ui';
import { SideTag } from './shared';
import { GYMS, gymOf, type Gym } from '../lib/gyms';
import { setSharedFor, setSidesFor } from '../lib/data';

type Metric = 'heaviest' | 'e1rm' | 'bestSet' | 'volume' | 'reps';
const METRICS: [Metric, string, string][] = [
  ['heaviest', 'Heaviest Weight', 'kg'],
  ['e1rm', 'One Rep Max', 'kg'],
  ['bestSet', 'Best Set Volume', 'kg'],
  ['volume', 'Session Volume', 'kg'],
  ['reps', 'Most Reps', 'reps'],
];
type Tab = 'summary' | 'history' | 'howto';

const working = (sets: WSet[]) => sets.filter((s) => s.kind !== 'warmup' && (s.reps ?? 0) > 0);

/** Start and end pictures, swapped every second like a short animation. */
export function ExercisePicture({ id }: { id: string }) {
  const [f, setF] = useState<0 | 1>(0);
  useEffect(() => {
    const t = window.setInterval(() => setF((x) => (x ? 0 : 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const a = exImage(id, 0);
  if (!a) return null;
  return (
    <div className="ex-picture">
      <img src={a} alt="" style={{ opacity: f ? 0 : 1 }} />
      <img src={exImage(id, 1)!} alt="" style={{ opacity: f ? 1 : 0 }} />
    </div>
  );
}

export function ExerciseDetail({ exercise }: { exercise: Exercise }) {
  const { history, records, uid, sides, isShared, lastGym } = useData();
  // Not shared between both gyms: charts and records per gym. Starts on the gym you used it at last.
  const separate = !isShared(exercise.id);
  const [gym, setGym] = useState<Gym>(() => {
    const last = (history ?? []).find((w) => w.exercises.some((e) => e.exerciseId === exercise.id));
    return last ? gymOf(last) : lastGym.gym;
  });
  const twoSided = sides.includes(exercise.id);
  const nav = useNav();
  const [tab, setTab] = useState<Tab>('summary');
  const bodyweight = exercise.equipment === 'Bodyweight';
  const [metric, setMetric] = useState<Metric>(bodyweight ? 'reps' : 'heaviest');
  const info = howTo(exercise.id);

  const sessions = useMemo(
    () =>
      (history ?? [])
        .filter((w) => !separate || gymOf(w) === gym)
        .map((w) => ({ w, sets: w.exercises.filter((e) => e.exerciseId === exercise.id).flatMap((e) => e.sets) }))
        .filter((x) => x.sets.length > 0),
    [history, exercise.id, separate, gym],
  );

  const value = (sets: WSet[], m: Metric) => {
    const ws = working(sets);
    if (!ws.length) return null;
    const kg = (s: WSet) => s.kg ?? 0;
    if (m === 'heaviest') return Math.max(...ws.map(kg));
    if (m === 'e1rm') return Math.round(Math.max(...ws.map((s) => e1rm(kg(s), s.reps!))) * 10) / 10;
    if (m === 'bestSet') return Math.max(...ws.map((s) => kg(s) * s.reps!));
    if (m === 'volume') return ws.reduce((a, s) => a + kg(s) * s.reps!, 0);
    return Math.max(...ws.map((s) => s.reps!));
  };

  const all = sessions.flatMap((x) => working(x.sets));
  const best = (fn: (s: WSet) => number) => all.reduce<WSet | null>((b, s) => (!b || fn(s) > fn(b) ? s : b), null);
  const heaviest = best((s) => s.kg ?? 0);
  const top1rm = best((s) => e1rm(s.kg ?? 0, s.reps ?? 0));
  const bestSet = best((s) => (s.kg ?? 0) * (s.reps ?? 0));
  const bestSession = Math.max(0, ...sessions.map((x) => value(x.sets, 'volume') ?? 0));

  // Best weight for each rep count.
  const byReps = new Map<number, number>();
  for (const s of all) byReps.set(s.reps!, Math.max(byReps.get(s.reps!) ?? 0, s.kg ?? 0));
  const setRecords = [...byReps].sort((a, b) => a[0] - b[0]);

  const [, , unit] = METRICS.find((m) => m[0] === metric)!;
  const points = sessions
    .map((x) => ({ x: x.w.startedAt, y: value(x.sets, metric), label: shortDate(x.w.startedAt) }))
    .filter((p): p is { x: number; y: number; label: string } => p.y !== null);
  const options = METRICS.filter(([m]) => !bodyweight || m === 'reps').map(([m, l]) => [m, l] as [Metric, string]);

  return (
    <>
      <ScreenHeader title={exercise.name} />
      <div className="tabs">
        {(
          [
            ['summary', 'Summary'],
            ['history', 'History'],
            ['howto', 'How to'],
          ] as [Tab, string][]
        ).map(([t, l]) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {l}
          </button>
        ))}
      </div>

      {separate && tab !== 'howto' && (
        <div className="gym-switch gym-tabs">
          <Pills value={gym} onChange={setGym} options={GYMS} />
          <span className="muted small">Not shared between gyms, so each gym has its own numbers.</span>
        </div>
      )}

      {tab === 'summary' && (
        <>
          <ExercisePicture id={exercise.id} />
          <div>
            <h2 className="feed-title">{exercise.name}</h2>
          </div>
          <MuscleMap id={exercise.id} group={exercise.muscle} />
          <label className="switch-row">
            <span>
              Single side (Left / Right)
              <span className="muted small"> · each set is a left and a right</span>
            </span>
            <input type="checkbox" checked={twoSided} onChange={(e) => setSidesFor(uid, exercise.id, e.target.checked)} />
          </label>
          <label className="switch-row">
            <span>
              Shared between both gyms
              <span className="muted small"> · same machine, one history</span>
            </span>
            <input type="checkbox" checked={!separate} onChange={(e) => setSharedFor(uid, exercise.id, e.target.checked)} />
          </label>
          {sessions.length === 0 ? (
            <p className="muted">You haven't logged this exercise yet. Your chart and records appear after the first workout.</p>
          ) : (
            <>
              <LineChart points={points} unit={unit} />
              <div className="pill-scroll">
                <Pills value={metric} onChange={setMetric} options={options} />
              </div>

              <h3 className="section-title">Personal Records</h3>
              <div className="record-list">
                <p className="muted small">
                  <Trophy /> All time
                </p>
                {!bodyweight && (
                  <>
                    <Row k="Heaviest Weight" v={heaviest && `${fmtKg(heaviest.kg ?? 0)}kg`} />
                    <Row k="Best 1RM" v={top1rm && `${fmtKg(e1rm(top1rm.kg ?? 0, top1rm.reps ?? 0))}kg`} />
                    <Row k="Best Set Volume" v={bestSet && `${fmtKg(bestSet.kg ?? 0)}kg x ${bestSet.reps}`} />
                    <Row k="Best Session Volume" v={`${num(bestSession)}kg`} />
                  </>
                )}
                <Row k="Most Reps" v={`${Math.max(0, ...all.map((s) => s.reps ?? 0))}`} />
              </div>

              {!bodyweight && (
                <>
                  <h3 className="section-title">Set Records</h3>
                  <div className="set-table head">
                    <span>Reps</span>
                    <span>Personal Best</span>
                  </div>
                  {setRecords.map(([r, kg]) => (
                    <div key={r} className="set-table">
                      <span>{r}</span>
                      <span>{fmtKg(kg)}kg</span>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </>
      )}

      {tab === 'history' && (
        <>
          {sessions.length === 0 && <p className="muted pad">No sessions yet.</p>}
          {sessions.map(({ w, sets }) => {
            let n = 0;
            return (
              <section key={w.id} className="ex-block" onClick={() => nav.push({ kind: 'workout', id: w.id! })}>
                <div>
                  <b>{w.name}</b>
                  <span className="muted small block">{fullDate(w.startedAt)}</span>
                </div>
                <div className="set-table head">
                  <span>SET</span>
                  <span>WEIGHT &amp; REPS</span>
                </div>
                {sets.map((s) => {
                  if (s.kind !== 'warmup' && s.side !== 'R') n += 1;
                  const prs = records.bySet.get(s.id);
                  return (
                    <div key={s.id} className="set-table">
                      <span className={`kind-text ${s.kind}`}>{s.kind === 'normal' ? n : s.kind[0].toUpperCase()}
                    <SideTag side={s.side} />
                  </span>
                      <span>
                        {fmtKg(s.kg ?? 0)} kg x {s.reps ?? 0}
                        {prs && (
                          <span className="pr-badges">
                            {prs.map((p) => (
                              <span key={p}>
                                <Trophy /> {p}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </section>
            );
          })}
        </>
      )}

      {tab === 'howto' && (
        <>
          <ExercisePicture id={exercise.id} />
          <h2 className="feed-title">{exercise.name}</h2>
          <MuscleMap id={exercise.id} group={exercise.muscle} />
          {info ? (
            <>
              <ol className="steps">
                {info.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <p className="muted small">
                Works: {[...info.primary, ...info.secondary].join(', ')}. Drawings: Everkinetic (CC BY-SA 4.0). Steps: Free Exercise DB (public domain).
              </p>
            </>
          ) : (
            <p className="muted">No instructions for this exercise yet.</p>
          )}
        </>
      )}
    </>
  );
}

function Row({ k, v }: { k: string; v: string | null | false | undefined }) {
  return (
    <div className="record-row">
      <span>{k}</span>
      <b className="accent">{v || '–'}</b>
    </div>
  );
}

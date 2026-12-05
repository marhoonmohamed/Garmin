import { doneSets, fmtKg, volume } from '../lib/data';
import { fullDate, muscleSplit, num, shortDuration } from '../lib/stats';
import { useData } from './dataContext';
import { Trophy } from './icons';
import { useNav } from './nav';
import { Avatar, ExThumb, MoreMenu, ScreenHeader } from './ui';
import { StatLine, workoutMenu } from './WorkoutCard';
import { GymTag, SideTag } from './shared';
import { gymOf } from '../lib/gyms';

export function WorkoutDetail({ id }: { id: string }) {
  const { history, name, uid, records, muscleOf, exerciseById } = useData();
  const nav = useNav();
  const w = history?.find((x) => x.id === id);
  if (!w) return <ScreenHeader title="Workout Detail" />;
  const split = muscleSplit([w], muscleOf);
  return (
    <>
      <ScreenHeader title="Workout Detail" right={<MoreMenu items={workoutMenu(w, uid, nav)} />} />
      <div className="who">
        <Avatar name={name} />
        <div>
          <b>{name}</b>
          <span className="muted small">
            {fullDate(w.startedAt)} · <GymTag gym={gymOf(w)} />
          </span>
        </div>
      </div>
      <h2 className="feed-title">{w.name}</h2>
      <StatLine
        items={[
          ['Time', shortDuration((w.endedAt ?? w.startedAt) - w.startedAt)],
          ['Volume', `${num(volume(w))} kg`],
          ['Sets', doneSets(w)],
        ]}
      />
      <StatLine
        items={[
          ['Records', <><Trophy /> {records.byWorkout.get(id) ?? 0}</>],
          ...(w.avgHr ? [['Avg Heart Rate', `${w.avgHr} bpm`] as [string, string]] : []),
          ...(w.maxHr ? [['Max', `${w.maxHr} bpm`] as [string, string]] : []),
          ...(w.kcal ? [['Calories', `${w.kcal} kcal`] as [string, string]] : []),
        ]}
      />
      {w.notes && <p className="muted">{w.notes}</p>}

      <h3 className="section-title">Muscle Split</h3>
      {split.map((m) => (
        <div key={m.group} className="split-row">
          <span>{m.group}</span>
          <div>
            <div className="split-bar" style={{ width: `${m.pct}%` }} />
            <span className="muted small">{m.pct}%</span>
          </div>
        </div>
      ))}

      <h3 className="section-title">Workout</h3>
      {w.exercises.map((e) => {
        const ex = exerciseById.get(e.exerciseId);
        let n = 0;
        return (
          <section key={e.id} className="ex-block">
            <div className="ex-name" onClick={() => ex && nav.push({ kind: 'exercise', exercise: ex })}>
              <ExThumb id={e.exerciseId} muscle={muscleOf.get(e.exerciseId)} />
              <span>{e.name}</span>
            </div>
            {e.note && <p className="muted small">{e.note}</p>}
            <div className="set-table head">
              <span>SET</span>
              <span>WEIGHT &amp; REPS</span>
            </div>
            {e.sets.map((s) => {
              if (s.kind !== 'warmup' && s.side !== 'R') n += 1;
              const prs = records.bySet.get(s.id);
              return (
                <div key={s.id} className="set-table">
                  <span className={`kind-text ${s.kind}`}>{s.kind === 'normal' ? n : s.kind[0].toUpperCase()}
                    <SideTag side={s.side} />
                  </span>
                  <span>
                    {fmtKg(s.kg ?? 0)} kg x {s.reps ?? 0}
                    {s.rpe ? <span className="muted"> @ {s.rpe} RPE</span> : null}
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
  );
}

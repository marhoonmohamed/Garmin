import { useEffect, useMemo, useRef, useState } from 'react';
import { doneSets, saveRoutine, uid4, volume } from '../lib/data';
import { celebrate } from '../lib/feedback';
import { computeRecords, num, prLabel, shortDuration, weekStreak } from '../lib/stats';
import { pairCount, plain } from '../lib/sides';
import type { Routine, Workout } from '../lib/types';
import { useData } from './dataContext';
import { IconBack, IconCalendar, IconList, IconTrash, Trophy } from './icons';
import { Sheet, ask as askSheet } from './ask';

const toLocalInput = (t: number) => {
  const d = new Date(t);
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
};

/** "Save Workout" page shown after Finish. */
export function SaveWorkout({
  w,
  onBack,
  onSave,
  onDiscard,
}: {
  w: Workout;
  onBack: () => void;
  onSave: (w: Workout, updateRoutine: boolean) => void;
  onDiscard: () => void;
}) {
  const { routines } = useData();
  const [name, setName] = useState(w.name);
  const [notes, setNotes] = useState(w.notes);
  const [start, setStart] = useState(w.startedAt);
  const [ask, setAsk] = useState<string | null>(null);
  const duration = Date.now() - w.startedAt;
  const routine = routines?.find((r) => r.id === w.routineId);
  const save = (upd: boolean) => onSave({ ...w, name: name.trim(), notes, startedAt: start, endedAt: start + duration }, upd);
  return (
    <div className="sheet">
      <div className="sheet-head">
        <button className="round-btn" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <b className="screen-title">Save Workout</b>
        <button
          className="finish-btn"
          disabled={!name.trim()}
          onClick={() => {
            const change = routine && routineChanges(routine, w);
            if (change) setAsk(change);
            else save(false);
          }}
        >
          Save
        </button>
      </div>
      <div className="sheet-body">
        <div className="save-title">
          <input value={name} placeholder="Workout title" onChange={(e) => setName(e.target.value)} />
          {name && (
            <button className="clear-btn" aria-label="Clear title" onClick={() => setName('')}>
              ✕
            </button>
          )}
        </div>
        <textarea className="save-notes" placeholder="How did your workout go?" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="stat-line save-stats">
          <div>
            <span>Duration</span>
            <b className="accent">{shortDuration(duration)}</b>
          </div>
          <div>
            <span>Volume</span>
            <b>{num(volume(w))} kg</b>
          </div>
          <div>
            <span>Sets</span>
            <b>{doneSets(w)}</b>
          </div>
        </div>
        <label className="save-row">
          <IconCalendar />
          <span className="grow">Date</span>
          <input type="datetime-local" value={toLocalInput(start)} max={toLocalInput(Date.now())} onChange={(e) => e.target.value && setStart(new Date(e.target.value).getTime())} />
        </label>
        <button className="discard-link" onClick={() => askSheet({ title: 'Discard workout?', message: 'Nothing from this workout will be saved.', ok: 'Discard Workout', danger: true }).then((y) => y && onDiscard())}>
          <IconTrash size={18} /> Discard Workout
        </button>
      </div>
      {ask && routine && (
        <Sheet className="ask-sheet" onClose={() => setAsk(null)}>
            <IconList size={56} />
            <h2>Update “{routine.name}”</h2>
            <p>{ask}</p>
            <button className="wide" onClick={() => save(true)}>
              Update Routine
            </button>
            <button className="wide secondary" onClick={() => save(false)}>
              Keep Original Routine
            </button>
        </Sheet>
      )}
    </div>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Describes how the finished workout differs from its routine, or null if it matches. */
export function routineChanges(r: Routine, w: Workout): string | null {
  // Left/right pairs count as one set, like in the routine.
  const done = w.exercises.map((e) => ({ ...e, sets: plain(e.sets.filter((s) => s.done)) })).filter((e) => e.sets.length);
  const inRoutine = new Set(r.exercises.map((e) => e.exerciseId));
  const inWorkout = new Set(done.map((e) => e.exerciseId));
  const added = [...inWorkout].filter((id) => !inRoutine.has(id)).length;
  const removed = [...inRoutine].filter((id) => !inWorkout.has(id)).length;
  const count = (list: { exerciseId: string; sets: unknown[] }[], id: string) =>
    list.filter((e) => e.exerciseId === id).reduce((a, e) => a + e.sets.length, 0);
  let addedSets = 0;
  let removedSets = 0;
  for (const id of inWorkout)
    if (inRoutine.has(id)) {
      const d = count(done, id) - count(r.exercises, id);
      if (d > 0) addedSets += d;
      else removedSets -= d;
    }
  const parts = [
    added && `added ${plural(added, 'exercise')}`,
    removed && `removed ${plural(removed, 'exercise')}`,
    addedSets && `added ${plural(addedSets, 'set')}`,
    removedSets && `removed ${plural(removedSets, 'set')}`,
  ].filter(Boolean) as string[];
  if (!parts.length) return null;
  const last = parts.pop()!;
  return `You ${parts.length ? `${parts.join(', ')} and ${last}` : last}.`;
}

/** Copies the finished sets into the routine as its new targets. */
export function updateRoutineFrom(uid: string, r: Routine, w: Workout) {
  const exercises = w.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
    .filter((e) => e.sets.length)
    .map((e) => ({
      id: uid4(),
      exerciseId: e.exerciseId,
      name: e.name,
      note: r.exercises.find((x) => x.exerciseId === e.exerciseId)?.note,
      restSeconds: e.restSeconds,
      sets: plain(e.sets).map((s) => ({ kind: s.kind, kg: s.kg, reps: s.reps })),
    }));
  return saveRoutine(uid, { ...r, exercises });
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** "Nice work!" screen with swipeable cards and confetti. */
export function Celebration({ w, onDone }: { w: Workout; onDone: () => void }) {
  const { history, exercises, isShared } = useData();
  const all = useMemo(() => [w, ...(history ?? []).filter((h) => h.startedAt !== w.startedAt)], []); // eslint-disable-line
  const count = all.length;
  const streak = weekStreak(all);
  // Counted the same way as the feed and the workout page, session records included.
  const bySet = useMemo(
    () => computeRecords(all, new Set(exercises.filter((e) => e.equipment === 'Bodyweight').map((e) => e.id)), isShared).bySet,
    [], // eslint-disable-line
  );
  const prs = w.exercises.flatMap((e) => e.sets.flatMap((s) => (bySet.has(s.id) ? [{ name: e.name, s, prs: bySet.get(s.id)! }] : [])));
  const [page, setPage] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    celebrate();
  }, []);

  const cards = [
    <div className="share-card streak" key="streak">
      <div className="big-emoji">🔥</div>
      <div className="big-num">{streak}</div>
      <h2>Week Streak</h2>
      <p>
        You've kept up your workouts for {streak} week{streak === 1 ? '' : 's'} running!
      </p>
    </div>,
    <div className="share-card" key="sum">
      <h2>{w.name}</h2>
      <p className="muted">{new Date(w.startedAt).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p>
      <div className="card-stats">
        <div>
          <span>Duration</span>
          <b>{shortDuration((w.endedAt ?? Date.now()) - w.startedAt)}</b>
        </div>
        <div>
          <span>Volume</span>
          <b>{num(volume(w))} kg</b>
        </div>
        <div>
          <span>Sets</span>
          <b>{doneSets(w)}</b>
        </div>
        <div>
          <span>Records</span>
          <b>
            <Trophy /> {prs.reduce((a, p) => a + p.prs.length, 0)}
          </b>
        </div>
      </div>
      <ul className="card-list">
        {w.exercises
          .filter((e) => e.sets.some((s) => s.done))
          .slice(0, 6)
          .map((e) => (
            <li key={e.id}>
              {pairCount(e.sets.filter((s) => s.done))} × {e.name}
              {e.sides ? ' (each side)' : ''}
            </li>
          ))}
      </ul>
    </div>,
    ...(prs.length
      ? [
          <div className="share-card" key="prs">
            <div className="big-emoji">🏆</div>
            <h2>
              {prs.length} new record{prs.length === 1 ? '' : 's'}
            </h2>
            <ul className="card-list">
              {prs.slice(0, 6).map(({ name, s, prs: got }) => (
                <li key={s.id}>
                  <b>{name}</b>
                  <span className="gold">
                    {s.kg} kg × {s.reps} · {got.map(prLabel).join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>,
        ]
      : []),
  ];

  return (
    <div className="celebrate">
      <Confetti />
      <h1>Nice work!</h1>
      <p>This is your {ordinal(count)} workout</p>
      <div
        className="card-track"
        ref={track}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {cards}
      </div>
      <div className="dots">
        {cards.map((_, i) => (
          <span key={i} className={i === page ? 'on' : ''} />
        ))}
      </div>
      <button className="wide done-btn" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 45 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.5,
        dur: 2.5 + Math.random() * 2,
        color: ['#2f8cff', '#34c759', '#ffcc00', '#ff3b30', '#0a1fd6'][i % 5],
        rot: Math.random() * 360,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.rot}deg)` }} />
      ))}
    </div>
  );
}

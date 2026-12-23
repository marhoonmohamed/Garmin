import { useEffect, useState } from 'react';
import { doneSets, e1rm, finishWorkout, fmtKg, formatDuration, previousSets, setSharedFor, setSidesFor, uid4, volume } from '../lib/data';
import { liveRecords, num, setOnly } from '../lib/stats';
import { suggestNext, suggestText } from '../lib/suggest';
import { plain, prevMatches, sideLabel, withSides } from '../lib/sides';
import { GYMS, gymName, gymOf, historyAt, type Gym } from '../lib/gyms';
import { celebrate } from '../lib/feedback';
import type { Exercise, WExercise, WSet, Workout } from '../lib/types';
import { useData } from './dataContext';
import { ExercisePicker } from './ExercisePicker';
import { Celebration, SaveWorkout, updateRoutineFrom } from './FinishFlow';
import { IconCheck, IconChevron, IconClock, IconDown, IconLift, IconMoreV, IconNote, IconPin, IconPlus, IconSearch, IconSwap, IconTrash, IconUp, IconReorder, Trophy } from './icons';
import { useNav } from './nav';
import { RestTimer, type Rest } from './RestTimer';
import { DEFAULT_REST, GymTag, SideTag, KIND_LABEL, NumInput, SetKindSheet, type SetMenuState, REST_CHOICES, newSet, restLabel } from './shared';
import { ExThumb, MoreMenu } from './ui';
import { ReorderSheet } from './Reorder';
import { SwipeRow } from './SwipeRow';
import { TapHaptic } from './TapHaptic';
import { ask } from './ask';

const RPE_KEY = 'liftlog.rpe';

/**
 * The live workout. Always mounted (so the rest timer keeps running); shows the full
 * logger when `visible`, otherwise a "workout in progress" bar above the tabs.
 */
export function ActiveWorkout({
  w,
  update,
  visible,
  onOpen,
}: {
  w: Workout | null | undefined;
  update: (w: Workout | null) => void;
  visible: boolean;
  onOpen: () => void;
}) {
  const { uid, history, exercises, muscleOf, exerciseById, routines, sides, isShared } = useData();
  const nav = useNav();
  const [picking, setPicking] = useState<'add' | string | null>(null); // string = id to replace
  const [rest, setRest] = useState<Rest | null>(null);
  const [settings, setSettings] = useState(false);
  const [rpeOn, setRpeOn] = useState(() => localStorage.getItem(RPE_KEY) === '1');
  const [saving, setSaving] = useState(false);
  const [celebrating, setCelebrating] = useState<Workout | null>(null);
  const [setMenu, setSetMenu] = useState<SetMenuState | null>(null);
  const [notesOpen, setNotesOpen] = useState<Record<string, boolean>>({});
  const [reordering, setReordering] = useState(false);
  const [, tick] = useState(0);
  const [toast, setToast] = useState<{ exerciseId: string; name: string; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!w) return;
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [w]);

  if (celebrating) return <Celebration w={celebrating} onDone={() => setCelebrating(null)} />;
  if (!w) return null;
  const restBar = rest && <RestTimer rest={rest} onChange={setRest} />;

  if (!visible)
    return (
      <>
        <button className="resume-bar" onClick={onOpen}>
          <span className="pulse" />
          <span>
            <b>{w.name}</b>
            <span className="muted small">
              {' '}
              · {formatDuration(Date.now() - w.startedAt)}
              {w.source === 'watch' ? ' · on your watch' : ''}
            </span>
          </span>
          <span className="accent">Open</span>
        </button>
        <div className="lifted">{restBar}</div>
      </>
    );

  const setEx = (exId: string, fn: (e: WExercise) => WExercise | null) =>
    update({ ...w, exercises: w.exercises.map((e) => (e.id === exId ? fn(e) : e)).filter((e): e is WExercise => !!e) });
  const setSet = (exId: string, setId: string, patch: Partial<WSet>) =>
    setEx(exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));
  const move = (i: number, by: number) => {
    const list = [...w.exercises];
    const [x] = list.splice(i, 1);
    list.splice(i + by, 0, x);
    update({ ...w, exercises: list });
  };
  const fromLibrary = (ex: Exercise): WExercise => {
    const prev = plain(previousSets(historyAt(history, gymOf(w), isShared(ex.id)), ex.id));
    const sets = prev.length ? prev.map((p) => ({ ...newSet(p), kind: p.kind })) : [newSet()];
    const e: WExercise = { id: uid4(), exerciseId: ex.id, name: ex.name, note: '', restSeconds: 0, sets };
    return sides.includes(ex.id) ? withSides(e, true) : e;
  };
  const onPick = (picked: Exercise[]) => {
    if (picking === 'add') update({ ...w, exercises: [...w.exercises, ...picked.map(fromLibrary)] });
    else if (picking) setEx(picking, (old) => ({ ...fromLibrary(picked[0]), id: old.id, restSeconds: old.restSeconds, note: old.note }));
    setPicking(null);
  };
  const finish = async () => {
    if (doneSets(w) === 0) {
      await ask({ title: 'No sets done', message: 'Tick ✓ at least one set before finishing, or use Discard Workout.', ok: 'OK', cancel: null });
      return;
    }
    if (
      w.exercises.some((e) => e.sets.some((s) => !s.done)) &&
      !(await ask({ title: 'Finish workout?', message: 'Some sets are not ticked. Unticked sets are not saved.', ok: 'Finish Workout' }))
    )
      return;
    setSaving(true);
  };

  return (
    <div className="logger">
      <header className="logger-head">
        <button className="round-btn" aria-label="Minimise" onClick={() => nav.setTab('home')}>
          <IconChevron />
        </button>
        <span className="logger-title">Log Workout</span>
        <button
          className="round-btn"
          aria-label="Rest timer"
          onClick={() => setRest(rest ? null : { endsAt: Date.now() + 90000, total: 90 })}
        >
          <IconClock />
        </button>
        <button className="finish-btn" onClick={finish}>
          Finish
        </button>
      </header>
      <div className="stat-line logger-stats">
        <div>
          <span>Duration</span>
          <b className="accent">{formatDuration(Date.now() - w.startedAt)}</b>
        </div>
        <div>
          <span>Volume</span>
          <b>{num(volume(w))} kg</b>
        </div>
        <div>
          <span>Sets</span>
          <b>{doneSets(w)}</b>
        </div>
        <label className="chip gym-chip">
          <GymTag gym={gymOf(w)} />
          <select value={gymOf(w)} onChange={(e) => update({ ...w, gym: e.target.value as Gym })}>
            {GYMS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {w.source === 'watch' && <p className="watch-note">Started on your watch. Changes here sync both ways.</p>}

      {w.exercises.map((ex, i) => {
        const lib = exerciseById.get(ex.exerciseId);
        // Exercises kept per gym only look at workouts from this gym.
        const shared = isShared(ex.exerciseId);
        const hist = historyAt(history, gymOf(w), shared);
        const prev = prevMatches(ex.sets, previousSets(hist, ex.exerciseId));
        const tip = suggestNext(hist, ex.exerciseId, lib?.equipment);
        const openExercise = () => lib && nav.push({ kind: 'exercise', exercise: lib });
        let n = 0;
        return (
          <section key={ex.id} className="ex-block">
            <div className="ex-head">
              <div className="ex-name" onClick={openExercise}>
                <ExThumb id={ex.exerciseId} muscle={muscleOf.get(ex.exerciseId)} />
              </div>
              <div className="ex-title">
                <div className="ex-name" onClick={openExercise}>
                  {ex.name}
                </div>
                <div className="chips">
                  <label className="chip">
                    <IconClock size={16} /> Rest: {ex.restSeconds ? restLabel(ex.restSeconds) : '2min'}
                    <select value={ex.restSeconds} onChange={(e) => setEx(ex.id, (x) => ({ ...x, restSeconds: Number(e.target.value) }))}>
                      {REST_CHOICES.map((r) => (
                        <option key={r} value={r}>
                          {restLabel(r)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="chip" onClick={() => setNotesOpen({ ...notesOpen, [ex.id]: !notesOpen[ex.id] })}>
                    <IconNote size={16} /> Note
                  </button>
                </div>
              </div>
              <MoreMenu
                title={ex.name}
                vertical={<IconMoreV />}
                items={[
                  { label: 'Reorder Exercises', icon: <IconReorder />, onClick: () => setReordering(true) },
                  { label: 'Replace Exercise', icon: <IconSearch />, onClick: () => setPicking(ex.id) },
                  {
                    label: ex.sides ? 'Single Side: On (tap for both sides)' : 'Single Side (Left / Right)',
                    icon: <IconSwap />,
                    onClick: () => {
                      setSidesFor(uid, ex.exerciseId, !ex.sides).catch(console.error);
                      setEx(ex.id, (x) => withSides(x, !x.sides));
                    },
                  },
                  {
                    label: shared ? 'Keep numbers per gym' : 'Share between both gyms',
                    icon: <IconPin />,
                    onClick: () => setSharedFor(uid, ex.exerciseId, !shared).catch(console.error),
                  },
                  { label: 'Remove Exercise', icon: <IconTrash />, danger: true, onClick: () => setEx(ex.id, () => null) },
                ]}
              />
            </div>
            {tip && ex.sets.some((s) => !s.done) && (
              <button
                className={`tip ${tip.up ? 'up' : ''}`}
                onClick={() =>
                  // Fill the unticked sets at last time's top weight (lighter back-off sets stay as they are).
                  setEx(ex.id, (x) => ({
                    ...x,
                    sets: x.sets.map((y) =>
                      y.done || y.kind === 'warmup' || (y.kg != null && Math.abs(y.kg - tip.from) > 0.01) ? y : { ...y, kg: tip.kg, reps: tip.reps },
                    ),
                  }))
                }
              >
                {tip.up ? 'Go up: ' : 'Try '}
                <b>{suggestText(tip)}</b> <span className="muted">· tap to fill</span>
              </button>
            )}
            {(notesOpen[ex.id] || ex.note) && (
              <input className="note-input" placeholder="Add a note" value={ex.note} onChange={(e) => setEx(ex.id, (x) => ({ ...x, note: e.target.value }))} />
            )}
            <div className={`log-grid head ${rpeOn ? 'rpe' : ''}`}>
              <span>SET</span>
              <span>PREVIOUS</span>
              <span className="kg-head">
                <IconLift size={15} /> KG
              </span>
              <span>REPS</span>
              {rpeOn && <span>RPE</span>}
              <span>
                <IconCheck size={18} />
              </span>
            </div>
            {ex.sets.map((s, j) => {
              // A Right shares its Left's number (unless that Left was deleted).
              if (s.kind !== 'warmup' && !(s.side === 'R' && ex.sets[j - 1]?.side === 'L')) n += 1;
              const p = prev[j];
              const label = `${KIND_LABEL[s.kind] || n}${sideLabel(s)}`;
              const remove = () => setEx(ex.id, (x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) }));
              return (
                <SwipeRow key={s.id} onDelete={remove}>
                  <div className={`log-grid ${rpeOn ? 'rpe' : ''} ${s.done ? 'done' : ''}`}>
                    <button
                      className={`kind ${s.kind}`}
                      onClick={() =>
                        setSetMenu({
                          title: `Set ${label}`,
                          kind: s.kind,
                          pick: (k) => setSet(ex.id, s.id, { kind: k }),
                          remove,
                        })
                      }
                    >
                      {s.done && setOnly(s.prs).length ? (
                        <Trophy />
                      ) : (
                        <>
                          {KIND_LABEL[s.kind] || n}
                          <SideTag side={s.side} />
                        </>
                      )}
                    </button>
                    <button className="prev" disabled={!p} onClick={() => p && setSet(ex.id, s.id, { kg: p.kg, reps: p.reps })}>
                      {p ? `${fmtKg(p.kg ?? 0)}kg x ${p.reps ?? 0}` : '–'}
                    </button>
                    <NumInput value={s.kg} placeholder={p?.kg} decimal onChange={(v) => setSet(ex.id, s.id, { kg: v })} />
                    <NumInput value={s.reps} placeholder={p?.reps} onChange={(v) => setSet(ex.id, s.id, { reps: v })} />
                    {rpeOn && (
                      <select className="rpe" value={s.rpe ?? ''} onChange={(e) => setSet(ex.id, s.id, { rpe: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">–</option>
                        {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      className={`tick ${s.done ? 'on' : ''}`}
                      onClick={(e) => {
                        const done = !s.done;
                        if (!done) e.preventDefault(); // un-ticking: no vibration
                        const patch: Partial<WSet> = { done, prs: undefined };
                        if (done && s.kg == null && p) patch.kg = p.kg;
                        if (done && s.reps == null && p) patch.reps = p.reps;
                        if (done) {
                          // Record check against every earlier workout and the sets already ticked today.
                          const set = { ...s, kg: patch.kg ?? s.kg, reps: patch.reps ?? s.reps };
                          const bw = exerciseById.get(ex.exerciseId)?.equipment === 'Bodyweight';
                          const { prs, text } = liveRecords(hist, w, ex.exerciseId, set, bw);
                          if (prs.length) {
                            patch.prs = prs;
                            setToast({ exerciseId: ex.exerciseId, name: ex.name, text });
                            celebrate();
                          } else navigator.vibrate?.(30);
                        }
                        // Ticking also marks "still here" for the inactivity check.
                        const now = Date.now();
                        update({
                          ...w,
                          ...(done ? { lastSetAt: now, aliveAt: now } : {}),
                          exercises: w.exercises.map((e) =>
                            e.id === ex.id ? { ...e, sets: e.sets.map((y) => (y.id === s.id ? { ...y, ...patch } : y)) } : e,
                          ),
                        });
                        // Left side done: go straight to the right side, rest after it.
                        const nextIsRight = s.side === 'L' && ex.sets[j + 1]?.side === 'R' && !ex.sets[j + 1].done;
                        if (done && !nextIsRight) {
                          const secs = ex.restSeconds > 0 ? ex.restSeconds : DEFAULT_REST;
                          setRest({ endsAt: Date.now() + secs * 1000, total: secs });
                        }
                      }}
                    >
                      <IconCheck size={20} />
                      <TapHaptic />
                    </button>
                  </div>
                </SwipeRow>
              );
            })}
            <div className="row">
              <button
                className="ghost-btn"
                onClick={() =>
                  setEx(ex.id, (x) => {
                    const last = x.sets.at(-1);
                    const add = newSet(last);
                    // Left/right: add a whole pair.
                    return { ...x, sets: [...x.sets, ...(x.sides ? [{ ...add, side: 'L' as const }, { ...newSet(last), side: 'R' as const }] : [add])] };
                  })
                }
              >
                <IconPlus size={18} /> Add Set
              </button>
            </div>
          </section>
        );
      })}

      <button className="wide" onClick={() => setPicking('add')}>
        <IconPlus size={18} /> Add Exercise
      </button>
      <textarea className="notes-box" placeholder="Workout notes" value={w.notes} onChange={(e) => update({ ...w, notes: e.target.value })} />
      <div className="row">
        <button className="ghost-btn" onClick={() => setSettings(!settings)}>
          Settings
        </button>
        <button className="ghost-btn danger" onClick={() => ask({ title: 'Discard workout?', message: 'Nothing from this workout will be saved.', ok: 'Discard Workout', danger: true }).then((y) => y && (setRest(null), update(null)))}>
          Discard Workout
        </button>
      </div>
      {settings && (
        <div className="settings-list">
          <label>
            Workout name
            <input value={w.name} onChange={(e) => update({ ...w, name: e.target.value })} />
          </label>
          <label className="toggle-row">
            <span>
              RPE Tracking
              <span className="muted small"> · rate how hard each set felt (6–10)</span>
            </span>
            <input
              type="checkbox"
              checked={rpeOn}
              onChange={(e) => {
                setRpeOn(e.target.checked);
                localStorage.setItem(RPE_KEY, e.target.checked ? '1' : '0');
              }}
            />
          </label>
          <p className="muted small">Tip: tap a set number to make it a warm-up, drop or failure set. Swipe a set left to delete it.</p>
        </div>
      )}

      {picking && (
        <ExercisePicker
          exercises={exercises}
          multi={picking === 'add'}
          title={picking === 'add' ? 'Add Exercise' : 'Replace Exercise'}
          replacing={picking === 'add' ? undefined : w.exercises.find((e) => e.id === picking)?.exerciseId}
          onPick={onPick}
          onClose={() => setPicking(null)}
        />
      )}
      {toast && (
        <div className="pr-toast" onClick={() => setToast(null)}>
          <ExThumb id={toast.exerciseId} />
          <div>
            <b>{toast.name}</b>
            <span>
              <Trophy /> {toast.text}
            </span>
          </div>
        </div>
      )}
      {saving && (
        <SaveWorkout
          w={w}
          onBack={() => setSaving(false)}
          onDiscard={() => {
            setSaving(false);
            setRest(null);
            update(null);
          }}
          onSave={(final, updRoutine) => {
            const done = finishWorkout(uid, final, w, history);
            const r = routines?.find((x) => x.id === final.routineId);
            if (updRoutine && r) updateRoutineFrom(uid, r, final).catch(console.error);
            setSaving(false);
            setRest(null);
            update(null);
            setCelebrating(done);
          }}
        />
      )}
      {reordering && (
        <ReorderSheet
          items={w.exercises}
          onDone={(list) => {
            update({ ...w, exercises: list });
            setReordering(false);
          }}
        />
      )}
      {setMenu && <SetKindSheet menu={setMenu} onClose={() => setSetMenu(null)} />}
      {restBar}
    </div>
  );
}

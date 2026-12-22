import { useState } from 'react';
import { saveRoutine, setSharedFor, setSidesFor, uid4 } from '../lib/data';
import { gymOf, routineGymLabel, routineGymValue } from '../lib/gyms';
import type { Exercise, RExercise, RSet, Routine } from '../lib/types';
import { useData } from './dataContext';
import { ExercisePicker } from './ExercisePicker';
import { IconSwap, IconClock, IconLift, IconDown, IconMoreV, IconNote, IconPlus, IconSearch, IconTrash, IconUp, IconReorder } from './icons';
import { KIND_LABEL, NumInput, SetKindSheet, type SetMenuState, REST_CHOICES, GymTag, ShareTick, SideTag, restLabel } from './shared';
import { sidesByPosition } from '../lib/sides';
import { ExThumb, MoreMenu } from './ui';
import { ReorderSheet } from './Reorder';
import { SwipeRow } from './SwipeRow';
import { ask } from './ask';

/** Full-screen editor for a new or existing routine. */
export function RoutineEditor({
  routine,
  onClose,
  title,
  onSave,
  when: startWhen,
}: {
  routine: Routine;
  onClose: () => void;
  title?: string;
  onSave?: (r: Routine, when?: number) => Promise<unknown>;
  /** Logging a past workout: its start time (ms), editable here. */
  when?: number;
}) {
  const [when, setWhen] = useState(startWhen);
  const { uid, exercises, muscleOf, isShared, sides } = useData();
  const [r, setR] = useState<Routine>(routine);
  // "Shared between both gyms" ticks changed here; saved with the routine.
  const [share, setShare] = useState<Record<string, boolean>>({});
  const sharedNow = (id: string) => share[id] ?? isShared(id);
  const [picking, setPicking] = useState<'add' | string | null>(null);
  const [saving, setSaving] = useState(false);
  const [setMenu, setSetMenu] = useState<SetMenuState | null>(null);
  const [notes, setNotes] = useState<Record<string, boolean>>({});
  const [reordering, setReordering] = useState(false);
  const changed = JSON.stringify(r) !== JSON.stringify(routine) || Object.keys(share).length > 0;

  const setEx = (id: string, fn: (e: RExercise) => RExercise | null) =>
    setR({ ...r, exercises: r.exercises.map((e) => (e.id === id ? fn(e) : e)).filter((e): e is RExercise => !!e) });
  const setSet = (id: string, i: number, patch: Partial<RSet>) =>
    setEx(id, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (i: number, by: number) => {
    const list = [...r.exercises];
    const [x] = list.splice(i, 1);
    list.splice(i + by, 0, x);
    setR({ ...r, exercises: list });
  };
  const fresh = (e: Exercise): RExercise => ({
    id: uid4(),
    exerciseId: e.id,
    name: e.name,
    restSeconds: 0,
    sets: [0, 1, 2].map(() => ({ kind: 'normal' as const, kg: null, reps: null })),
  });

  return (
    <div className="sheet">
      <div className="sheet-head">
        <button className="secondary small-btn" onClick={() => (changed ? ask({ title: 'Discard changes?', message: 'Your changes to this routine will be lost.', ok: 'Discard Changes', danger: true }) : Promise.resolve(true)).then((y) => y && onClose())}>
          Cancel
        </button>
        <b>{title ?? (routine.id ? 'Edit Routine' : 'Create Routine')}</b>
        <button
          className="small-btn"
          disabled={saving || !r.name.trim() || r.exercises.length === 0}
          onClick={async () => {
            setSaving(true);
            if (onSave) {
              await onSave(r, when);
              for (const [id, on] of Object.entries(share)) if (on !== isShared(id)) await setSharedFor(uid, id, on);
              onClose();
              return;
            }
            await saveRoutine(uid, { ...r, gym: routineGymValue(r), name: r.name.trim() });
            for (const [id, on] of Object.entries(share)) if (on !== isShared(id)) await setSharedFor(uid, id, on);
            onClose();
          }}
        >
          {routine.id ? 'Update' : 'Save'}
        </button>
      </div>
      <div className="sheet-body">
        <input className="logger-title big" placeholder="Routine title" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} />
        {when != null && (
          <label className="when-row">
            <span className="muted small">Done on</span>
            <input
              type="datetime-local"
              value={localInput(when)}
              max={localInput(Date.now())}
              onChange={(e) => e.target.value && setWhen(new Date(e.target.value).getTime())}
            />
          </label>
        )}
        <span className="gym-label">
          <GymTag gym={r.gym === 'both' ? 'both' : gymOf(r)} label={r.gym === 'both' ? 'In both gyms' : `${routineGymLabel(r)} routine`} />
        </span>

        {r.exercises.map((ex, i) => (
          <section key={ex.id} className="ex-block">
            <div className="ex-head">
              <div className="ex-name">
                <ExThumb id={ex.exerciseId} muscle={muscleOf.get(ex.exerciseId)} />
                <span>{ex.name}</span>
              </div>
              <MoreMenu
                title={ex.name}
                vertical={<IconMoreV />}
                items={[
                  { label: 'Reorder Exercises', icon: <IconReorder />, onClick: () => setReordering(true) },
                  { label: 'Replace Exercise', icon: <IconSearch />, onClick: () => setPicking(ex.id) },
                  {
                    label: sides.includes(ex.exerciseId) ? 'Single Side: On (tap for both sides)' : 'Single Side (Left / Right)',
                    icon: <IconSwap />,
                    onClick: () => setSidesFor(uid, ex.exerciseId, !sides.includes(ex.exerciseId)).catch(console.error),
                  },
                  { label: 'Remove Exercise', icon: <IconTrash />, danger: true, onClick: () => setEx(ex.id, () => null) },
                ]}
              />
            </div>
            <div className="chips">
              <label className="chip">
                <IconClock size={16} /> Rest: {ex.restSeconds ? restLabel(ex.restSeconds) : '2min'}
                <select value={ex.restSeconds} onChange={(e) => setEx(ex.id, (x) => ({ ...x, restSeconds: Number(e.target.value) }))}>
                  {REST_CHOICES.map((s) => (
                    <option key={s} value={s}>
                      {restLabel(s)}
                    </option>
                  ))}
                </select>
              </label>
              <button className="chip" onClick={() => setNotes({ ...notes, [ex.id]: !notes[ex.id] })}>
                <IconNote size={16} /> Note
              </button>
              <ShareTick mini on={sharedNow(ex.exerciseId)} onChange={(on) => setShare({ ...share, [ex.exerciseId]: on })} />
            </div>
            {(notes[ex.id] || ex.note) && (
              <input className="note-input" placeholder="Add routine note" value={ex.note ?? ''} onChange={(e) => setEx(ex.id, (x) => ({ ...x, note: e.target.value }))} />
            )}
            <div className="plan-grid head">
              <span>SET</span>
              <span className="kg-head">
                <IconLift size={15} /> KG
              </span>
              <span>REPS</span>
            </div>
            {(() => {
              let n = 0;
              // Single-side exercises: the sets alternate left, right, left...
              const sd = sides.includes(ex.exerciseId) ? sidesByPosition(ex.sets) : [];
              return ex.sets.map((s, j) => {
                if (s.kind !== 'warmup' && sd[j] !== 'R') n += 1;
                const label = KIND_LABEL[s.kind] || n;
                const remove = () => setEx(ex.id, (x) => ({ ...x, sets: x.sets.filter((_, i2) => i2 !== j) }));
                return (
                  <SwipeRow key={j} onDelete={remove}>
                    <div className="plan-grid">
                      <button
                        className={`kind ${s.kind}`}
                        onClick={() =>
                          setSetMenu({
                            title: `Set ${label}${sd[j] ?? ''}`,
                            kind: s.kind,
                            pick: (k) => setSet(ex.id, j, { kind: k }),
                            remove,
                          })
                        }
                      >
                        {label}
                        <SideTag side={sd[j]} />
                      </button>
                      <NumInput value={s.kg} placeholder="-" decimal onChange={(v) => setSet(ex.id, j, { kg: v })} />
                      <NumInput value={s.reps} placeholder="-" onChange={(v) => setSet(ex.id, j, { reps: v })} />
                    </div>
                  </SwipeRow>
                );
              });
            })()}
            <div className="row">
              <button className="ghost-btn" onClick={() =>
                  setEx(ex.id, (x) => {
                    const add = { ...(x.sets.at(-1) ?? { kg: null, reps: null }), kind: 'normal' as const };
                    // Single side: add a left and a right.
                    return { ...x, sets: [...x.sets, ...(sides.includes(x.exerciseId) ? [add, { ...add }] : [add])] };
                  })
                }>
                <IconPlus size={18} /> Add Set
              </button>
            </div>
          </section>
        ))}

        <button className="wide" onClick={() => setPicking('add')}>
          <IconPlus size={18} /> Add Exercise
        </button>
        {when == null ? <p className="muted small pad">Leave kg or reps as “-” to use what you did last time.</p> : <p className="muted small pad">Sets left as “-” for both kg and reps are not saved.</p>}
      </div>
      {reordering && (
        <ReorderSheet
          items={r.exercises}
          onDone={(list) => {
            setR({ ...r, exercises: list });
            setReordering(false);
          }}
        />
      )}
      {setMenu && <SetKindSheet menu={setMenu} onClose={() => setSetMenu(null)} />}
      {picking && (
        <ExercisePicker
          exercises={exercises}
          multi={picking === 'add'}
          title={picking === 'add' ? 'Add Exercise' : 'Replace Exercise'}
          replacing={picking === 'add' ? undefined : r.exercises.find((e) => e.id === picking)?.exerciseId}
          onClose={() => setPicking(null)}
          onPick={(picked) => {
            if (picking === 'add') setR({ ...r, exercises: [...r.exercises, ...picked.map(fresh)] });
            else setEx(picking, (old) => ({ ...fresh(picked[0]), id: old.id, sets: old.sets, restSeconds: old.restSeconds, note: old.note }));
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

/** ms -> "2026-12-11T17:30" in local time, for <input type="datetime-local">. */
function localInput(ms: number) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60e3);
  return d.toISOString().slice(0, 16);
}

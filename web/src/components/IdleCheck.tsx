import { useEffect, useRef, useState } from 'react';
import { doneSets, finishWorkout } from '../lib/data';
import { haptic } from '../lib/feedback';
import type { Workout } from '../lib/types';
import { Sheet } from './ask';

const ASK_AFTER = 10 * 60e3; // no set ticked for 10 minutes: ask
const SAVE_AFTER = 30 * 60e3; // still no answer 20 minutes later: save it

/** Last sign of life: a ticked set, "still here", or any change to the workout (from either device). */
export const lastAlive = (w: Workout) => Math.max(w.startedAt, w.lastSetAt ?? 0, w.aliveAt ?? 0, w.updatedAt ?? 0);

/** The id both devices use for an auto-saved workout, so it's never saved twice. */
export const autoId = (w: Workout) => `auto-${w.startedAt}`;

/** Saves the workout, ending at the last ticked set. Nothing ticked: discards it. */
export function saveIdle(uid: string, w: Workout, update: (w: Workout | null) => void) {
  if (doneSets(w) > 0) finishWorkout(uid, { ...w, endedAt: w.lastSetAt ?? w.startedAt }, autoId(w));
  update(null);
}

/**
 * "Are you still here?" after 10 quiet minutes, and an automatic save after 30.
 * iPhone pauses web apps in the background, so this also runs as soon as you open Lift again.
 */
export function IdleCheck({ uid, w, update }: { uid: string; w: Workout | null | undefined; update: (w: Workout | null) => void }) {
  const [now, setNow] = useState(Date.now());
  const saved = useRef<number | null>(null);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15e3);
    const wake = () => setNow(Date.now());
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  const idle = w ? now - lastAlive(w) : 0;
  // A workout running on the watch is saved by the watch itself: the phone only
  // sees it when the two are connected, so it must never end it on a guess.
  const fromWatch = w?.source === 'watch';
  const asking = !!w && idle >= ASK_AFTER && (fromWatch || idle < SAVE_AFTER);
  useEffect(() => {
    if (asking) haptic();
  }, [asking]);
  useEffect(() => {
    if (w && !fromWatch && idle >= SAVE_AFTER && saved.current !== w.startedAt) {
      saved.current = w.startedAt;
      saveIdle(uid, w, update);
    }
  }, [w, idle, uid, update, fromWatch]);
  if (!w || !asking) return null;
  const mins = Math.floor(idle / 60e3);
  const stillHere = () => {
    update({ ...w, aliveAt: Date.now() });
    setNow(Date.now());
  };
  return (
    <Sheet onClose={stillHere}>
      <div className="ask-text">
        <h3>Still working out?</h3>
        {fromWatch ? (
          <p>No set ticked for {mins} minutes on &ldquo;{w.name}&rdquo; (running on your watch).</p>
        ) : (
          <p>
            No set ticked for {mins} minutes. If you don&apos;t answer, &ldquo;{w.name}&rdquo; is saved automatically in{' '}
            {Math.max(1, Math.ceil((SAVE_AFTER - idle) / 60e3))} minutes, ending at your last set.
          </p>
        )}
      </div>
      <button className="ask-btn" onClick={stillHere}>
        I&apos;m still here
      </button>
      <button className="ask-btn green" onClick={() => saveIdle(uid, w, update)}>
        Finish Workout
      </button>
      <button className="ask-btn danger" onClick={() => update(null)}>
        Discard Workout
      </button>
    </Sheet>
  );
}

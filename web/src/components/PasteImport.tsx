import { useState } from 'react';
import { importHevy } from '../lib/data';
import { planHevyText, type HevyPlan } from '../lib/hevyImport';
import { useData } from './dataContext';

/** Paste a workout shared from Hevy (Share › Copy text) and add it to Lift. */
export function PasteImport({ onDone }: { onDone?: () => void }) {
  const { uid, exercises, history } = useData();
  const [pasted, setPasted] = useState('');
  const [plan, setPlan] = useState<HevyPlan | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="paste-import">
      <p className="muted small">
        In Hevy: open the workout › Share › Copy text, then paste it here. If Lift already has that session (started within 30 min), its
        sets are replaced with Hevy's and its heart rate is kept.
      </p>
      <textarea
        className="paste-box"
        rows={6}
        placeholder={'2. Pull\nSaturday, Dec 5, 2026 at 9:18 PM\n\nLat Pulldown (Machine)\nSet 1: 60 kg x 9'}
        value={pasted}
        onChange={(e) => {
          setPasted(e.target.value);
          setPlan(null);
        }}
      />
      {!plan ? (
        <button
          className="wide"
          disabled={!pasted.trim()}
          onClick={() => {
            const p = planHevyText(pasted, exercises);
            setPlan(p.workouts.length ? p : null);
            setStatus(p.workouts.length ? '' : "Couldn't read a workout from that text. It needs the title, the date line, then lines like \"Set 1: 60 kg x 9\".");
          }}
        >
          Read workout
        </button>
      ) : (
        <>
          <p>
            <b>{plan.workouts.map((w) => w.name).join(', ')}</b> · {plan.sets} sets ·{' '}
            {new Date(plan.workouts[0].startedAt).toLocaleDateString()}
            {plan.missing.length > 0 && `. New exercises: ${plan.missing.map((m) => m.name).join(', ')}`}
          </p>
          <button
            className="wide"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const n = await importHevy(uid, plan, () => {}, history ?? []);
                setStatus(`Done: ${n} workout${n === 1 ? '' : 's'} saved.`);
                setPlan(null);
                setPasted('');
                onDone?.();
              } catch (err) {
                setStatus((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Add {plan.workouts.length === 1 ? 'workout' : `${plan.workouts.length} workouts`}
          </button>
        </>
      )}
      {status && <p className="muted small">{status}</p>}
    </div>
  );
}

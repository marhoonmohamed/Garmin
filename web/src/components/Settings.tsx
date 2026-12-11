import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { Timestamp, doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { ScreenHeader } from './ui';
import { useData } from './dataContext';
import { importHevy, useMeasurements } from '../lib/data';
import { backupJson, saveFile, workoutsCsv } from '../lib/export';
import { parseCsv, planHevyImport, planHevyText, type HevyPlan } from '../lib/hevyImport';

export function Settings({ user }: { user: User }) {
  return (
    <>
      <ScreenHeader title="Settings" />
      <p className="muted">
        Signed in as {user.email} ·{' '}
        <a href="#" onClick={(e) => (e.preventDefault(), signOut(auth))}>
          Sign out
        </a>
      </p>
      <PairWatch user={user} />
      <HevyImport />
      <ExportData />
    </>
  );
}

function PairWatch({ user }: { user: User }) {
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);

  const left = Math.max(0, Math.round((expiresAt - now) / 1000));
  return (
    <section className="card">
      <h2>Pair your watch</h2>
      <p className="muted">Tap the button, then enter the code in Lift on your Venu 4 within 10 minutes.</p>
      <button
        onClick={async () => {
          setError('');
          const c = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
          const exp = Date.now() + 10 * 60 * 1000;
          try {
            // The watch swaps this refresh token for its own short-lived sign-in tokens.
            await setDoc(doc(db, 'pairing', c), {
              uid: user.uid,
              refreshToken: user.refreshToken,
              expiresAt: Timestamp.fromMillis(exp),
            });
            setCode(c);
            setExpiresAt(exp);
            setNow(Date.now());
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        Show pairing code
      </button>
      {code && left > 0 && (
        <div className="code">
          <span className="digits">
            {code.slice(0, 3)} {code.slice(3)}
          </span>
          <span className="muted small">
            expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </span>
        </div>
      )}
      {code && left === 0 && <p className="muted">Code expired. Tap the button for a new one.</p>}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function HevyImport() {
  const { uid, exercises, history } = useData();
  const [plan, setPlan] = useState<HevyPlan | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [pasted, setPasted] = useState('');
  return (
    <section className="card">
      <h2>Import from Hevy</h2>
      <p className="muted">
        In Hevy: Profile › Settings › Export &amp; Import Data › Export Workouts. Save the file, then choose it here. Importing again
        later only adds what's new.
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setStatus('');
          try {
            const p = planHevyImport(parseCsv(await f.text()), exercises);
            setPlan(p);
            if (!p.workouts.length) setStatus('No workouts found in this file.');
          } catch (err) {
            setPlan(null);
            setStatus((err as Error).message);
          }
        }}
      />
      <p className="muted">Or paste a workout shared from Hevy (Share › Copy text). You can paste several at once. If Lift already has that session (started within 30 min), its sets are replaced with Hevy's and its heart rate is kept.</p>
      <textarea
        className="paste-box"
        rows={6}
        placeholder={'2. Pull\nSaturday, Dec 5, 2026 at 9:18 PM\n\nLat Pulldown (Machine)\nSet 1: 60 kg x 9'}
        value={pasted}
        onChange={(e) => setPasted(e.target.value)}
      />
      <button
        className="secondary"
        disabled={!pasted.trim()}
        onClick={() => {
          setStatus('');
          const p = planHevyText(pasted, exercises);
          setPlan(p);
          if (!p.workouts.length) setStatus("Couldn't read a workout from that text. It needs the title, the date line, then exercises with \"Set 1: 60 kg x 9\" lines.");
        }}
      >
        Read pasted workout
      </button>
      {plan && plan.workouts.length > 0 && (
        <>
          <p>
            Found <b>{plan.workouts.length}</b> workouts ({plan.sets} sets) from{' '}
            {new Date(plan.workouts[0].startedAt).toLocaleDateString()} to{' '}
            {new Date(plan.workouts[plan.workouts.length - 1].startedAt).toLocaleDateString()}.
            {plan.missing.length > 0 && ` ${plan.missing.length} exercises will be added as your own: ${plan.missing.map((m) => m.name).join(', ')}.`}
          </p>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setStatus('Importing...');
              try {
                const n = await importHevy(uid, plan, (d) => setStatus(`Importing... ${d} of ${plan.workouts.length}`), history ?? []);
                setStatus(`Done: ${n} workout${n === 1 ? '' : 's'} added to your history.`);
                setPlan(null);
                setPasted('');
              } catch (err) {
                setStatus((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Import {plan.workouts.length} workouts
          </button>
        </>
      )}
      {status && <p className="muted">{status}</p>}
    </section>
  );
}

function ExportData() {
  const { uid, history, routines, exercises } = useData();
  const measurements = useMeasurements(uid);
  const day = new Date().toISOString().slice(0, 10);
  const ready = !!history;
  return (
    <section className="card">
      <h2>Export data</h2>
      <p className="muted">
        Workouts come out as a CSV with the same columns as Hevy&apos;s export, so it opens in Numbers or Excel. The backup has
        everything: workouts, routines, your own exercises and measurements.
      </p>
      <div className="row">
        <button disabled={!ready} onClick={() => saveFile(`lift-workouts-${day}.csv`, workoutsCsv(history ?? []), 'text/csv')}>
          Export workouts (CSV)
        </button>
        <button
          className="ghost-btn"
          disabled={!ready}
          onClick={() =>
            saveFile(
              `lift-backup-${day}.json`,
              backupJson({
                workouts: history ?? [],
                routines: routines ?? [],
                exercises: exercises.filter((e) => e.custom),
                measurements: measurements ?? [],
              }),
              'application/json',
            )
          }
        >
          Full backup (JSON)
        </button>
      </div>
      {ready && <p className="muted small">{history!.length} workouts</p>}
    </section>
  );
}

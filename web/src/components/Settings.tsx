import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { Timestamp, doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { ScreenHeader } from './ui';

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
      <p className="muted">Tap the button, then enter the code in Lift Log on your Venu 4 within 10 minutes.</p>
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

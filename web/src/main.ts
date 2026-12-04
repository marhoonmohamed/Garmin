// Phase 0 web app: sign in, pair the watch, watch test sets arrive live.
import './style.css';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  setDoc,
  addDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});
const auth = getAuth(app);
// Offline cache in the browser, so logging works without signal.
const db = initializeFirestore(app, { localCache: persistentLocalCache() });

const root = document.querySelector<HTMLElement>('#app')!;
let stopSets: Unsubscribe | null = null;
let pairTimer: number | undefined;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

onAuthStateChanged(auth, (user) => {
  stopSets?.();
  stopSets = null;
  if (user) renderHome(user);
  else renderSignIn();
});

function renderSignIn(error = '') {
  root.innerHTML = `
    <h1>Lift Log</h1>
    <form id="signin" class="card">
      <input id="email" type="email" placeholder="Email" autocomplete="username" required />
      <input id="password" type="password" placeholder="Password (6+ characters)" autocomplete="current-password" required />
      <button type="submit">Sign in</button>
      <button type="button" id="create" class="secondary">Create my account</button>
      ${error ? `<p class="error">${esc(error)}</p>` : ''}
    </form>`;
  const email = () => (document.querySelector('#email') as HTMLInputElement).value;
  const password = () => (document.querySelector('#password') as HTMLInputElement).value;
  document.querySelector('#signin')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await signInWithEmailAndPassword(auth, email(), password());
    } catch (err) {
      renderSignIn((err as Error).message);
    }
  });
  document.querySelector('#create')!.addEventListener('click', async () => {
    try {
      await createUserWithEmailAndPassword(auth, email(), password());
    } catch (err) {
      renderSignIn((err as Error).message);
    }
  });
}

function renderHome(user: User) {
  root.innerHTML = `
    <h1>Lift Log</h1>
    <p class="muted">Signed in as ${esc(user.email ?? '')} · <a href="#" id="signout">Sign out</a></p>

    <section class="card">
      <h2>Pair your watch</h2>
      <p class="muted">Tap the button, then enter the code in the Lift Log app on your Venu 4 within 10 minutes.</p>
      <button id="pair">Show pairing code</button>
      <div id="code" class="code"></div>
    </section>

    <section class="card">
      <h2>Test sets</h2>
      <p class="muted">Sets sent from the watch appear here live.</p>
      <button id="addPhone" class="secondary">Add a test set from this phone</button>
      <ul id="sets" class="sets"><li class="muted">Loading…</li></ul>
    </section>`;

  document.querySelector('#signout')!.addEventListener('click', (e) => {
    e.preventDefault();
    signOut(auth);
  });
  document.querySelector('#pair')!.addEventListener('click', () => showPairingCode(user));
  document.querySelector('#addPhone')!.addEventListener('click', () =>
    addDoc(collection(db, 'users', user.uid, 'testSets'), {
      exercise: 'Test set',
      kg: 60,
      reps: 8,
      source: 'phone',
      createdAt: Timestamp.now(),
    }),
  );

  const list = document.querySelector('#sets')!;
  const q = query(collection(db, 'users', user.uid, 'testSets'), orderBy('createdAt', 'desc'), limit(20));
  stopSets = onSnapshot(q, (snap) => {
    if (snap.empty) {
      list.innerHTML = '<li class="muted">No sets yet.</li>';
      return;
    }
    list.innerHTML = snap.docs
      .map((d) => {
        const s = d.data();
        const when = (s.createdAt as Timestamp | undefined)?.toDate().toLocaleString() ?? '';
        return `<li><span class="tag ${s.source === 'watch' ? 'watch' : ''}">${esc(String(s.source ?? '?'))}</span>
          ${esc(String(s.exercise ?? ''))}: <b>${Number(s.kg)} kg × ${Number(s.reps)}</b>
          <span class="muted small">${esc(when)}</span></li>`;
      })
      .join('');
  });
}

async function showPairingCode(user: User) {
  const box = document.querySelector<HTMLElement>('#code')!;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  const expiresAt = Date.now() + 10 * 60 * 1000;
  box.textContent = 'Creating code…';
  try {
    // The watch exchanges this refresh token for its own short-lived ID tokens.
    await setDoc(doc(db, 'pairing', code), {
      uid: user.uid,
      refreshToken: user.refreshToken,
      expiresAt: Timestamp.fromMillis(expiresAt),
    });
  } catch (err) {
    box.textContent = `Could not create code: ${(err as Error).message}`;
    return;
  }
  clearInterval(pairTimer);
  const tick = () => {
    const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
    box.innerHTML = left
      ? `<span class="digits">${code.slice(0, 3)} ${code.slice(3)}</span><span class="muted small">expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</span>`
      : '<span class="muted">Code expired. Tap the button for a new one.</span>';
    if (!left) clearInterval(pairTimer);
  };
  tick();
  pairTimer = window.setInterval(tick, 1000);
}

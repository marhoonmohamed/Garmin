import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/** In-app replacement for confirm(): a bottom sheet like the rest of the app. */
interface Ask {
  title: string;
  message?: string;
  ok: string;
  danger?: boolean;
  /** null = only one button (an alert). */
  cancel?: string | null;
  resolve: (yes: boolean) => void;
}

let show: ((a: Ask | null) => void) | null = null;

export function ask(opts: Omit<Ask, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => (show ? show({ ...opts, resolve }) : resolve(window.confirm(opts.title))));
}

/** Rendered once at the top of the app. */
export function AskHost() {
  const [a, setA] = useState<Ask | null>(null);
  useEffect(() => {
    show = setA;
    return () => {
      show = null;
    };
  }, []);
  if (!a) return null;
  const done = (yes: boolean) => {
    setA(null);
    a.resolve(yes);
  };
  return <Sheet onClose={() => done(false)}>
    <div className="ask-text">
      <h3>{a.title}</h3>
      {a.message && <p>{a.message}</p>}
    </div>
    <button className={`ask-btn ${a.danger ? 'danger' : ''}`} onClick={() => done(true)}>
      {a.ok}
    </button>
    {a.cancel !== null && (
      <button className="ask-btn cancel" onClick={() => done(false)}>
        {a.cancel ?? 'Cancel'}
      </button>
    )}
  </Sheet>;
}

/** Dimmed backdrop with a sheet pinned to the bottom of the screen. */
export function Sheet({ onClose, className = '', children }: { onClose: () => void; className?: string; children: React.ReactNode }) {
  return createPortal(
    // React passes clicks from a portal up to its parent component, so stop them
    // here: tapping outside only closes the sheet, never opens what's behind it.
    <div
      className="backdrop"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div className={`action-sheet ${className}`} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

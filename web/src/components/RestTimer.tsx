import { useEffect, useRef, useState } from 'react';

export interface Rest {
  endsAt: number;
  total: number;
}

// Short beep with Web Audio; iPhone web apps can't vibrate.
function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.2;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.4);
  } catch {
    /* audio not available */
  }
}

export function RestTimer({ rest, onChange }: { rest: Rest; onChange: (r: Rest | null) => void }) {
  const [now, setNow] = useState(Date.now());
  const beeped = useRef(false);
  useEffect(() => {
    beeped.current = false;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [rest.endsAt]);

  const left = Math.ceil((rest.endsAt - now) / 1000);
  useEffect(() => {
    if (left <= 0 && !beeped.current) {
      beeped.current = true;
      beep();
      navigator.vibrate?.(400);
      const t = window.setTimeout(() => onChange(null), 3000);
      return () => clearTimeout(t);
    }
  }, [left, onChange]);

  const shown = Math.max(0, left);
  const pct = Math.min(100, ((rest.total - shown) / rest.total) * 100);
  return (
    <div className="rest-bar">
      <div className="rest-progress" style={{ width: `${pct}%` }} />
      <button className="secondary small-btn" onClick={() => onChange({ endsAt: rest.endsAt - 15000, total: rest.total })}>
        −15
      </button>
      <b className="rest-time">
        {shown === 0 ? 'Rest done' : `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, '0')}`}
      </b>
      <button className="secondary small-btn" onClick={() => onChange({ endsAt: rest.endsAt + 15000, total: rest.total + 15 })}>
        +15
      </button>
      <button className="small-btn" onClick={() => onChange(null)}>
        Skip
      </button>
    </div>
  );
}

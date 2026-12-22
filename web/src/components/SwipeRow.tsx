import { useEffect, useRef, useState, type ReactNode } from 'react';

const OPEN = 88; // width of the Delete button (same as in style.css)

/** A set row that slides left to show a red Delete button. Tapping anywhere else closes it. */
export function SwipeRow({ onDelete, children }: { onDelete: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<number | null>(null); // offset while the finger is down
  const start = useRef<{ x: number; y: number; from: number; at: number; swiping: boolean } | null>(null);
  const swiped = useRef(false); // the click that follows a swipe is not a tap

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const offset = (x: number) => Math.max(-OPEN * 1.25, Math.min(0, start.current!.from + x - start.current!.x));
  const x = drag ?? (open ? -OPEN : 0);
  const onButton = (t: EventTarget) => !!(t as HTMLElement).closest('.swipe-delete');

  return (
    <div
      ref={box}
      className="swipe"
      onPointerDown={(e) => {
        swiped.current = false;
        if (e.isPrimary && e.button === 0) start.current = { x: e.clientX, y: e.clientY, from: open ? -OPEN : 0, at: e.timeStamp, swiping: false };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || !e.isPrimary) return;
        if (!s.swiping) {
          const dx = Math.abs(e.clientX - s.x);
          const dy = Math.abs(e.clientY - s.y);
          if (dy > 8 && dy >= dx) start.current = null; // scrolling the page
          if (dx <= 8 || dy >= dx) return;
          s.swiping = swiped.current = true;
          box.current?.setPointerCapture(e.pointerId);
          (document.activeElement as HTMLElement | null)?.blur(); // put the keyboard away
        }
        setDrag(offset(e.clientX));
      }}
      onPointerUp={(e) => {
        const s = start.current;
        if (s?.swiping) {
          const speed = (e.clientX - s.x) / Math.max(1, e.timeStamp - s.at); // px per ms
          setOpen(speed < -0.4 || (speed < 0.4 && offset(e.clientX) < -OPEN / 2));
        }
        start.current = null;
        setDrag(null);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
      onMouseDownCapture={(e) => open && !onButton(e.target) && e.preventDefault()}
      onClickCapture={(e) => {
        if (!swiped.current && (!open || onButton(e.target))) return;
        e.preventDefault();
        e.stopPropagation();
        if (!swiped.current) setOpen(false);
      }}
    >
      <div className={`swipe-track ${drag == null ? 'settle' : ''}`} style={x ? { transform: `translateX(${x}px)` } : undefined}>
        {children}
        <button
          className="swipe-delete"
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          onClick={() => {
            setOpen(false);
            onDelete();
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

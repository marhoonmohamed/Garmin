import { useRef, useState } from 'react';
import { useData } from './dataContext';
import { IconGrip } from './icons';
import { ExThumb } from './ui';

interface Item {
  id: string;
  exerciseId: string;
  name: string;
}

/** Full-screen reorder list: red minus removes, drag the handle to move, Done applies. */
export function ReorderSheet<T extends Item>({ items, onDone }: { items: T[]; onDone: (items: T[]) => void }) {
  const { muscleOf } = useData();
  const [list, setList] = useState(items);
  const [drag, setDrag] = useState<{ i: number; dy: number } | null>(null);
  const start = useRef({ y: 0, h: 64 });

  const target = drag ? Math.max(0, Math.min(list.length - 1, drag.i + Math.round(drag.dy / start.current.h))) : -1;
  const shift = (j: number) => {
    if (!drag || j === drag.i) return 0;
    if (drag.i < target && j > drag.i && j <= target) return -start.current.h;
    if (drag.i > target && j < drag.i && j >= target) return start.current.h;
    return 0;
  };

  return (
    <div className="sheet reorder">
      <div className="sheet-head center">
        <b>Reorder</b>
      </div>
      <div className="sheet-body">
        {list.map((e, j) => (
          <div
            key={e.id}
            className={`reorder-row ${drag?.i === j ? 'dragging' : ''}`}
            style={{ transform: `translateY(${drag?.i === j ? drag.dy : shift(j)}px)` }}
          >
            <button className="minus" aria-label={`Remove ${e.name}`} onClick={() => setList(list.filter((x) => x.id !== e.id))}>
              <span />
            </button>
            <ExThumb id={e.exerciseId} muscle={muscleOf.get(e.exerciseId)} />
            <span className="reorder-name">{e.name}</span>
            <span
              className="grip"
              onPointerDown={(ev) => {
                ev.currentTarget.setPointerCapture(ev.pointerId);
                const row = ev.currentTarget.parentElement as HTMLElement;
                start.current = { y: ev.clientY, h: row.offsetHeight || 64 };
                setDrag({ i: j, dy: 0 });
              }}
              onPointerMove={(ev) => drag && setDrag({ i: drag.i, dy: ev.clientY - start.current.y })}
              onPointerUp={() => {
                if (drag && target !== drag.i) {
                  const next = [...list];
                  const [x] = next.splice(drag.i, 1);
                  next.splice(target, 0, x);
                  setList(next);
                }
                setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
            >
              <IconGrip />
            </span>
          </div>
        ))}
      </div>
      <div className="reorder-foot">
        <button className="wide" onClick={() => onDone(list)}>
          Done
        </button>
      </div>
    </div>
  );
}

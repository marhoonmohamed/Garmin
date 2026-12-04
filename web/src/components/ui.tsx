import { useState, type ReactNode } from 'react';
import { IconBack, IconMore } from './icons';
import { useNav } from './nav';

/** Top bar of a pushed screen: back, centred title, optional right side. */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  const nav = useNav();
  return (
    <header className="screen-head">
      <button className="round-btn" onClick={nav.pop} aria-label="Back">
        <IconBack />
      </button>
      <span className="screen-title">{title}</span>
      <span className="screen-right">{right}</span>
    </header>
  );
}

export interface SheetItem {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onClick: () => void;
}

/** Bottom action sheet. */
export function ActionSheet({ title, items, onClose }: { title?: string; items: SheetItem[]; onClose: () => void }) {
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="action-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {title && <div className="action-title">{title}</div>}
        {items.map((it) => (
          <button
            key={it.label}
            className={`action-item ${it.danger ? 'danger' : ''}`}
            onClick={() => {
              onClose();
              it.onClick();
            }}
          >
            {it.icon}
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A "•••" button that opens an action sheet. */
export function MoreMenu({ title, items, vertical }: { title?: string; items: SheetItem[]; vertical?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="icon-btn"
        aria-label="More"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        {vertical ?? <IconMore />}
      </button>
      {open && <ActionSheet title={title} items={items} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Round badge standing in for an exercise picture: the first letters of its muscle. */
export function ExThumb({ muscle }: { muscle?: string }) {
  return <span className="ex-thumb">{(muscle ?? '?').slice(0, 2)}</span>;
}

export function Avatar({ name }: { name: string }) {
  return <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>;
}

/** Segmented pills: Duration / Volume / Reps. */
export function Pills<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="pills">
      {options.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

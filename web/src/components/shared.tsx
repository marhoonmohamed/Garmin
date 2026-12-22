import { useEffect, useState } from 'react';
import { uid4 } from '../lib/data';
import type { SetKind, WSet } from '../lib/types';
import { ActionSheet } from './ui';
import { IconCalendar, IconCheck, IconClock } from './icons';
import { gymName, type Gym } from '../lib/gyms';

export const KIND_LABEL: Record<SetKind, string> = { warmup: 'W', normal: '', drop: 'D', failure: 'F' };
export const KIND_ORDER: SetKind[] = ['normal', 'warmup', 'drop', 'failure'];
export const REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];

export const newSet = (from?: WSet): WSet => ({
  id: uid4(),
  kind: from?.kind === 'warmup' ? 'normal' : (from?.kind ?? 'normal'),
  kg: from?.kg ?? null,
  reps: from?.reps ?? null,
  rpe: null,
  done: false,
});

/** Rest when none is set (phone and watch). */
export const DEFAULT_REST = 120;
export const restLabel = (s: number) =>
  s === 0 ? 'Default (2min)' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}min${s % 60 ? ` ${s % 60}s` : ''}`;

const localInput = (t: number) => {
  const d = new Date(t);
  return new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
};

/** Start and duration of a workout, both editable. Changing the start keeps the duration. */
export function TimeRows({ start, end, onChange }: { start: number; end: number; onChange: (start: number, end: number) => void }) {
  const mins = Math.max(0, Math.round((end - start) / 6e4));
  const setMins = (h: number, m: number) => onChange(start, start + Math.max(0, h * 60 + m) * 6e4);
  return (
    <>
      <label className="save-row">
        <IconCalendar />
        <span className="grow">Start</span>
        <input
          type="datetime-local"
          value={localInput(start)}
          max={localInput(Date.now())}
          onChange={(e) => {
            const t = e.target.value ? new Date(e.target.value).getTime() : NaN;
            if (!Number.isNaN(t)) onChange(t, t + (end - start));
          }}
        />
      </label>
      <div className="save-row">
        <IconClock />
        <span className="grow">Duration</span>
        <span className="dur">
          <NumInput label="Hours" value={Math.floor(mins / 60)} onChange={(h) => setMins(Math.floor(h ?? 0), mins % 60)} /> h
          <NumInput label="Minutes" value={mins % 60} onChange={(m) => setMins(Math.floor(mins / 60), Math.min(59, Math.floor(m ?? 0)))} /> min
        </span>
      </div>
    </>
  );
}

export function NumInput({
  value,
  placeholder,
  decimal,
  label,
  onChange,
}: {
  value: number | null;
  placeholder?: number | string | null;
  decimal?: boolean;
  label?: string;
  onChange: (v: number | null) => void;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  // Sync from outside (e.g. tapping Previous) without fighting the user's typing ("80." stays "80.").
  useEffect(() => {
    setText((t) => ((t === '' ? null : Number(t)) === value ? t : value == null ? '' : String(value)));
  }, [value]);
  return (
    <input
      className="num"
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      placeholder={placeholder == null ? '' : String(placeholder)}
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.');
        setText(t);
        const v = t === '' ? null : Number(t);
        if (v === null || !Number.isNaN(v)) onChange(v);
      }}
    />
  );
}


export interface SetMenuState {
  title: string;
  kind: SetKind;
  pick: (k: SetKind) => void;
  remove: () => void;
}

/** Tap on a set number: choose its type or remove it. */
export function SetKindSheet({ menu, onClose }: { menu: SetMenuState; onClose: () => void }) {
  const opt = (k: SetKind, label: string, badge: string) => ({
    label: `${label}${menu.kind === k ? '  ✓' : ''}`,
    icon: <span className={`kind-badge ${k}`}>{badge}</span>,
    onClick: () => menu.pick(k),
  });
  return (
    <ActionSheet
      title={menu.title}
      onClose={onClose}
      items={[
        opt('warmup', 'Warm Up Set', 'W'),
        opt('normal', 'Normal Set', '1'),
        opt('failure', 'Failure Set', 'F'),
        opt('drop', 'Drop Set', 'D'),
        { label: 'Remove Set', icon: <span className="kind-badge remove">✕</span>, danger: true, onClick: menu.remove },
      ]}
    />
  );
}

/** The "Shared" tick (shared between both gyms: one history), shown beside Note. */
export function ShareTick({ on, onChange, mini }: { on: boolean; onChange: (on: boolean) => void; mini?: boolean }) {
  return (
    <button
      className={`chip share-chip ${on ? 'on' : ''} ${mini ? 'mini' : ''}`}
      title="Shared between both gyms"
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
    >
      <span className="box">
        <IconCheck size={12} />
      </span>
      Shared
    </button>
  );
}

/** Small round L / R badge next to a set number. */
export function SideTag({ side }: { side?: 'L' | 'R' }) {
  if (!side) return null;
  return (
    <span className={`side-tag ${side === 'L' ? 'left' : 'right'}`} aria-label={side === 'L' ? 'Left' : 'Right'}>
      {side}
    </span>
  );
}

/** Gym name with its colour dot (Sitra teal, Salmaniya orange). */
export function GymTag({ gym, label }: { gym: Gym | 'both'; label?: string }) {
  return (
    <span className={`gym-tag ${gym}`}>
      <span className="gym-dot" />
      {label ?? (gym === 'both' ? 'Both gyms' : gymName(gym))}
    </span>
  );
}

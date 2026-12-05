import { useEffect, useState } from 'react';
import { uid4 } from '../lib/data';
import type { SetKind, WSet } from '../lib/types';
import { ActionSheet } from './ui';
import { IconCheck } from './icons';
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

export function NumInput({
  value,
  placeholder,
  decimal,
  onChange,
}: {
  value: number | null;
  placeholder?: number | string | null;
  decimal?: boolean;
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
export function ShareTick({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      className={`chip share-chip ${on ? 'on' : ''}`}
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

/** Small left / right marker next to a set number: an arrow and L or R. */
export function SideTag({ side }: { side?: 'L' | 'R' }) {
  if (!side) return null;
  const left = side === 'L';
  return (
    <span className={`side-tag ${left ? 'left' : 'right'}`} aria-label={left ? 'Left' : 'Right'}>
      {left && (
        <svg width="7" height="9" viewBox="0 0 7 9" aria-hidden="true">
          <path d="M0 4.5L7 0v9z" fill="currentColor" />
        </svg>
      )}
      {side}
      {!left && (
        <svg width="7" height="9" viewBox="0 0 7 9" aria-hidden="true">
          <path d="M7 4.5L0 0v9z" fill="currentColor" />
        </svg>
      )}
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

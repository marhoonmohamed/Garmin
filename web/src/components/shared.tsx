import { useEffect, useState } from 'react';
import { uid4 } from '../lib/data';
import type { SetKind, WSet } from '../lib/types';
import { ActionSheet } from './ui';
import { IconCheck } from './icons';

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

/** The "shared between both gyms" tick shown on each exercise of a routine. */
export function ShareTick({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={`share-tick ${on ? 'on' : ''}`} onClick={(e) => e.stopPropagation()}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="box">
        <IconCheck size={14} />
      </span>
      <span className="txt">
        Shared between both gyms
        {!on && <span className="small"> · kept per gym</span>}
      </span>
    </label>
  );
}

import { useEffect, useState } from 'react';
import { uid4 } from '../lib/data';
import type { SetKind, WSet } from '../lib/types';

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

export const restLabel = (s: number) => (s === 0 ? 'Off' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}min${s % 60 ? ` ${s % 60}s` : ''}`);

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


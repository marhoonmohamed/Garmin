import type { Muscle, Workout } from '../lib/types';
import { howTo } from '../lib/howto';
import { pairCount } from '../lib/sides';

/** Muscle names used by the how-to data (Free Exercise DB). */
type M =
  | 'chest' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'abdominals' | 'traps' | 'lats' | 'middle back'
  | 'lower back' | 'glutes' | 'quadriceps' | 'hamstrings' | 'adductors' | 'abductors' | 'calves';

const FROM_GROUP: Partial<Record<Muscle, M[]>> = {
  Chest: ['chest'], Back: ['lats', 'middle back'], Shoulders: ['shoulders'], Biceps: ['biceps'], Triceps: ['triceps'],
  Forearms: ['forearms'], Quadriceps: ['quadriceps'], Hamstrings: ['hamstrings'], Glutes: ['glutes'], Calves: ['calves'],
  Abs: ['abdominals'], 'Full body': ['quadriceps', 'glutes', 'shoulders', 'lats'],
};

/** Worked muscles for an exercise: from its how-to data, else its main muscle group. */
export function musclesFor(id: string, group?: Muscle) {
  const h = howTo(id);
  if (h?.primary?.length) return { primary: h.primary as M[], secondary: (h.secondary ?? []) as M[] };
  return { primary: (group && FROM_GROUP[group]) || [], secondary: [] as M[] };
}

type Shape = { m?: M; d: string; both?: boolean };
// Left half of each figure (x < 50); `both` shapes are mirrored. viewBox 0 0 100 160.
const FRONT: Shape[] = [
  { d: 'M50 4a8 8 0 1 0 0.01 0Z' },
  { d: 'M46 20h8v6h-8Z' },
  { m: 'traps', d: 'M45 24 L37 28 L46 28 Z', both: true },
  { m: 'shoulders', d: 'M36 28 Q27 29 27 38 Q30 40 34 38 Q37 33 37 29 Z', both: true },
  { m: 'chest', d: 'M49 29 L38 29 Q35 33 36 40 Q42 46 49 44 Z', both: true },
  { m: 'biceps', d: 'M27 40 Q24 47 26 55 L31 55 Q33 47 33 40 Z', both: true },
  { m: 'forearms', d: 'M25.5 57 Q22 65 23 74 L27 74 Q30 65 30.5 57 Z', both: true },
  { d: 'M22.5 76 h5 v6 q-2.5 2 -5 0 Z', both: true },
  { m: 'abdominals', d: 'M43 46 h14 v24 q-7 5 -14 0 Z' },
  { m: 'abdominals', d: 'M42 47 L37 43 Q35 58 41 71 Z', both: true },
  { m: 'abductors', d: 'M37 73 Q34 79 36 88 L40 79 Z', both: true },
  { m: 'quadriceps', d: 'M41 75 Q34 90 37 112 Q42 116 46 111 Q48 94 47 80 Z', both: true },
  { m: 'adductors', d: 'M47.5 80 Q49 92 47.5 104 L49.5 104 L49.5 77 Z', both: true },
  { d: 'M42 118 a3 3 0 1 0 0.01 0Z', both: true },
  { m: 'calves', d: 'M38 123 Q36 136 39 148 L43 148 Q46 136 44.5 123 Z', both: true },
  { d: 'M37.5 150 h6 v4 h-7 Z', both: true },
];
const BACK: Shape[] = [
  { d: 'M50 4a8 8 0 1 0 0.01 0Z' },
  { d: 'M46 20h8v4h-8Z' },
  { m: 'traps', d: 'M50 22 L38 29 L50 46 L62 29 Z' },
  { m: 'shoulders', d: 'M37 28 Q27 29 27 38 Q30 40 34 38 Q37 33 38 30 Z', both: true },
  { m: 'middle back', d: 'M49 47 L40 33 L38 38 L44 52 Z', both: true },
  { m: 'lats', d: 'M37 39 Q36 52 46 64 L48.5 56 L43 53 Z', both: true },
  { m: 'lower back', d: 'M44 58 h12 v12 q-6 3 -12 0 Z' },
  { m: 'triceps', d: 'M27 40 Q24 47 26 55 L31 55 Q33 47 33 40 Z', both: true },
  { m: 'forearms', d: 'M25.5 57 Q22 65 23 74 L27 74 Q30 65 30.5 57 Z', both: true },
  { d: 'M22.5 76 h5 v6 q-2.5 2 -5 0 Z', both: true },
  { m: 'glutes', d: 'M49.5 72 Q39 70 37 80 Q40 90 49.5 87 Z', both: true },
  { m: 'hamstrings', d: 'M38 90 Q35 104 38 114 L46 114 Q49 101 48.5 90 Z', both: true },
  { m: 'calves', d: 'M37.5 119 Q35 130 39 144 L43 144 Q47 130 45 119 Z', both: true },
  { d: 'M37.5 150 h6 v4 h-7 Z', both: true },
];

export function Figure({ shapes, color }: { shapes: Shape[]; color: (m?: M) => string }) {
  return (
    <svg viewBox="0 0 100 160" className="muscle-fig" aria-hidden>
      {shapes.map((s, i) => (
        <g key={i} fill={color(s.m)}>
          <path d={s.d} />
          {s.both && <path d={s.d} transform="translate(100 0) scale(-1 1)" />}
        </g>
      ))}
    </svg>
  );
}

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** Front and back body with the worked muscles in red (main) and light red (helping). */
export function MuscleMap({ id, group, compact }: { id: string; group?: Muscle; compact?: boolean }) {
  const { primary, secondary } = musclesFor(id, group);
  if (!primary.length) return null;
  const color = (m?: M) =>
    !m ? '#4a4d55' : primary.includes(m) ? '#ff453a' : secondary.includes(m) ? '#ff9a93' : '#2e3138';
  return (
    <div className={`muscle-map ${compact ? 'compact' : ''}`}>
      <div className="muscle-figs">
        <Figure shapes={FRONT} color={color} />
        <Figure shapes={BACK} color={color} />
      </div>
      {!compact && (
        <div className="muscle-names">
          <div>
            <span className="dot main" /> <span className="muted">Primary</span> {primary.map(cap).join(', ')}
          </div>
          {secondary.length > 0 && (
            <div>
              <span className="dot help" /> <span className="muted">Secondary</span> {secondary.map(cap).join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const ALL: M[] = [
  'chest', 'shoulders', 'biceps', 'triceps', 'forearms', 'abdominals', 'traps', 'lats', 'middle back',
  'lower back', 'glutes', 'quadriceps', 'hamstrings', 'adductors', 'abductors', 'calves',
];
// More sets = brighter red. Roughly 10+ sets a week per muscle is a full week.
const STEPS: [number, string, string][] = [
  [0, '#2e3138', 'None'],
  [1, '#5c2b29', '1-3'],
  [4, '#94352f', '4-6'],
  [7, '#cf3f36', '7-9'],
  [10, '#ff453a', '10+'],
];
const stepColor = (n: number) => [...STEPS].reverse().find(([min]) => n >= min)![1];

/**
 * Sets per muscle in the given workouts, drawn on the body. A working set counts 1 for
 * each main muscle and ½ for each helping muscle.
 */
export function WeeklyMuscleMap({ workouts, groupOf }: { workouts: Workout[]; groupOf: Map<string, Muscle> }) {
  const n = new Map<M, number>();
  for (const w of workouts)
    for (const e of w.exercises) {
      const k = pairCount(e.sets.filter((s) => s.kind !== 'warmup' && s.done !== false));
      if (!k) continue;
      const { primary, secondary } = musclesFor(e.exerciseId, groupOf.get(e.exerciseId));
      for (const m of primary) n.set(m, (n.get(m) ?? 0) + k);
      for (const m of secondary) n.set(m, (n.get(m) ?? 0) + k / 2);
    }
  const sets = (m?: M) => (m ? Math.floor(n.get(m) ?? 0) : -1);
  const color = (m?: M) => (!m ? '#4a4d55' : stepColor(sets(m)));
  const ranked = ALL.map((m) => [m, sets(m)] as const).sort((a, b) => b[1] - a[1]);
  const skipped = ranked.filter(([, k]) => k === 0).map(([m]) => cap(m));
  return (
    <div className="week-map">
      <div className="muscle-figs big">
        <Figure shapes={FRONT} color={color} />
        <Figure shapes={BACK} color={color} />
      </div>
      <div className="week-legend">
        {STEPS.map(([, c, label]) => (
          <span key={label}>
            <i style={{ background: c }} /> {label}
          </span>
        ))}
        <span className="muted">sets</span>
      </div>
      <div className="week-list">
        {ranked
          .filter(([, k]) => k > 0)
          .map(([m, k]) => (
            <span key={m}>
              {cap(m)} <b>{k}</b>
            </span>
          ))}
      </div>
      {skipped.length > 0 && workouts.length > 0 && <p className="muted small">Not trained yet: {skipped.join(', ')}</p>}
    </div>
  );
}

import type { Exercise, Measurement, Routine, Workout } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Hevy's export time format: "4 Dec 2026, 18:07". */
const hevyTime = (t?: number) => {
  if (!t) return '';
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const KIND = { normal: 'normal', warmup: 'warmup', drop: 'dropset', failure: 'failure' } as const;

/** All workouts as a CSV with the same columns as Hevy's "Export workouts". */
export function workoutsCsv(history: Workout[]) {
  const head = ['title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes', 'set_index', 'set_type', 'weight_kg', 'reps', 'distance_km', 'duration_seconds', 'rpe'];
  const rows = [head.join(',')];
  for (const w of [...history].sort((a, b) => b.startedAt - a.startedAt))
    for (const e of w.exercises)
      e.sets.forEach((s, i) =>
        rows.push(
          [w.name, hevyTime(w.startedAt), hevyTime(w.endedAt), w.notes, e.name, '', e.note, i, KIND[s.kind] ?? 'normal', s.kg ?? '', s.reps ?? '', '', '', s.rpe ?? '']
            .map(cell)
            .join(','),
        ),
      );
  return rows.join('\n');
}

/** Everything in the account, for a full backup. */
export const backupJson = (data: { workouts: Workout[]; routines: Routine[]; exercises: Exercise[]; measurements: Measurement[] }) =>
  JSON.stringify({ app: 'Lift', exportedAt: new Date().toISOString(), ...data }, null, 1);

/** Opens the iPhone share sheet (Save to Files, AirDrop, Mail...) or downloads the file. */
export async function saveFile(name: string, text: string, type: string) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

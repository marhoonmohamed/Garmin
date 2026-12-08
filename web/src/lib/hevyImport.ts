import { EQUIPMENT, type Equipment, type Exercise, type SetKind, type Workout } from './types';

/** Splits a CSV file into rows of fields (handles quotes and commas in quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (f += '"'), i++;
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') row.push(f), (f = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f), (f = '');
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else f += c;
  }
  row.push(f);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Hevy writes times like "26 Mar 2024, 18:03" (local time). */
export function parseHevyTime(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2}) (\w{3})\w* (\d{4}),? (\d{1,2}):(\d{2})/);
  if (m) {
    const mon = MONTHS.indexOf(m[2].toLowerCase());
    if (mon >= 0) return new Date(+m[3], mon, +m[1], +m[4], +m[5]).getTime();
  }
  const u = s.trim().match(/^(\w{3})\w* (\d{1,2}),? (\d{4}),? (\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (u) {
    const mon = MONTHS.indexOf(u[1].toLowerCase());
    let h = +u[4];
    if (u[6]) h = (h % 12) + (u[6].toUpperCase() === 'PM' ? 12 : 0);
    if (mon >= 0) return new Date(+u[3], mon, +u[2], h, +u[5]).getTime();
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

// Hevy names that differ from ours.
const ALIASES: Record<string, string> = {
  'butterfly (pec deck)': 'butterfly-machine',
  'back extension (weighted hyperextension)': 'weighted-back-extension-other',
  'back extension (hyperextension)': 'back-extension-bodyweight',
  'ez bar biceps curl': 'ez-bar-curl-barbell',
  'kettlebell swing': 'kettlebell-swing-kettlebell',
  'bicep curl (barbell)': 'bicep-curl-barbell',
  'bicep curl (dumbbell)': 'bicep-curl-dumbbell',
  'bicep curl (cable)': 'bicep-curl-cable',
  'triceps pushdown': 'triceps-pushdown-cable',
  'triceps rope pushdown': 'rope-pushdown-cable',
  'pull up': 'pull-up-bodyweight',
  'chin up': 'chin-up-bodyweight',
  'push up': 'push-up-bodyweight',
  'plank': 'plank-bodyweight',
  'crunch': 'crunch-bodyweight',
  'hanging leg raise': 'hanging-leg-raise-bodyweight',
  'seated shoulder press (machine)': 'shoulder-press-machine',
  'shoulder press (machine plates)': 'shoulder-press-machine',
  'seated cable row - bar grip': 'seated-cable-row-cable',
  'standing calf raise (smith)': 'standing-calf-raise-smith-machine',
  'lat pulldown - close grip (cable)': 'close-grip-lat-pulldown-cable',
  'seated chest flys (cable)': 'seated-chest-fly-cable',
  'triceps pressdown': 'triceps-pushdown-cable',
  't bar row': 't-bar-row-barbell',
  'face pull': 'face-pull-cable',
  'pullover machine': 'pullover-machine',
  'cable fly crossovers': 'cable-crossover-cable',
  'seated calf raise': 'seated-calf-raise-machine',
  'seated dip machine': 'triceps-dip-machine',
  'standing leg curls': 'standing-leg-curl-machine',
  'bench press - close grip (barbell)': 'close-grip-bench-press-barbell',
  'seated incline curl (dumbbell)': 'incline-curl-dumbbell',
  'landmine row': 'landmine-row-barbell',
  'wrist roller': 'wrist-roller-other',
  'seated palms up wrist curl': 'wrist-curl-barbell',
  'chest fly (machine)': 'pec-deck-machine',
  'standing military press (barbell)': 'overhead-press-barbell',
  'skullcrusher (barbell)': 'skull-crusher-barbell',
  'single leg extensions': 'leg-extension-machine',
};

const norm = (s: string) => s.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

/** Our exercise id for a Hevy name; names we don't have are collected in missing. */
function exerciseMatcher(exercises: Exercise[]) {
  const byName = new Map(exercises.map((e) => [norm(e.name), e.id]));
  const missing = new Map<string, { name: string; equipment: Equipment }>();
  const idFor = (title: string) => {
    const n = norm(title);
    const id = ALIASES[n] ?? byName.get(n);
    if (id) return id;
    if (!missing.has(n)) {
      const eq = title.match(/\(([^)]+)\)\s*$/)?.[1] ?? '';
      const equipment = (EQUIPMENT.find((x) => x.toLowerCase() === eq.toLowerCase()) ?? 'Other') as Equipment;
      missing.set(n, { name: title.trim(), equipment });
    }
    return `custom:${n}`;
  };
  return { idFor, missing };
}

const rid = () => Math.random().toString(36).slice(2, 10);

/**
 * Workouts shared from Hevy as text (one or more pasted one after another):
 *   2. Pull
 *   Saturday, Dec 5, 2026 at 9:18 PM
 *   (blank line)
 *   Lat Pulldown (Machine)
 *   Set 1: 60 kg x 9
 *   ...
 *   @hevyapp
 *   https://hevy.com/workout/...
 */
export function planHevyText(text: string, exercises: Exercise[]): HevyPlan {
  const { idFor, missing } = exerciseMatcher(exercises);
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const workouts: Workout[] = [];
  let sets = 0;
  let w: Workout | null = null;
  let e: Workout['exercises'][number] | null = null;
  let title: string | null = null;
  const dateOf = (l: string) => parseHevyTime(l.replace(/^[A-Za-z]+day,?\s*/i, '').replace(/\s+at\s+/i, ' '));
  // "Set 1: 60 kg x 9", "Warm-up Set: 20 kg x 10", "Drop Set: 40 kg x 8", "Set 2: 12 reps", "Set 1: 100 lbs x 5"
  const setRe = /^(set\s*\d+|warm[- ]?up(?:\s*set)?|w|drop\s*set|d|failure(?:\s*set)?|f)\s*:\s*(?:(-?[\d.,]+)\s*(kg|lbs?)\s*x\s*(\d+)|(\d+)\s*reps?|(-?[\d.,]+)\s*(kg|lbs?))/i;
  for (const l of lines) {
    if (!l) continue;
    if (/^@hevyapp$/i.test(l) || /hevy\.com\//i.test(l)) {
      w = null;
      e = null;
      title = null;
      continue;
    }
    if (!w) {
      // Expect the title, then the date line.
      const t = title != null ? dateOf(l) : null;
      if (title != null && t != null) {
        w = { name: title, startedAt: t, endedAt: t, notes: '', source: 'web', exercises: [] };
        workouts.push(w);
        e = null;
      } else {
        title = l;
      }
      continue;
    }
    const m = l.match(setRe);
    if (m && e) {
      const kind = /^w/i.test(m[1]) ? 'warmup' : /^d/i.test(m[1]) ? 'drop' : /^f/i.test(m[1]) ? 'failure' : 'normal';
      let kg: number | null = m[2] ? Number(m[2].replace(',', '.')) : m[6] ? Number(m[6].replace(',', '.')) : null;
      const unit = m[3] ?? m[7];
      if (kg != null && unit && /^lb/i.test(unit)) kg = Math.round(kg * 0.45359237 * 10) / 10;
      const reps = m[4] ? Number(m[4]) : m[5] ? Number(m[5]) : null;
      e.sets.push({ id: rid(), kind, kg, reps, rpe: null, done: true });
      sets++;
      continue;
    }
    if (/^set\s*\d+\s*:/i.test(l)) continue; // a set we can't read (time, distance)
    // Anything else is an exercise name.
    e = { id: rid(), exerciseId: idFor(l), name: l, note: '', restSeconds: 0, sets: [] };
    w.exercises.push(e);
  }
  for (const x of workouts) x.exercises = x.exercises.filter((y) => y.sets.length > 0);
  const ok = workouts.filter((x) => x.exercises.length > 0).sort((a, b) => a.startedAt - b.startedAt);
  // Only keep "missing" names that are actually used.
  const used = new Set(ok.flatMap((x) => x.exercises.map((y) => y.exerciseId)));
  const miss = [...missing.entries()].filter(([n]) => used.has(`custom:${n}`)).map(([, v]) => v);
  return { workouts: ok, missing: miss, sets };
}

export interface HevyPlan {
  workouts: Workout[];
  /** Hevy exercise names we don't have yet: added as your own exercises. */
  missing: { name: string; equipment: Equipment }[];
  sets: number;
}

/** Turns the Hevy export into workouts. exerciseFor(name) gives our id for a missing exercise. */
export function planHevyImport(rows: string[][], exercises: Exercise[]): HevyPlan {
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => head.indexOf(name);
  const C = {
    title: col('title'),
    start: col('start_time'),
    end: col('end_time'),
    notes: col('description'),
    ex: col('exercise_title'),
    exNotes: col('exercise_notes'),
    type: col('set_type'),
    kg: col('weight_kg') >= 0 ? col('weight_kg') : col('weight_lbs'),
    lbs: col('weight_kg') < 0 && col('weight_lbs') >= 0,
    reps: col('reps'),
    rpe: col('rpe'),
  };
  if (C.start < 0 || C.ex < 0) throw new Error('This does not look like a Hevy workouts export (no start_time / exercise_title columns).');
  const { idFor, missing } = exerciseMatcher(exercises);
  const kindOf = (t: string): SetKind => (t === 'warmup' ? 'warmup' : t === 'dropset' ? 'drop' : t === 'failure' ? 'failure' : 'normal');
  const num = (s: string | undefined) => {
    if (s == null || s.trim() === '') return null;
    const v = Number(s);
    return Number.isFinite(v) ? v : null;
  };

  const workouts = new Map<string, Workout>();
  let sets = 0;
  for (const r of rows.slice(1)) {
    const startedAt = parseHevyTime(r[C.start] ?? '');
    if (startedAt == null) continue;
    const key = `${startedAt}|${r[C.title] ?? ''}`;
    let w = workouts.get(key);
    if (!w) {
      w = {
        name: (r[C.title] ?? 'Workout').trim() || 'Workout',
        startedAt,
        endedAt: (C.end >= 0 && parseHevyTime(r[C.end] ?? '')) || startedAt,
        notes: C.notes >= 0 ? r[C.notes] ?? '' : '',
        source: 'web',
        exercises: [],
      };
      workouts.set(key, w);
    }
    const title = r[C.ex] ?? '';
    const exerciseId = idFor(title);
    let e = w.exercises[w.exercises.length - 1];
    if (!e || e.name !== title.trim()) {
      e = { id: Math.random().toString(36).slice(2, 10), exerciseId, name: title.trim(), note: C.exNotes >= 0 ? r[C.exNotes] ?? '' : '', restSeconds: 0, sets: [] };
      w.exercises.push(e);
    }
    let kg = num(r[C.kg]);
    if (kg != null && C.lbs) kg = Math.round(kg * 0.45359237 * 10) / 10;
    e.sets.push({
      id: Math.random().toString(36).slice(2, 10),
      kind: kindOf((r[C.type] ?? '').trim().toLowerCase()),
      kg,
      reps: num(r[C.reps]),
      rpe: C.rpe >= 0 ? num(r[C.rpe]) : null,
      done: true,
    });
    sets++;
  }
  return { workouts: [...workouts.values()].sort((a, b) => a.startedAt - b.startedAt), missing: [...missing.values()], sets };
}

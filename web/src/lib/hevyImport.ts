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

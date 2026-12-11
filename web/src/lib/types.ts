export type Muscle =
  | 'Chest' | 'Back' | 'Shoulders' | 'Biceps' | 'Triceps' | 'Forearms'
  | 'Quadriceps' | 'Hamstrings' | 'Glutes' | 'Calves' | 'Abs' | 'Full body' | 'Cardio';

export type Equipment =
  | 'Barbell' | 'Dumbbell' | 'Machine' | 'Smith Machine' | 'Cable' | 'Bodyweight' | 'Kettlebell' | 'Band' | 'Other';

export const MUSCLES: Muscle[] = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms',
  'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Abs', 'Full body', 'Cardio',
];
export const EQUIPMENT: Equipment[] = [
  'Barbell', 'Dumbbell', 'Machine', 'Smith Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Other',
];

export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  custom?: boolean;
}

export type SetKind = 'warmup' | 'normal' | 'drop' | 'failure';

export interface WSet {
  id: string;
  kind: SetKind;
  kg: number | null;
  reps: number | null;
  rpe: number | null;
  done: boolean;
  /** Records this set beat when it was ticked (shown live with a trophy). */
  prs?: string[];
  /** Left / right side, for exercises done one side at a time. */
  side?: 'L' | 'R';
}

export interface WExercise {
  id: string;
  exerciseId: string;
  name: string;
  note: string;
  restSeconds: number;
  /** Done one side at a time: each set is a Left then a Right. */
  sides?: boolean;
  sets: WSet[];
}

/** One logged session. Times are milliseconds since 1970. */
export interface Workout {
  id?: string;
  name: string;
  startedAt: number;
  endedAt?: number;
  notes: string;
  source: 'web' | 'watch';
  /** Set when the workout was started from a routine. */
  routineId?: string;
  /** Which gym ('sitra' / 'salmaniya'); missing = from the name. */
  gym?: string;
  /** Last change (ms), so the phone and watch can tell which copy is newer. */
  updatedAt?: number;
  /** Set by the watch: "update the routine to match this workout" (applied by the phone). */
  updateRoutine?: boolean;
  /** When the last set was ticked (ms); an auto-saved workout ends here. */
  lastSetAt?: number;
  /** Last sign of life: a ticked set or "I'm still here" (ms). */
  aliveAt?: number;
  /** From the watch's Garmin recording. */
  avgHr?: number;
  maxHr?: number;
  kcal?: number;
  /** Exercise and set ids removed during the workout, so merging the phone's and watch's copies doesn't bring them back. */
  removed?: string[];
  exercises: WExercise[];
}

/** A planned set in a routine: target kg/reps (blank = use last time). */
export interface RSet {
  kind: SetKind;
  kg: number | null;
  reps: number | null;
}

export interface RExercise {
  id: string;
  exerciseId: string;
  name: string;
  note?: string;
  restSeconds: number;
  sets: RSet[];
}

export interface Routine {
  id?: string;
  name: string;
  /** Which gym ('sitra' / 'salmaniya' / 'both'); missing = from the name. */
  gym?: string;
  notes: string;
  exercises: RExercise[];
  updatedAt: number;
}

/** Body weight and tape measurements (kg / cm / %). One entry per check-in. */
export const MEASURES = [
  ['weight', 'Body weight', 'kg'],
  ['bodyFat', 'Body fat', '%'],
  ['waist', 'Waist', 'cm'],
  ['chest', 'Chest', 'cm'],
  ['arm', 'Arm', 'cm'],
  ['thigh', 'Thigh', 'cm'],
  ['neck', 'Neck', 'cm'],
] as const;
export type MeasureKey = (typeof MEASURES)[number][0];

export type Measurement = { id?: string; date: number } & Partial<Record<MeasureKey, number>>;

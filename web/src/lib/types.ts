export type Muscle =
  | 'Chest' | 'Back' | 'Shoulders' | 'Biceps' | 'Triceps' | 'Forearms'
  | 'Quadriceps' | 'Hamstrings' | 'Glutes' | 'Calves' | 'Abs' | 'Full body' | 'Cardio';

export type Equipment =
  | 'Barbell' | 'Dumbbell' | 'Machine' | 'Cable' | 'Bodyweight' | 'Kettlebell' | 'Band' | 'Other';

export const MUSCLES: Muscle[] = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms',
  'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Abs', 'Full body', 'Cardio',
];
export const EQUIPMENT: Equipment[] = [
  'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Other',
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
}

export interface WExercise {
  id: string;
  exerciseId: string;
  name: string;
  note: string;
  restSeconds: number;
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
  exercises: WExercise[];
}

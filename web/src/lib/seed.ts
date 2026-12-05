import { BUILT_IN } from './exercises';
import type { Routine } from './types';

// Mohamed's routines from Hevy (5 Dec 2026), added once. [exerciseId, [[kg, reps], ...]]
// Rep ranges use the lower number.
const DATA: [string, [string, [number, number][]][]][] = [
  ['1. Push', [
    ['incline-chest-press-machine', [[68, 7], [68, 7], [68, 6]]],
    ['seated-overhead-press-barbell', [[35, 8], [35, 5], [27.5, 9]]],
    ['butterfly-machine', [[31.5, 12], [31.5, 12], [31.5, 9]]],
    ['lateral-raise-cable', [[18, 12], [18, 12], [18, 12], [18, 12], [13.5, 16], [13.5, 16]]],
    ['triceps-extension-cable', [[68, 10], [68, 10], [68, 8]]],
    ['triceps-kickback-cable', [[18.5, 12], [18.5, 12], [22.5, 9], [22.5, 12]]],
    ['hip-thrust-machine', [[45, 15], [45, 12]]],
  ]],
  ['2. Pull', [
    ['lat-pulldown-machine', [[55, 10], [55, 8], [55, 7]]],
    ['seated-row-machine', [[68, 10], [68, 12], [68, 11], [68, 11]]],
    ['seated-cable-row-v-grip-cable', [[50, 15], [50, 15]]],
    ['rear-delt-reverse-fly-cable', [[9, 15], [9, 15], [4.5, 10]]],
    ['shrug-cable', [[113.5, 20], [113.5, 15]]],
    ['ez-bar-curl-barbell', [[30, 10], [30, 9], [25, 8]]],
    ['preacher-curl-machine', [[32, 12], [32, 10], [32, 8]]],
    ['hammer-curl-dumbbell', [[17.5, 7], [17.5, 8], [15, 8], [15, 8]]],
    ['weighted-back-extension-other', [[15, 15], [15, 11]]],
  ]],
  ['3. Legs', [
    ['leg-extension-machine', [[104, 8], [104, 8]]],
    ['seated-leg-curl-machine', [[104, 10], [104, 10]]],
    ['hip-thrust-machine', [[60, 15], [60, 11], [70, 10]]],
    ['pendulum-squat-machine', [[50, 8], [40, 8]]],
    ['kettlebell-swing-kettlebell', [[10, 12], [10, 12], [12, 12]]],
    ['standing-calf-raise-machine', [[72.8, 10], [77, 9], [77, 9]]],
    ['hip-abduction-machine', [[45.5, 14], [49.9, 20]]],
    ['hip-adduction-machine', [[40.5, 9], [40.5, 20]]],
  ]],
  ['4. Upper', [
    ['incline-bench-press-smith-machine', [[70, 8], [70, 6], [60, 8]]],
    ['butterfly-machine', [[31.5, 12], [31.5, 12]]],
    ['lat-pulldown-machine', [[50, 12], [50, 10]]],
    ['lateral-raise-cable', [[18, 12], [18, 12], [18, 12], [18, 12], [13.5, 17], [13.5, 17]]],
    ['seated-row-machine', [[59, 12], [59, 12], [68, 9], [68, 11]]],
    ['triceps-extension-cable', [[59, 12], [63.5, 9], [45, 16]]],
    ['behind-the-back-curl-cable', [[35, 8], [35, 8], [32, 9]]],
    ['reverse-curl-barbell', [[30, 10], [20, 20], [20, 20]]],
  ]],
];

const rid = () => Math.random().toString(36).slice(2, 12);

export function seedRoutineList(): Routine[] {
  return DATA.map(([name, exs]) => ({
    name,
    notes: '',
    updatedAt: Date.now(),
    exercises: exs.map(([exerciseId, sets]) => ({
      id: rid(),
      exerciseId,
      name: BUILT_IN.find((e) => e.id === exerciseId)?.name ?? exerciseId,
      restSeconds: 0,
      sets: sets.map(([kg, reps]) => ({ kind: 'normal' as const, kg, reps })),
    })),
  }));
}

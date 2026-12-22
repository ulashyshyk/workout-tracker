/** How an exercise is measured, which decides the columns you fill in. */
export type Kind = 'lift' | 'bodyweight' | 'hold' | 'cardio';

export type Muscle =
  | 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Legs' | 'Core' | 'Full Body' | 'Cardio';

/** How a cardio exercise reports its speed. */
export type PaceStyle = 'pace' | 'speed' | 'per500' | 'per100' | 'none';

export interface Exercise {
  id: string;
  name: string;
  kind: Kind;
  muscle: Muscle;
  /** Cardio only. */
  pace?: PaceStyle;
  /** Extra words that should find this exercise in search. */
  also?: string;
  custom?: true;
  /** Hidden from the picker, kept so old workouts still show its name. */
  archived?: true;
}

/** Everything is stored in kilograms, meters and seconds, and shown in the chosen units. */
export interface SetEntry {
  id: string;
  warmup?: boolean;
  done?: boolean;
  /** When it was ticked, in ms. */
  doneAt?: number;
  /** True once you type into it, so later edits elsewhere leave it alone. */
  edited?: boolean;
  /** For bodyweight sets this is added weight; negative means assistance. */
  kg: number | null;
  reps: number | null;
  meters: number | null;
  seconds: number | null;
}

export type SetField = 'kg' | 'reps' | 'meters' | 'seconds';

export interface WorkoutEntry {
  id: string;
  exerciseId: string;
  sets: SetEntry[];
}

export interface Workout {
  id: string;
  name: string;
  routineId?: string;
  startedAt: number;
  /** 0 while the workout is still going. */
  endedAt: number;
  note?: string;
  entries: WorkoutEntry[];
}

export interface RoutineEntry {
  id: string;
  exerciseId: string;
  warmups: number;
  sets: number;
}

export interface Routine {
  id: string;
  name: string;
  order: number;
  entries: RoutineEntry[];
}

export interface WeighIn {
  /** Local calendar day, YYYY-MM-DD. One entry per day. */
  day: string;
  kg: number;
}

export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi';

export interface Settings {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  /** False until the first-run screen has been answered. */
  welcomed: boolean;
  lastBackupAt?: number;
  /** Finished workouts at the time of the last backup or "Not Now". */
  backupMark?: number;
}

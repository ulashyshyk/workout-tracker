import type { Exercise, Kind, Muscle, PaceStyle, Routine, SetEntry, Settings, WeighIn, Workout } from './types.ts';
import { MUSCLES } from './library.ts';
import { uid } from './id.ts';

/** Everything you've saved, apart from a workout still in progress. */
export interface Data {
  settings: Settings;
  /** Only the exercises you made. */
  exercises: Exercise[];
  /** Notes pinned to an exercise, by exercise id. */
  notes: Record<string, string>;
  routines: Routine[];
  workouts: Workout[];
  weighIns: WeighIn[];
}

const APP = 'workout-tracker';
const VERSION = 1;

export const writeBackup = (data: Data, now: Date): string =>
  JSON.stringify({ app: APP, version: VERSION, exportedAt: now.toISOString(), ...data }, null, 1);

type BackupResult = { ok: true; data: Data; exportedAt: number | null; skipped: number } | { ok: false; reason: string };

type Raw = Record<string, unknown>;
const isObject = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x);
const list = (x: unknown) => (Array.isArray(x) ? x : []);
const text = (x: unknown, max = 200) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined);
const number = (x: unknown, min: number, max: number) => (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null);
const count = (x: unknown) => Math.round(number(x, 0, 50) ?? 0);
const oneOf = <T extends string>(x: unknown, options: readonly T[]) => options.find((o) => o === x);
const realDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  return date.getMonth() === m - 1 && date.getDate() === d;
};

const KINDS: Kind[] = ['lift', 'bodyweight', 'hold', 'cardio'];
const PACES: PaceStyle[] = ['pace', 'speed', 'per500', 'per100', 'none'];

function readSet(x: unknown): SetEntry | null {
  if (!isObject(x)) return null;
  return {
    id: text(x.id) ?? uid(),
    ...(x.warmup === true && { warmup: true }),
    ...(x.done === true && { done: true }),
    ...(x.edited === true && { edited: true }),
    ...(typeof x.doneAt === 'number' && { doneAt: x.doneAt }),
    kg: number(x.kg, -2000, 5000),
    reps: number(x.reps, 0, 100_000),
    meters: number(x.meters, 0, 10_000_000),
    seconds: number(x.seconds, 0, 1_000_000),
  };
}

/** Reads one workout, or null if it isn't usable. Also used for the workout in progress. */
export function readWorkout(x: unknown): Workout | null {
  if (!isObject(x)) return null;
  const id = text(x.id);
  const startedAt = number(x.startedAt, 1, 8.64e15);
  if (!id || !startedAt) return null;
  return {
    id,
    name: text(x.name) ?? 'Workout',
    ...(text(x.routineId) && { routineId: text(x.routineId) }),
    startedAt,
    endedAt: number(x.endedAt, 0, 8.64e15) ?? startedAt,
    ...(text(x.note, 5000) && { note: text(x.note, 5000) }),
    entries: list(x.entries).flatMap((e) => {
      const exerciseId = isObject(e) && text(e.exerciseId);
      return exerciseId
        ? [{ id: text(e.id) ?? uid(), exerciseId, sets: list(e.sets).map(readSet).filter((s) => s !== null) }]
        : [];
    }),
  };
}

function readRoutine(x: unknown, i: number): Routine | null {
  const id = isObject(x) && text(x.id);
  if (!isObject(x) || !id) return null;
  return {
    id,
    name: text(x.name) ?? 'Routine',
    order: number(x.order, -1e9, 1e9) ?? i,
    entries: list(x.entries).flatMap((e) => {
      const exerciseId = isObject(e) && text(e.exerciseId);
      return exerciseId ? [{ id: text(e.id) ?? uid(), exerciseId, warmups: count(e.warmups), sets: count(e.sets) }] : [];
    }),
  };
}

function readExercise(x: unknown): Exercise | null {
  if (!isObject(x)) return null;
  const id = text(x.id);
  const name = text(x.name, 60);
  const kind = oneOf(x.kind, KINDS);
  if (!id || !name || !kind) return null;
  const pace = oneOf(x.pace, PACES);
  return {
    id, name, kind,
    muscle: oneOf<Muscle>(x.muscle, MUSCLES) ?? 'Full Body',
    ...(kind === 'cardio' && { pace: pace ?? 'pace' }),
    custom: true,
    ...(x.archived === true && { archived: true }),
  };
}

function readWeighIn(x: unknown): WeighIn | null {
  if (!isObject(x) || typeof x.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(x.day) || !realDay(x.day)) return null;
  const kg = number(x.kg, 1, 1000);
  return kg ? { day: x.day, kg } : null;
}

/** Checks a backup file field by field, so a damaged or edited file can't break the app. */
export function readBackup(json: string): BackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, reason: "This file isn't a workout backup, or it was cut short." };
  }
  if (!isObject(raw) || raw.app !== APP || typeof raw.version !== 'number') return { ok: false, reason: "This file isn't a workout backup." };
  if (raw.version > VERSION) {
    return { ok: false, reason: 'This backup comes from a newer version of the app. Open the app while online to update it, then try again.' };
  }
  let skipped = 0;
  const read = <T,>(x: unknown, one: (v: unknown, i: number) => T | null): T[] =>
    list(x).flatMap((v, i) => {
      const item = one(v, i);
      if (item === null) skipped++;
      return item === null ? [] : [item];
    });
  const s = isObject(raw.settings) ? raw.settings : {};
  const when = Date.parse(String(raw.exportedAt));
  const data: Data = {
    settings: {
      weightUnit: oneOf(s.weightUnit, ['kg', 'lb'] as const) ?? 'kg',
      distanceUnit: oneOf(s.distanceUnit, ['km', 'mi'] as const) ?? 'km',
      welcomed: true,
    },
    exercises: read(raw.exercises, readExercise),
    notes: Object.fromEntries(
      Object.entries(isObject(raw.notes) ? raw.notes : {}).flatMap(([id, note]) => (text(note, 500) ? [[id, text(note, 500)!]] : [])),
    ),
    routines: read(raw.routines, readRoutine),
    workouts: read(raw.workouts, (x) => {
      const w = readWorkout(x);
      return w?.endedAt ? w : null;
    }),
    weighIns: read(raw.weighIns, readWeighIn),
  };
  return { ok: true, data, exportedAt: Number.isNaN(when) ? null : when, skipped };
}

/** Adds what's in the file to what's on the phone. Where both have the same item, the file wins. */
export function mergeData(mine: Data, file: Data): Data {
  const byKey = <T,>(a: T[], b: T[], key: (x: T) => string) => [...new Map([...a, ...b].map((x) => [key(x), x])).values()];
  return {
    settings: { ...mine.settings, weightUnit: file.settings.weightUnit, distanceUnit: file.settings.distanceUnit, welcomed: true },
    exercises: byKey(mine.exercises, file.exercises, (x) => x.id),
    notes: { ...mine.notes, ...file.notes },
    routines: byKey(mine.routines, file.routines, (x) => x.id).sort((a, b) => a.order - b.order),
    workouts: byKey(mine.workouts, file.workouts, (x) => x.id).sort((a, b) => b.startedAt - a.startedAt),
    weighIns: byKey(mine.weighIns, file.weighIns, (x) => x.day).sort((a, b) => (a.day < b.day ? -1 : 1)),
  };
}

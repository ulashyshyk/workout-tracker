import { useSyncExternalStore } from 'react';
import type { Exercise, Routine, Settings, WeighIn, Workout } from '../model/types.ts';
import { mergeData, readWorkout, type Data } from '../model/backup.ts';
import { LIBRARY, type Starter } from '../model/library.ts';
import { buildIndex, type Index, type Session } from '../model/stats.ts';
import { finishWorkout, newWorkout, plannedSets, routineEntries } from '../model/workouts.ts';
import { uid } from '../model/id.ts';
import * as db from './db.ts';

interface State {
  status: 'loading' | 'ready' | 'failed';
  /** The last save didn't reach the phone's storage. */
  unsaved: boolean;
  settings: Settings;
  /** Built-in exercises plus your own. */
  exercises: Map<string, Exercise>;
  custom: Exercise[];
  notes: Record<string, string>;
  routines: Routine[];
  /** Finished workouts, newest first. */
  workouts: Workout[];
  /** Oldest first. */
  weighIns: WeighIn[];
  /** The workout in progress. */
  active: Workout | null;
}

const ACTIVE = 'workout-tracker:active';

function guessSettings(): Settings {
  let region = '';
  try {
    region = new Intl.Locale(navigator.language).maximize().region ?? '';
  } catch { /* keep the metric default */ }
  return {
    weightUnit: ['US', 'CA', 'LR'].includes(region) ? 'lb' : 'kg',
    distanceUnit: ['US', 'GB', 'LR'].includes(region) ? 'mi' : 'km',
    welcomed: false,
  };
}

const withLibrary = (custom: Exercise[]) => new Map([...LIBRARY, ...custom].map((e) => [e.id, e]));

let state: State = {
  status: 'loading', unsaved: false, settings: guessSettings(),
  exercises: withLibrary([]), custom: [], notes: {}, routines: [], workouts: [], weighIns: [], active: null,
};
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };

export const getState = () => state;
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((f) => f());
}
/** Pick one field per call: returning a new object each time would re-render forever. */
export const useApp = <T,>(pick: (s: State) => T): T => useSyncExternalStore(subscribe, () => pick(state));

let indexed: { workouts: Workout[]; exercises: Map<string, Exercise>; index: Index } | null = null;
/** Sessions and records for every exercise, rebuilt only when workouts change. */
function getIndex(): Index {
  const { workouts, exercises } = state;
  if (indexed?.workouts !== workouts || indexed.exercises !== exercises) indexed = { workouts, exercises, index: buildIndex(workouts, exercises) };
  return indexed.index;
}
export const useIndex = (): Index => useApp(getIndex);

const NO_SESSIONS: Session[] = [];
export const sessionsOf = (index: Index, exerciseId: string) => index.sessions.get(exerciseId) ?? NO_SESSIONS;
export const lastSession = (exerciseId: string): Session | undefined => sessionsOf(getIndex(), exerciseId).at(-1);

export const exerciseOf = (exercises: Map<string, Exercise>, id: string): Exercise =>
  exercises.get(id) ?? { id, name: 'Unknown Exercise', kind: 'lift', muscle: 'Full Body', archived: true };

/* ---- Loading and saving ---- */

export async function load() {
  set({ status: 'loading' });
  try {
    const got = await db.loadAll();
    set({
      status: 'ready',
      settings: { ...guessSettings(), ...got.settings },
      custom: got.exercises,
      exercises: withLibrary(got.exercises),
      notes: got.notes,
      routines: got.routines.sort((a, b) => a.order - b.order),
      workouts: got.workouts.sort((a, b) => b.startedAt - a.startedAt),
      weighIns: got.weighIns.sort((a, b) => (a.day < b.day ? -1 : 1)),
      active: readActive(),
    });
  } catch {
    set({ status: 'failed' });
  }
}

const saving = (p: Promise<void>) => { p.catch(() => set({ unsaved: true })); };

const currentData = (): Data => ({
  settings: state.settings, exercises: state.custom, notes: state.notes,
  routines: state.routines, workouts: state.workouts, weighIns: state.weighIns,
});
export const backupData = currentData;

/** After a failed save, write everything in memory again. */
export async function saveAgain(): Promise<boolean> {
  try {
    await db.replaceAll(currentData());
    set({ unsaved: false });
    return true;
  } catch {
    return false;
  }
}

/* ---- The workout in progress ----
   Kept in localStorage, which saves at once: iOS can close the app the moment you lock the phone. */

function readActive(): Workout | null {
  try {
    const raw = localStorage.getItem(ACTIVE);
    return raw ? readWorkout(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function setActive(active: Workout | null) {
  try {
    if (active) localStorage.setItem(ACTIVE, JSON.stringify(active));
    else localStorage.removeItem(ACTIVE);
  } catch { /* still in memory */ }
  set({ active });
}

export const updateActive = (change: (w: Workout) => Workout) => { if (state.active) setActive(change(state.active)); };
export const discardActive = () => setActive(null);
export const startBlank = () => setActive(newWorkout(Date.now()));

/** A new entry for a workout, with sets filled in from last time. */
export const plannedEntry = (exerciseId: string, want?: { warmups: number; sets: number }) => ({
  id: uid(), exerciseId, sets: plannedSets(lastSession(exerciseId), exerciseOf(state.exercises, exerciseId).kind, want),
});

export function startRoutine(r: Routine) {
  setActive({
    ...newWorkout(Date.now()), name: r.name, routineId: r.id,
    entries: r.entries.map((e) => plannedEntry(e.exerciseId, { warmups: e.warmups, sets: e.sets })),
  });
}

/** Starts a workout with the same exercises and set counts as an old one. */
export function startAgain(w: Workout) {
  setActive({
    ...newWorkout(Date.now()), name: w.name, routineId: w.routineId,
    entries: routineEntries(w).map((e) => plannedEntry(e.exerciseId, { warmups: e.warmups, sets: e.sets })),
  });
}

/** Saves the workout in progress. It stays in progress if the save fails, so nothing is lost. */
export async function finishActive(): Promise<Workout | null> {
  if (!state.active) return null;
  const done = finishWorkout(state.active, Date.now());
  try {
    await db.put('workouts', done);
  } catch {
    return null;
  }
  set({ workouts: [done, ...state.workouts.filter((x) => x.id !== done.id)].sort((a, b) => b.startedAt - a.startedAt) });
  setActive(null);
  askToKeepData();
  return done;
}

/* ---- Everything else ---- */

export function saveWorkout(w: Workout) {
  set({ workouts: [w, ...state.workouts.filter((x) => x.id !== w.id)].sort((a, b) => b.startedAt - a.startedAt) });
  saving(db.put('workouts', w));
}

export function deleteWorkout(id: string) {
  set({ workouts: state.workouts.filter((w) => w.id !== id) });
  saving(db.remove('workouts', id));
}

export function saveRoutine(r: Routine) {
  const known = state.routines.some((x) => x.id === r.id);
  set({ routines: known ? state.routines.map((x) => (x.id === r.id ? r : x)) : [...state.routines, r] });
  saving(db.put('routines', r));
}

export const newRoutineOrder = () => Math.max(-1, ...state.routines.map((r) => r.order)) + 1;

export function deleteRoutine(id: string) {
  set({ routines: state.routines.filter((r) => r.id !== id) });
  saving(db.remove('routines', id));
}

export function orderRoutines(routines: Routine[]) {
  const next = routines.map((r, order) => ({ ...r, order }));
  set({ routines: next });
  saving(db.put('routines', ...next));
}

export function addStarter(s: Starter) {
  const first = newRoutineOrder();
  const added = s.routines.map((r, i): Routine => ({
    id: uid(), name: r.name, order: first + i,
    entries: r.exercises.map(([exerciseId, sets]) => ({ id: uid(), exerciseId, warmups: 0, sets })),
  }));
  set({ routines: [...state.routines, ...added] });
  saving(db.put('routines', ...added));
}

export function saveExercise(e: Exercise) {
  const custom = [...state.custom.filter((x) => x.id !== e.id), e];
  set({ custom, exercises: withLibrary(custom) });
  saving(db.put('exercises', e));
}

/** An exercise that appears in a saved workout is only hidden, so its history keeps its name. */
export function deleteExercise(id: string) {
  const e = state.custom.find((x) => x.id === id);
  if (!e) return;
  const routines = state.routines.map((r) => ({ ...r, entries: r.entries.filter((x) => x.exerciseId !== id) }));
  const changed = routines.filter((r, i) => r.entries.length !== state.routines[i].entries.length);
  if (changed.length) {
    set({ routines });
    saving(db.put('routines', ...changed));
  }
  const used = getIndex().sessions.has(id) || state.active?.entries.some((x) => x.exerciseId === id);
  if (used) return saveExercise({ ...e, archived: true });
  const custom = state.custom.filter((x) => x.id !== id);
  set({ custom, exercises: withLibrary(custom) });
  saving(db.remove('exercises', id));
}

export function saveNote(exerciseId: string, note: string) {
  const { [exerciseId]: _, ...rest } = state.notes;
  const notes = note.trim() ? { ...rest, [exerciseId]: note } : rest;
  set({ notes });
  saving(db.putValue('notes', notes));
}

export function saveWeighIn(w: WeighIn, replaces?: string) {
  const rest = state.weighIns.filter((x) => x.day !== w.day && x.day !== replaces);
  set({ weighIns: [...rest, w].sort((a, b) => (a.day < b.day ? -1 : 1)) });
  if (replaces && replaces !== w.day) saving(db.remove('weighIns', replaces));
  saving(db.put('weighIns', w));
  askToKeepData();
}

export function deleteWeighIn(day: string) {
  set({ weighIns: state.weighIns.filter((x) => x.day !== day) });
  saving(db.remove('weighIns', day));
}

export function saveSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  set({ settings });
  saving(db.putValue('settings', settings));
}

export async function restore(file: Data, madeAt: number | null): Promise<boolean> {
  const data = mergeData(currentData(), file);
  // What came from the file is backed up already, so only newer workouts count towards the reminder.
  data.settings.backupMark = file.workouts.length;
  data.settings.lastBackupAt = Math.max(data.settings.lastBackupAt ?? 0, madeAt ?? 0) || undefined;
  try {
    await db.replaceAll(data);
  } catch {
    return false;
  }
  const { exercises: custom, ...rest } = data;
  set({ ...rest, custom, exercises: withLibrary(custom), unsaved: false });
  return true;
}

export async function eraseAll(): Promise<boolean> {
  const { weightUnit, distanceUnit } = state.settings;
  const settings: Settings = { weightUnit, distanceUnit, welcomed: true };
  try {
    await db.replaceAll({ settings, exercises: [], notes: {}, routines: [], workouts: [], weighIns: [] });
  } catch {
    return false;
  }
  setActive(null);
  set({ settings, custom: [], exercises: withLibrary([]), notes: {}, routines: [], workouts: [], weighIns: [], unsaved: false });
  return true;
}

let asked = false;
/** Asks the browser not to clear our storage when the phone runs low on space. */
function askToKeepData() {
  if (asked) return;
  asked = true;
  navigator.storage?.persist?.().catch(() => {});
}

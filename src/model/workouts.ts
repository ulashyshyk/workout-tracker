import type { Kind, RoutineEntry, SetEntry, Workout } from './types.ts';
import type { Session } from './stats.ts';
import { uid } from './id.ts';
import { partOfDay } from './dates.ts';

const blankSet = (): SetEntry => ({ id: uid(), kg: null, reps: null, meters: null, seconds: null });

/**
 * Sets for an exercise you're about to do, filled in with what you did last time.
 * Without `want` you get as many sets as last time.
 */
export function plannedSets(last: Session | undefined, kind: Kind, want?: { warmups: number; sets: number }): SetEntry[] {
  const warm = last?.sets.filter((s) => s.warmup) ?? [];
  const work = last?.sets.filter((s) => !s.warmup) ?? [];
  const fill = (from: SetEntry[], count: number, warmup: boolean) =>
    Array.from({ length: count }, (_, i): SetEntry => {
      const s = from[Math.min(i, from.length - 1)];
      return {
        ...blankSet(),
        ...(warmup && { warmup: true }),
        ...(s && { kg: s.kg, reps: s.reps, meters: s.meters, seconds: s.seconds }),
      };
    });
  return [
    ...fill(warm, want?.warmups ?? warm.length, true),
    ...fill(work, want?.sets ?? (work.length || (kind === 'cardio' ? 1 : 3)), false),
  ];
}

/** What to show under "Last time" for each set, matching warm-ups with warm-ups. */
export function lastTime(last: Session | undefined, sets: SetEntry[]): (SetEntry | undefined)[] {
  const seen = { warm: 0, work: 0 };
  return sets.map((s) => {
    const pool = last?.sets.filter((x) => !!x.warmup === !!s.warmup) ?? [];
    return pool[s.warmup ? seen.warm++ : seen.work++];
  });
}

/**
 * After you change a set, later ones you haven't touched follow along: those that had the
 * same weight take the new one, and blanks are filled in.
 */
export function carryForward(sets: SetEntry[], id: string, before: SetEntry): SetEntry[] {
  const at = sets.findIndex((s) => s.id === id);
  const now = sets[at];
  if (!now) return sets;
  return sets.map((s, i) => {
    if (i <= at || s.done || s.edited || !!s.warmup !== !!now.warmup) return s;
    const next = { ...s };
    if (now.kg !== before.kg && (s.kg === null || s.kg === before.kg)) next.kg = now.kg;
    for (const f of ['reps', 'meters', 'seconds'] as const) if (s[f] === null) next[f] = now[f];
    return next;
  });
}

/** One more set, starting from the numbers of the set above it. */
export function extraSet(sets: SetEntry[]): SetEntry {
  const from = sets.findLast((s) => !s.warmup);
  return { ...blankSet(), ...(from && { kg: from.kg, reps: from.reps, meters: from.meters, seconds: from.seconds }) };
}

export const newWorkout = (now: number): Workout => ({
  id: uid(), name: `${partOfDay(now)} Workout`, startedAt: now, endedAt: 0, entries: [],
});

const HOUR = 3_600_000;

/** Keeps the ticked sets and stamps the end. Forgetting to press Finish shouldn't record a 9-hour workout. */
export function finishWorkout(w: Workout, now: number): Workout {
  const ticks = w.entries.flatMap((e) => e.sets.filter((s) => s.done).map((s) => s.doneAt ?? 0));
  const lastTick = Math.max(0, ...ticks);
  const end = lastTick && now - lastTick > HOUR ? lastTick : now;
  return { ...cleaned(w, true), endedAt: Math.max(end, w.startedAt) };
}

/** Drops the fields that only matter while editing, and any exercise left with no sets. */
export function cleaned(w: Workout, tickedOnly: boolean): Workout {
  return {
    ...w,
    name: w.name.trim() || 'Workout',
    note: w.note?.trim() || undefined,
    entries: w.entries
      .map((e) => ({
        ...e,
        sets: e.sets.filter((s) => s.done || !tickedOnly).map((s): SetEntry => ({
          id: s.id, ...(s.warmup && { warmup: true }), kg: s.kg, reps: s.reps, meters: s.meters, seconds: s.seconds,
        })),
      }))
      .filter((e) => e.sets.length),
  };
}

/** Opens a finished workout for editing: every saved set starts ticked. */
export const reopened = (w: Workout): Workout => ({
  ...w,
  entries: w.entries.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: true })) })),
});

/** The exercises and set counts of a workout, ready to become a routine. */
export const routineEntries = (w: Workout): RoutineEntry[] =>
  w.entries.filter((e) => e.sets.length).map((e) => {
    const warmups = e.sets.filter((s) => s.warmup).length;
    return { id: uid(), exerciseId: e.exerciseId, warmups, sets: e.sets.length - warmups };
  });

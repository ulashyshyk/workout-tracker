import type { DistanceUnit, Exercise, PaceStyle, RoutineEntry, SetEntry, SetField, WeighIn, Workout } from './types.ts';
import { clock, distance, duration, num, paceLabel, weight, type Units } from './units.ts';
import { dayTime } from './dates.ts';

/** The columns each kind of exercise has, in order. */
export const FIELDS: Record<Exercise['kind'], [SetField, SetField]> = {
  lift: ['kg', 'reps'],
  bodyweight: ['kg', 'reps'],
  hold: ['kg', 'seconds'],
  cardio: ['meters', 'seconds'],
};

/** The first field still needed before a set can count, or null when it is complete. */
export function missingField(set: SetEntry, kind: Exercise['kind']): SetField | null {
  switch (kind) {
    case 'lift': return set.kg === null ? 'kg' : set.reps ? null : 'reps';
    case 'bodyweight': return set.reps ? null : 'reps';
    case 'hold': return set.seconds ? null : 'seconds';
    case 'cardio': return set.seconds || set.meters ? null : 'seconds';
  }
}

/** Epley: the usual estimate of a one-rep max. */
export const estimateMax = (kg: number, reps: number) => (reps <= 0 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30));

export type RecordKey = 'weight' | 'max' | 'reps' | 'added' | 'hold' | 'distance' | 'time' | 'pace';

export const RECORD_NAME: Record<RecordKey, string> = {
  weight: 'Heaviest weight',
  max: 'Estimated 1-rep max',
  reps: 'Most reps in a set',
  added: 'Heaviest added weight',
  hold: 'Longest hold',
  distance: 'Longest distance',
  time: 'Longest time',
  pace: 'Fastest pace',
};

export const recordName = (key: RecordKey, style?: PaceStyle) =>
  key === 'pace' && style === 'speed' ? 'Fastest speed' : RECORD_NAME[key];

/** Short efforts would always hold the pace record, so a set must cover at least this far. */
const PACE_MIN: Record<PaceStyle, number> = { pace: 1000, speed: 1000, per500: 500, per100: 100, none: Infinity };

/** What one set scores in each record it can count towards. Warm-ups never count. */
export function setScores(set: SetEntry, ex: Exercise): Partial<Record<RecordKey, number>> {
  if (set.warmup) return {};
  const { kg, reps, meters, seconds } = set;
  switch (ex.kind) {
    case 'lift': return kg && reps ? { weight: kg, max: estimateMax(kg, reps) } : {};
    case 'bodyweight': {
      if (!reps) return {};
      // Assisted sets are easier than bodyweight, so they don't set rep records.
      return { ...((kg ?? 0) >= 0 && { reps }), ...((kg ?? 0) > 0 && { added: kg! }) };
    }
    case 'hold': return seconds ? { hold: seconds, ...((kg ?? 0) > 0 && { added: kg! }) } : {};
    case 'cardio': {
      const style = ex.pace ?? 'pace';
      return {
        ...(meters && { distance: meters }),
        ...(seconds && { time: seconds }),
        ...(meters && seconds && meters >= PACE_MIN[style] - 1e-6 && { pace: seconds / meters }),
      };
    }
  }
}

const beats = (key: RecordKey, a: number, b: number) => (key === 'pace' ? a < b * (1 - 1e-9) : a > b * (1 + 1e-9));

export function recordText(key: RecordKey, value: number, ex: Exercise, u: Units): string {
  switch (key) {
    case 'weight': case 'added': return weight(value, u.weightUnit);
    case 'max': return weight(value, u.weightUnit, 1);
    case 'reps': return `${num(value)} ${value === 1 ? 'rep' : 'reps'}`;
    case 'hold': case 'time': return clock(value);
    case 'distance': return distance(value, u.distanceUnit, ex.pace);
    case 'pace': return paceLabel(value, ex.pace ?? 'pace', u.distanceUnit);
  }
}

interface Best { value: number; at: number; workoutId: string; set: SetEntry }
export interface RecordHit { exerciseId: string; key: RecordKey; value: number; previous: number }

/** Everything done for one exercise in one workout. */
export interface Session { workoutId: string; at: number; sets: SetEntry[] }

export interface Index {
  sessions: Map<string, Session[]>;
  bests: Map<string, Partial<Record<RecordKey, Best>>>;
  hits: Map<string, RecordHit[]>;
}

/** One pass over every workout, oldest first, collecting sessions and records along the way. */
export function buildIndex(workouts: Workout[], exercises: Map<string, Exercise>): Index {
  const index: Index = { sessions: new Map(), bests: new Map(), hits: new Map() };
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    const today = new Map<string, SetEntry[]>();
    for (const entry of w.entries) {
      if (entry.sets.length) today.set(entry.exerciseId, [...(today.get(entry.exerciseId) ?? []), ...entry.sets]);
    }
    const hits: RecordHit[] = [];
    for (const [exerciseId, sets] of today) {
      const sessions = index.sessions.get(exerciseId) ?? [];
      index.sessions.set(exerciseId, sessions);
      const ex = exercises.get(exerciseId);
      if (ex) {
        const best = index.bests.get(exerciseId) ?? {};
        index.bests.set(exerciseId, best);
        const before = { ...best };
        for (const set of sets) {
          for (const [key, value] of Object.entries(setScores(set, ex)) as [RecordKey, number][]) {
            const held = best[key];
            if (!held || beats(key, value, held.value)) best[key] = { value, at: w.startedAt, workoutId: w.id, set };
          }
        }
        // The first time you do something isn't a record, so only improvements are reported.
        for (const key of Object.keys(best) as RecordKey[]) {
          const old = before[key];
          if (old && best[key] !== old) hits.push({ exerciseId, key, value: best[key]!.value, previous: old.value });
        }
      }
      sessions.push({ workoutId: w.id, at: w.startedAt, sets });
    }
    if (hits.length) index.hits.set(w.id, hits);
  }
  return index;
}

/** The heaviest weight lifted for at least 1, 3, 5... reps. A weight is listed once, at the most reps it was lifted for. */
export function repRecords(sessions: Session[]): { reps: number; kg: number; at: number }[] {
  const out: { reps: number; kg: number; at: number }[] = [];
  for (const reps of [1, 3, 5, 8, 10, 12, 15]) {
    let best: { reps: number; kg: number; at: number } | null = null;
    for (const s of sessions) {
      for (const set of s.sets) {
        if (!set.warmup && set.kg && (set.reps ?? 0) >= reps && (!best || set.kg > best.kg)) best = { reps, kg: set.kg, at: s.at };
      }
    }
    if (best) out.push(best);
  }
  return out.filter((r, i) => r.kg !== out[i + 1]?.kg);
}

/** Map.groupBy, which iPhones only have from iOS 17.4. */
export function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = out.get(k);
    if (group) group.push(item);
    else out.set(k, [item]);
  }
  return out;
}

const sum = (sets: SetEntry[], f: (s: SetEntry) => number) => sets.reduce((t, s) => t + f(s), 0);
const work = (s: Session) => s.sets.filter((x) => !x.warmup);
const top = (values: number[]) => (values.length ? Math.max(...values) : null);

export interface Metric {
  id: string;
  label: string;
  /** Spoken and shown above the chart. */
  title: string;
  of: (s: Session) => number | null;
  text: (v: number) => string;
  /** Axis labels, without units. */
  axis: (v: number) => string;
  /** Turns a stored value into the unit the axis counts in, so ticks land on round numbers. */
  scale: number;
  /** Lower is better, so the chart runs upside down. */
  inverted?: boolean;
  time?: boolean;
}

/** What can be charted for an exercise, most useful first. */
export function metricsFor(ex: Exercise, sessions: Session[], u: Units): Metric[] {
  const kgScale = u.weightUnit === 'kg' ? 1 : 1 / 0.45359237;
  const plain = (v: number) => num(v, 2);
  const kgText = (v: number) => weight(v, u.weightUnit, 1);
  const best = (key: RecordKey) => (s: Session) => top(s.sets.map((x) => setScores(x, ex)[key]).filter((v) => v !== undefined));
  const hasAdded = sessions.some((s) => s.sets.some((x) => !x.warmup && (x.kg ?? 0) > 0));
  const added: Metric = { id: 'added', label: 'Added', title: 'Heaviest added weight', of: best('added'), text: kgText, axis: plain, scale: kgScale };

  switch (ex.kind) {
    case 'lift': return [
      { id: 'max', label: 'Est. 1RM', title: 'Estimated 1-rep max', of: best('max'), text: kgText, axis: plain, scale: kgScale },
      { id: 'weight', label: 'Heaviest', title: 'Heaviest weight', of: best('weight'), text: (v) => weight(v, u.weightUnit), axis: plain, scale: kgScale },
      { id: 'volume', label: 'Volume', title: 'Total weight moved', of: (s) => sum(work(s), (x) => (x.kg ?? 0) * (x.reps ?? 0)) || null, text: (v) => weight(v, u.weightUnit, 0), axis: plain, scale: kgScale },
    ];
    case 'bodyweight': return [
      { id: 'reps', label: 'Best Set', title: 'Most reps in a set', of: best('reps'), text: (v) => recordText('reps', v, ex, u), axis: plain, scale: 1 },
      { id: 'total', label: 'Total', title: 'Total reps', of: (s) => sum(work(s), (x) => x.reps ?? 0) || null, text: (v) => recordText('reps', v, ex, u), axis: plain, scale: 1 },
      ...(hasAdded ? [added] : []),
    ];
    case 'hold': return [
      { id: 'hold', label: 'Longest', title: 'Longest hold', of: best('hold'), text: clock, axis: clock, scale: 1, time: true },
      { id: 'total', label: 'Total', title: 'Total time held', of: (s) => sum(work(s), (x) => x.seconds ?? 0) || null, text: clock, axis: clock, scale: 1, time: true },
      ...(hasAdded ? [added] : []),
    ];
    case 'cardio': return cardioMetrics(ex, sessions, u);
  }
}

function cardioMetrics(ex: Exercise, sessions: Session[], u: Units): Metric[] {
  const style = ex.pace ?? 'pace';
  const total = (f: 'meters' | 'seconds') => (s: Session) => sum(work(s), (x) => x[f] ?? 0) || null;
  const inMeters = style === 'per500' || style === 'per100';
  const perUnit = metersPer(style, u.distanceUnit);
  const time: Metric = { id: 'time', label: 'Time', title: 'Total time', of: total('seconds'), text: clock, axis: clock, scale: 1, time: true };
  if (!sessions.some((s) => s.sets.some((x) => x.meters))) return [time];
  return [
    { id: 'distance', label: 'Distance', title: 'Total distance', of: total('meters'), text: (v) => distance(v, u.distanceUnit, style), axis: (v) => num(v, 2), scale: inMeters ? 1 : 1 / perUnit },
    ...(style === 'none' ? [] : [paceMetric(style, u.distanceUnit, perUnit)]),
    time,
  ];
}

const metersPer = (style: PaceStyle, unit: DistanceUnit) =>
  style === 'per500' ? 500 : style === 'per100' ? 100 : unit === 'km' ? 1000 : 1609.344;

/** Average over every set that has both a distance and a time. */
function paceMetric(style: PaceStyle, unit: DistanceUnit, perUnit: number): Metric {
  const average = (s: Session) => {
    const timed = work(s).filter((x) => x.meters && x.seconds);
    return timed.length ? sum(timed, (x) => x.seconds!) / sum(timed, (x) => x.meters!) : null;
  };
  if (style === 'speed') {
    const perHour = 3600 / perUnit;
    return {
      id: 'pace', label: 'Speed', title: 'Average speed',
      of: (s) => { const p = average(s); return p && perHour / p; },
      text: (v) => `${num(v, 1)} ${unit === 'km' ? 'km/h' : 'mph'}`, axis: (v) => num(v, 1), scale: 1,
    };
  }
  return {
    id: 'pace', label: 'Pace', title: 'Average pace', of: average, text: (v) => paceLabel(v, style, unit),
    axis: clock, scale: perUnit, inverted: true, time: true,
  };
}

interface Totals { sets: number; warmups: number; kg: number; meters: number; reps: number; ms: number }

export function totals(w: Workout, exercises: Map<string, Exercise>): Totals {
  const t: Totals = { sets: 0, warmups: 0, kg: 0, meters: 0, reps: 0, ms: Math.max(0, w.endedAt - w.startedAt) };
  for (const entry of w.entries) {
    const kind = exercises.get(entry.exerciseId)?.kind;
    for (const s of entry.sets) {
      if (s.warmup) { t.warmups++; continue; }
      t.sets++;
      if (kind === 'lift') t.kg += (s.kg ?? 0) * (s.reps ?? 0);
      if (kind === 'bodyweight') t.reps += s.reps ?? 0;
      if (kind === 'cardio') t.meters += s.meters ?? 0;
    }
  }
  return t;
}

/** Warm-ups are counted only when there was nothing else, so a workout never says "0 sets" after you ticked some. */
export const setCount = (t: Totals): { label: string; count: number } =>
  (t.sets || !t.warmups ? { label: 'Sets', count: t.sets } : { label: 'Warm-ups', count: t.warmups });

/** "52 min · 18 sets · 6,240 kg", which breaks between the parts and never inside one. */
export function totalsText(t: Totals, u: Units): string {
  const { label, count } = setCount(t);
  return [
    t.ms >= 30_000 ? duration(t.ms) : '',
    `${count} ${(count === 1 ? label.slice(0, -1) : label).toLowerCase()}`,
    t.kg ? weight(t.kg, u.weightUnit, 0) : '',
    t.meters ? distance(t.meters, u.distanceUnit) : '',
  ].filter(Boolean).map((part) => part.replaceAll(' ', '\u00a0')).join(' · ');
}

/** Each weigh-in with the average of the seven days ending on it, which hides day-to-day water weight. */
export function weightTrend(list: WeighIn[]): { t: number; kg: number; average: number }[] {
  const points = list.map((w) => ({ t: dayTime(w.day), kg: w.kg })).sort((a, b) => a.t - b.t);
  let start = 0;
  return points.map((p, i) => {
    while (p.t - points[start].t > 6.5 * 86_400_000) start++;
    const window = points.slice(start, i + 1);
    return { ...p, average: window.reduce((s, x) => s + x.kg, 0) / window.length };
  });
}

/** True when both have the same exercises in the same order with the same number of sets. */
export const samePlan = (a: RoutineEntry[], b: RoutineEntry[]) =>
  a.length === b.length && a.every((e, i) => e.exerciseId === b[i].exerciseId && e.warmups === b[i].warmups && e.sets === b[i].sets);

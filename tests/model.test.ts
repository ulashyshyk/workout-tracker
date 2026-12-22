import { describe, expect, it } from 'vitest';
import type { Exercise, Kind, SetEntry, Workout } from '../src/model/types.ts';
import { LIBRARY, matchScore, STARTERS } from '../src/model/library.ts';
import { buildIndex, estimateMax, metricsFor, missingField, repRecords, samePlan, totals, totalsText, weightTrend } from '../src/model/stats.ts';
import { carryForward, extraSet, finishWorkout, lastTime, newWorkout, plannedSets, reopened, routineEntries } from '../src/model/workouts.ts';
import { mergeData, readBackup, writeBackup, type Data } from '../src/model/backup.ts';
import { clock, distance, duration, fromKg, num, paceLabel, setBrief, setsText, setText, toKg, weight } from '../src/model/units.ts';
import { dayKey, dayTime, daysBetween, localInput, partOfDay, relativeDay } from '../src/model/dates.ts';

const exercises = new Map(LIBRARY.map((e) => [e.id, e]));
const kg = { weightUnit: 'kg', distanceUnit: 'km' } as const;
const lb = { weightUnit: 'lb', distanceUnit: 'mi' } as const;
const day = (n: number, h = 18) => new Date(2026, 2, n, h).getTime();

let n = 0;
const set = (p: Partial<SetEntry>): SetEntry => ({ id: `s${n++}`, kg: null, reps: null, meters: null, seconds: null, ...p });
const lift = (w: number, reps: number, more: Partial<SetEntry> = {}) => set({ kg: w, reps, ...more });
const workout = (at: number, entries: Record<string, SetEntry[]>, more: Partial<Workout> = {}): Workout => ({
  id: `w${n++}`, name: 'Test', startedAt: at, endedAt: at + 3_600_000,
  entries: Object.entries(entries).map(([exerciseId, sets]) => ({ id: `e${n++}`, exerciseId, sets })), ...more,
});

describe('units', () => {
  it('round-trips pounds exactly as typed', () => {
    for (let x = 0; x <= 700; x += 2.5) expect(num(fromKg(toKg(x, 'lb'), 'lb'), 2, false)).toBe(String(x));
  });
  it('shows a weight as it was typed, or rounded when it comes from the other unit', () => {
    expect(weight(62.25, 'kg')).toBe('62.25 kg');
    expect(weight(toKg(187.25, 'lb'), 'lb')).toBe('187.25 lb');
    expect(weight(82.5, 'lb')).toBe('181.9 lb');
    expect(weight(toKg(185, 'lb'), 'kg')).toBe('83.9 kg');
    expect(weight(toKg(-45, 'lb'), 'kg')).toBe('\u221220.4 kg');
    expect(weight(100, 'lb', 0)).toBe('220 lb');
    for (let x = 0; x <= 1000; x += 0.25) expect(weight(toKg(x, 'lb'), 'lb')).toBe(`${num(x)} lb`);
  });
  it('trims zeros and groups thousands', () => {
    expect(weight(82.5, 'kg')).toBe('82.5 kg');
    expect(weight(6240, 'kg')).toBe('6,240 kg');
    expect(num(-20)).toBe('\u221220');
    expect(num(-0.001)).toBe('0');
  });
  it('formats clocks and durations', () => {
    expect(clock(95)).toBe('1:35');
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(59.6)).toBe('1:00');
    expect(duration(52 * 60_000)).toBe('52 min');
    expect(duration(72 * 60_000)).toBe('1 h 12 min');
    expect(duration(59.8 * 60_000)).toBe('1 h');
  });
  it('reports speed the way each sport does', () => {
    expect(paceLabel(1560 / 5000, 'pace', 'km')).toBe('5:12 /km');
    expect(paceLabel(480 / 1609.344, 'pace', 'mi')).toBe('8:00 /mi');
    expect(paceLabel(3600 / 30000, 'speed', 'km')).toBe('30 km/h');
    expect(paceLabel(480 / 2000, 'per500', 'mi')).toBe('2:00 /500 m');
    expect(paceLabel(1200 / 1000, 'per100', 'km')).toBe('2:00 /100 m');
    expect(distance(2000, 'mi', 'per500')).toBe('2,000 m');
    expect(distance(5000, 'mi', 'pace')).toBe('3.11 mi');
  });
  it('writes sets for each kind of exercise', () => {
    expect(setText(lift(80, 8), 'lift', undefined, kg)).toBe('80 kg × 8');
    expect(setText(set({ reps: 1 }), 'bodyweight', undefined, kg)).toBe('1 rep');
    expect(setText(set({ reps: 6, kg: 10 }), 'bodyweight', undefined, kg)).toBe('+10 kg × 6');
    expect(setText(set({ reps: 6, kg: -20 }), 'bodyweight', undefined, kg)).toBe('\u221220 kg × 6');
    expect(setText(set({ seconds: 90 }), 'hold', undefined, kg)).toBe('1:30');
    expect(setText(set({ meters: 5200, seconds: 1570 }), 'cardio', 'pace', kg)).toBe('5.2 km · 26:10');
    const line = (sets: SetEntry[], kind: Kind) => setsText(sets, kind, 'pace', kg).replaceAll('\u00a0', ' ');
    expect(line([lift(115, 9), lift(115, 8), lift(120, 5)], 'lift')).toBe('115 kg × 9, 8, 120 kg × 5');
    expect(line([set({ reps: 12 }), set({ reps: 11 })], 'bodyweight')).toBe('12, 11 reps');
    expect(line([set({ reps: 12 }), set({ reps: 6, kg: 10 }), set({ reps: 5, kg: 10 })], 'bodyweight')).toBe('12 reps, +10 kg × 6, 5');
    expect(line([set({ seconds: 90 }), set({ seconds: 60 })], 'hold')).toBe('1:30, 1:00');
    expect(line([], 'lift')).toBe('');
    expect(setBrief(lift(1000, 8), 'lift', undefined, kg)).toBe('1000 × 8');
    expect(setBrief(set({ reps: 6, kg: 10 }), 'bodyweight', undefined, kg)).toBe('+10 × 6');
  });
});

describe('dates', () => {
  it('uses the local day', () => {
    const late = new Date(2026, 0, 31, 23, 50).getTime();
    expect(dayKey(late)).toBe('2026-01-31');
    expect(dayKey(dayTime('2026-01-31'))).toBe('2026-01-31');
    expect(localInput(late)).toBe('2026-01-31T23:50');
    expect(daysBetween(late, late + 20 * 60_000)).toBe(1);
  });
  it('names days relative to now', () => {
    const now = day(20);
    expect(relativeDay(day(20, 1), now)).toBe('Today');
    expect(relativeDay(day(19, 23), now)).toBe('Yesterday');
    expect(relativeDay(day(17), now)).toBe('3 days ago');
    expect(relativeDay(day(1), now)).toMatch(/Mar/);
  });
  it('names the part of the day', () => {
    expect([4, 8, 13, 19, 23].map((h) => partOfDay(day(1, h)))).toEqual(['Night', 'Morning', 'Afternoon', 'Evening', 'Night']);
  });
});

describe('library', () => {
  it('has unique ids and names, and starters that exist', () => {
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    expect(new Set(LIBRARY.map((e) => e.name.toLowerCase())).size).toBe(LIBRARY.length);
    for (const r of STARTERS.flatMap((s) => s.routines)) for (const [id] of r.exercises) expect(exercises.has(id), id).toBe(true);
  });
  const find = (q: string) =>
    LIBRARY.map((e) => ({ e, s: matchScore(e, q) })).filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.e.name);
  it('finds exercises the way people type them', () => {
    expect(find('bench')[0]).toBe('Bench Press');
    expect(find('pullup')[0]).toBe('Pull-Up');
    expect(find('pull up')[0]).toBe('Pull-Up');
    expect(find('PULL-UP')[0]).toBe('Pull-Up');
    expect(find('ohp')).toEqual(['Overhead Press']);
    expect(find('rdl')).toEqual(['Romanian Deadlift']);
    expect(find('squat')[0]).toBe('Squat');
    expect(find('run')).toContain('Running');
    expect(find('farmers')).toEqual(["Farmer's Carry"]);
    expect(find('zzz')).toEqual([]);
  });
});

describe('records', () => {
  it('estimates a one-rep max', () => {
    expect(estimateMax(100, 1)).toBe(100);
    expect(estimateMax(100, 10)).toBeCloseTo(133.33, 1);
  });

  it('reports improvements only, in date order, whatever order workouts arrive in', () => {
    const a = workout(day(1), { 'bench-press': [lift(80, 5)] });
    const b = workout(day(3), { 'bench-press': [lift(85, 5), lift(80, 5)] });
    const c = workout(day(5), { 'bench-press': [lift(85, 5)] });
    const index = buildIndex([c, a, b], exercises);
    expect(index.hits.has(a.id)).toBe(false);
    expect(index.hits.has(c.id)).toBe(false);
    expect(index.hits.get(b.id)!.map((h) => [h.key, h.previous])).toEqual([['weight', 80], ['max', estimateMax(80, 5)]]);
    expect(index.bests.get('bench-press')!.weight).toMatchObject({ value: 85, workoutId: b.id });
    expect(index.sessions.get('bench-press')!.map((s) => s.at)).toEqual([day(1), day(3), day(5)]);
  });

  it('ignores warm-ups and assisted reps', () => {
    const a = workout(day(1), { squat: [lift(100, 5)], 'pull-up': [set({ reps: 5 })] });
    const b = workout(day(2), { squat: [lift(140, 5, { warmup: true }), lift(100, 5)], 'pull-up': [set({ reps: 12, kg: -30 })] });
    expect(buildIndex([a, b], exercises).hits.size).toBe(0);
  });

  it('treats a lower pace as faster, and ignores very short efforts', () => {
    const a = workout(day(1), { running: [set({ meters: 5000, seconds: 1800 })] });
    const b = workout(day(2), { running: [set({ meters: 5000, seconds: 1700 })] });
    const c = workout(day(3), { running: [set({ meters: 200, seconds: 30 })] });
    const index = buildIndex([a, b, c], exercises);
    expect(index.hits.get(b.id)!.map((h) => h.key)).toEqual(['pace']);
    expect(index.hits.has(c.id)).toBe(false);
  });

  it('joins an exercise done twice in one workout', () => {
    const w = workout(day(1), {});
    w.entries = [
      { id: 'x', exerciseId: 'squat', sets: [lift(100, 5)] },
      { id: 'y', exerciseId: 'squat', sets: [lift(60, 12)] },
    ];
    expect(buildIndex([w], exercises).sessions.get('squat')).toHaveLength(1);
  });

  it('finds the heaviest weight for at least so many reps', () => {
    const s = buildIndex([workout(day(1), { squat: [lift(100, 5), lift(80, 10), lift(120, 1)] })], exercises).sessions.get('squat')!;
    expect(repRecords(s).map((r) => [r.reps, r.kg])).toEqual([[1, 120], [5, 100], [10, 80]]);
  });
});

describe('charts', () => {
  const metric = (id: string, exerciseId: string, w: Workout, u: typeof kg | typeof lb = kg) => {
    const ex = exercises.get(exerciseId) as Exercise;
    const sessions = buildIndex([w], exercises).sessions.get(exerciseId)!;
    const m = metricsFor(ex, sessions, u).find((x) => x.id === id);
    return m && { value: m.of(sessions[0]), text: m.text(m.of(sessions[0])!) };
  };
  it('measures lifts', () => {
    const w = workout(day(1), { squat: [lift(60, 5, { warmup: true }), lift(100, 5), lift(90, 8)] });
    expect(metric('weight', 'squat', w)!.text).toBe('100 kg');
    expect(metric('volume', 'squat', w)!.text).toBe('1,220 kg');
    expect(metric('max', 'squat', w)!.text).toBe('116.7 kg');
  });
  it('measures cardio', () => {
    const w = workout(day(1), { running: [set({ meters: 3000, seconds: 900 }), set({ meters: 2000, seconds: 700 })], cycling: [set({ meters: 30000, seconds: 3600 })] });
    expect(metric('distance', 'running', w)!.text).toBe('5 km');
    expect(metric('pace', 'running', w)!.text).toBe('5:20 /km');
    expect(metric('pace', 'cycling', w)!.text).toBe('30 km/h');
    expect(metric('pace', 'cycling', w, lb)!.text).toBe('18.6 mph');
  });
  it('offers only the charts that have data', () => {
    const ids = (exerciseId: string, sets: SetEntry[]) => {
      const sessions = buildIndex([workout(day(1), { [exerciseId]: sets })], exercises).sessions.get(exerciseId)!;
      return metricsFor(exercises.get(exerciseId)!, sessions, kg).map((m) => m.id);
    };
    expect(ids('pull-up', [set({ reps: 5 })])).toEqual(['reps', 'total']);
    expect(ids('pull-up', [set({ reps: 5, kg: 10 })])).toEqual(['reps', 'total', 'added']);
    expect(ids('jump-rope', [set({ seconds: 300 })])).toEqual(['time']);
  });
  it('averages weigh-ins over the last seven days', () => {
    const t = weightTrend([{ day: '2026-03-01', kg: 80 }, { day: '2026-03-07', kg: 82 }, { day: '2026-03-08', kg: 84 }]);
    expect(t.map((p) => p.average)).toEqual([80, 81, 83]);
  });
});

describe('logging', () => {
  const last = { workoutId: 'w', at: day(1), sets: [lift(40, 10, { warmup: true }), lift(80, 8), lift(80, 7)] };

  it('fills sets in with last time', () => {
    const sets = plannedSets(last, 'lift');
    expect(sets.map((s) => [!!s.warmup, s.kg, s.reps])).toEqual([[true, 40, 10], [false, 80, 8], [false, 80, 7]]);
    expect(sets.every((s) => !s.done)).toBe(true);
    expect(plannedSets(last, 'lift', { warmups: 0, sets: 4 }).map((s) => s.reps)).toEqual([8, 7, 7, 7]);
    expect(plannedSets(undefined, 'lift')).toHaveLength(3);
    expect(plannedSets(undefined, 'cardio')).toHaveLength(1);
  });

  it('lines up last time with warm-ups matched to warm-ups', () => {
    const now = [lift(80, 8), lift(80, 8), lift(80, 8)];
    expect(lastTime(last, now).map((s) => s?.reps)).toEqual([8, 7, undefined]);
  });

  it('carries a new weight to later untouched sets', () => {
    const [a, b, c, d] = [lift(80, 8), lift(80, 7), lift(80, 6, { edited: true }), lift(70, 10)];
    const changed = { ...a, kg: 82.5 };
    expect(carryForward([changed, b, c, d], a.id, a).map((s) => s.kg)).toEqual([82.5, 82.5, 80, 70]);
    expect(carryForward([changed, b, c, d], a.id, a).map((s) => s.reps)).toEqual([8, 7, 6, 10]);
  });

  it('fills blanks from the first set you type', () => {
    const [a, b] = [set({}), set({})];
    const typed = { ...a, kg: 60, reps: 8 };
    expect(carryForward([typed, b], a.id, a)[1]).toMatchObject({ kg: 60, reps: 8 });
  });

  it('copies the last working set when adding one', () => {
    expect(extraSet([lift(80, 8, { done: true, edited: true })])).toMatchObject({ kg: 80, reps: 8 });
    expect(extraSet([lift(80, 8, { done: true })]).done).toBeUndefined();
    expect(extraSet([])).toMatchObject({ kg: null });
  });

  it('knows what a set still needs', () => {
    expect(missingField(set({}), 'lift')).toBe('kg');
    expect(missingField(set({ kg: 0 }), 'lift')).toBe('reps');
    expect(missingField(set({ kg: 0, reps: 5 }), 'lift')).toBe(null);
    expect(missingField(set({ reps: 5 }), 'bodyweight')).toBe(null);
    expect(missingField(set({ meters: 100 }), 'cardio')).toBe(null);
  });

  it('keeps only ticked sets when finishing', () => {
    const w = { ...newWorkout(day(1)), entries: [
      { id: 'a', exerciseId: 'squat', sets: [lift(100, 5, { done: true, doneAt: day(1) + 60_000, edited: true }), lift(100, 5)] },
      { id: 'b', exerciseId: 'bench-press', sets: [lift(60, 5)] },
    ] };
    const done = finishWorkout(w, day(1) + 1_800_000);
    expect(done.entries.map((e) => [e.exerciseId, e.sets.length])).toEqual([['squat', 1]]);
    expect(done.entries[0].sets[0]).toEqual({ id: expect.any(String), kg: 100, reps: 5, meters: null, seconds: null });
    expect(done.endedAt - done.startedAt).toBe(1_800_000);
  });

  it('ends at the last set if Finish was forgotten', () => {
    const w = { ...newWorkout(day(1)), entries: [{ id: 'a', exerciseId: 'squat', sets: [lift(100, 5, { done: true, doneAt: day(1) + 2_400_000 })] }] };
    expect(finishWorkout(w, day(2)).endedAt).toBe(day(1) + 2_400_000);
  });

  it('notices when a workout no longer matches its routine', () => {
    const twoSquats = [{ id: 'a', exerciseId: 'squat', warmups: 1, sets: 2 }];
    const w = workout(day(1), { squat: [lift(40, 5, { warmup: true }), lift(100, 5), lift(100, 5)], dip: [] });
    const plan = routineEntries(w);
    expect(samePlan(plan, twoSquats)).toBe(true);
    expect(samePlan(plan, [{ ...twoSquats[0], sets: 3 }])).toBe(false);
    expect(samePlan([], twoSquats)).toBe(false);
    expect(reopened(w).entries[0].sets.every((s) => s.done)).toBe(true);
  });

  it('sums a workout up', () => {
    const line = (t: ReturnType<typeof totals>) => totalsText(t, kg).replaceAll('\u00a0', ' ');
    const w = workout(day(1), { squat: [lift(60, 5, { warmup: true }), lift(100, 5), lift(100, 5)], running: [set({ meters: 5000, seconds: 1500 })] });
    expect(line(totals(w, exercises))).toBe('1 h · 3 sets · 1,000 kg · 5 km');
    const warm = (n: number) => workout(day(1), { squat: Array.from({ length: n }, () => lift(60, 5, { warmup: true })) });
    expect(line(totals(warm(2), exercises))).toBe('1 h · 2 warm-ups');
    expect(line(totals(warm(1), exercises))).toBe('1 h · 1 warm-up');
  });
});

describe('backup', () => {
  const data: Data = {
    settings: { weightUnit: 'lb', distanceUnit: 'mi', welcomed: true, lastBackupAt: 5 },
    exercises: [{ id: 'mine', name: 'Zercher Squat', kind: 'lift', muscle: 'Legs', custom: true }],
    notes: { squat: 'Belt on' },
    routines: [{ id: 'r', name: 'Legs', order: 0, entries: [{ id: 'e', exerciseId: 'squat', warmups: 1, sets: 3 }] }],
    workouts: [workout(day(1), { squat: [lift(100, 5)] }, { note: 'Good' })],
    weighIns: [{ day: '2026-03-01', kg: 80 }],
  };

  it('comes back exactly as it went out', () => {
    const r = readBackup(writeBackup(data, new Date(day(9))));
    if (!r.ok) throw new Error(r.reason);
    expect(r.exportedAt).toBe(day(9));
    expect(r.skipped).toBe(0);
    const { settings, ...rest } = r.data;
    const { settings: _, ...sent } = data;
    expect(rest).toEqual(sent);
    expect(settings).toEqual({ weightUnit: 'lb', distanceUnit: 'mi', welcomed: true });
  });

  it('refuses files that are not backups', () => {
    for (const bad of ['', '{', '[]', 'null', '{"app":"other"}', '{"app":"workout-tracker"}']) expect(readBackup(bad).ok, bad).toBe(false);
    const newer = readBackup('{"app":"workout-tracker","version":99}');
    expect(!newer.ok && newer.reason).toMatch(/newer version/);
  });

  it('skips damaged items and keeps the rest', () => {
    const r = readBackup(JSON.stringify({
      app: 'workout-tracker', version: 1,
      workouts: [null, { id: 'a' }, { id: 'ok', startedAt: 5, endedAt: 9, entries: [{ exerciseId: 'squat', sets: [{ kg: 'x', reps: 5 }, 7] }, {}] }],
      weighIns: [{ day: '2026-02-31', kg: 80 }, { day: '2026-02-28', kg: 80 }, { day: 'soon', kg: 1 }],
      routines: 'nope',
    }));
    if (!r.ok) throw new Error(r.reason);
    expect(r.data.workouts.map((w) => w.id)).toEqual(['ok']);
    expect(r.data.workouts[0].entries[0].sets).toHaveLength(1);
    expect(r.data.workouts[0].entries[0].sets[0].kg).toBe(null);
    expect(r.data.weighIns).toEqual([{ day: '2026-02-28', kg: 80 }]);
    expect(r.skipped).toBe(4);
  });

  it('merges without losing anything on the phone', () => {
    const mine: Data = { ...data, workouts: [workout(day(2), { squat: [lift(1, 1)] })], weighIns: [{ day: '2026-03-01', kg: 70 }, { day: '2026-03-02', kg: 71 }] };
    const merged = mergeData(mine, data);
    expect(merged.workouts.map((w) => w.startedAt)).toEqual([day(2), day(1)]);
    expect(merged.weighIns).toEqual([{ day: '2026-03-01', kg: 80 }, { day: '2026-03-02', kg: 71 }]);
    expect(merged.settings.lastBackupAt).toBe(5);
  });
});

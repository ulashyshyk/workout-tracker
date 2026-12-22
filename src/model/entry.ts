import type { Exercise, SetEntry, SetField } from './types.ts';
import { clock, distanceUnitFor, fromKg, fromMeters, isAsTyped, num, toKg, toMeters, weightNum, type Units } from './units.ts';

/**
 * Typing on the number pad. While a box is open it holds plain characters ("82.5", or "2610"
 * for 26:10), which are turned into kilograms, meters or seconds on every key.
 */

const isTime = (field: SetField) => field === 'seconds';
const lengthUnit = (ex: Exercise, u: Units) => distanceUnitFor(ex.pace, u.distanceUnit);

export const allowsDecimal = (field: SetField, ex: Exercise, u: Units) =>
  field === 'kg' || (field === 'meters' && lengthUnit(ex, u) !== 'm');
/** Bodyweight sets can be assisted, which is stored as negative added weight. */
export const allowsSign = (field: SetField, ex: Exercise) => field === 'kg' && ex.kind === 'bodyweight';

export function header(field: SetField, ex: Exercise, u: Units): string {
  switch (field) {
    case 'kg': return ex.kind === 'lift' ? u.weightUnit : `+${u.weightUnit}`;
    case 'reps': return 'Reps';
    case 'meters': return lengthUnit(ex, u);
    case 'seconds': return 'Time';
  }
}

/** The spoken name of a box. */
export function fieldName(field: SetField, ex: Exercise, u: Units): string {
  switch (field) {
    case 'kg': return `${ex.kind === 'lift' ? 'weight' : 'added weight'} in ${u.weightUnit === 'kg' ? 'kilograms' : 'pounds'}`;
    case 'reps': return 'reps';
    case 'meters': return `distance in ${{ km: 'kilometers', mi: 'miles', m: 'meters' }[lengthUnit(ex, u)]}`;
    case 'seconds': return 'time';
  }
}

/** How a saved value looks in its box. */
export function show(set: SetEntry, field: SetField, ex: Exercise, u: Units): string {
  const v = set[field];
  if (v === null) return '';
  switch (field) {
    case 'kg': return weightNum(v, u.weightUnit, false);
    case 'reps': return String(v);
    case 'meters': return num(fromMeters(v, lengthUnit(ex, u)), lengthUnit(ex, u) === 'm' ? 0 : 2, false);
    case 'seconds': return clock(v);
  }
}

/** The characters to start from when a box is opened. */
export const toRaw = (set: SetEntry, field: SetField, ex: Exercise, u: Units): string => {
  const text = show(set, field, ex, u).replace('\u2212', '-');
  return isTime(field) ? text.replace(/:/g, '').replace(/^0+/, '') : text;
};

export function fromRaw(raw: string, field: SetField, ex: Exercise, u: Units): number | null {
  if (isTime(field)) {
    if (!raw) return null;
    const d = raw.padStart(6, '0');
    return Number(d.slice(0, -4)) * 3600 + Number(d.slice(-4, -2)) * 60 + Number(d.slice(-2));
  }
  const n = parseFloat(raw);
  if (Number.isNaN(n)) return null;
  return field === 'kg' ? toKg(n, u.weightUnit) : field === 'meters' ? toMeters(n, lengthUnit(ex, u)) : n;
}

/** What the open box shows: "2610" reads as 26:10 while you type. */
export function showRaw(raw: string, field: SetField): string {
  if (!isTime(field)) return raw.replace('-', '\u2212');
  if (!raw) return '';
  const d = raw.padStart(3, '0');
  return [d.slice(0, -4), d.slice(-4, -2), d.slice(-2)].filter(Boolean).join(':');
}

/** Adds a key to what's typed, ignoring any that wouldn't make a sensible number. */
export function typeKey(raw: string, key: string, field: SetField): string {
  if (isTime(field)) return key === '.' ? raw : (raw + key).replace(/^0+/, '').slice(0, 6) || (raw === '' ? '' : raw);
  if (key === '.') return raw.includes('.') ? raw : `${raw === '' || raw === '-' ? `${raw}0` : raw}.`;
  const next = /^-?0$/.test(raw) ? raw.replace('0', key) : raw + key;
  const [whole, part = ''] = next.replace('-', '').split('.');
  return whole.length > (field === 'meters' ? 5 : 4) || part.length > 2 ? raw : next;
}

export const flipSign = (raw: string) => (raw.startsWith('-') ? raw.slice(1) : `-${raw}`);

/** A weight converted from the other unit goes to the next round one: 132.3 lb to 135 or 130. */
function steppedWeight(kg: number, by: 1 | -1, u: Units): number {
  const size = u.weightUnit === 'kg' ? 2.5 : 5;
  const now = fromKg(kg, u.weightUnit);
  const steps = now / size;
  return toKg(isAsTyped(now) ? now + by * size : (by > 0 ? Math.ceil(steps) : Math.floor(steps)) * size, u.weightUnit);
}

/** The - and + keys move by an amount that makes sense for the box. */
export function stepped(value: number | null, by: 1 | -1, field: SetField, ex: Exercise, u: Units): number {
  const now = value ?? 0;
  const unit = lengthUnit(ex, u);
  const next = field === 'kg' ? steppedWeight(now, by, u) : now + by * {
    reps: 1,
    meters: unit === 'm' ? 100 : toMeters(0.1, unit),
    seconds: ex.kind === 'cardio' ? 60 : 5,
  }[field];
  return allowsSign(field, ex) ? next : Math.max(0, next);
}

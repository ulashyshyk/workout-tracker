import type { DistanceUnit, PaceStyle, SetEntry, Kind, WeightUnit } from './types.ts';

const KG_PER_LB = 0.45359237;
const M_PER_MI = 1609.344;
const MINUS = '\u2212';

export const toKg = (n: number, unit: WeightUnit) => (unit === 'kg' ? n : n * KG_PER_LB);
export const fromKg = (kg: number, unit: WeightUnit) => (unit === 'kg' ? kg : kg / KG_PER_LB);
export const toMeters = (n: number, unit: DistanceUnit | 'm') =>
  unit === 'm' ? n : unit === 'km' ? n * 1000 : n * M_PER_MI;
export const fromMeters = (m: number, unit: DistanceUnit | 'm') =>
  unit === 'm' ? m : unit === 'km' ? m / 1000 : m / M_PER_MI;

/** 1234.50 -> "1,234.5". Always English digits, to match the app's language. */
export function num(n: number, decimals = 2, grouping = true): string {
  const scale = 10 ** decimals;
  const rounded = Math.round((Math.abs(n) + 1e-9) * scale) / scale;
  const text = rounded.toLocaleString('en-US', { maximumFractionDigits: decimals, useGrouping: grouping });
  return n < 0 && rounded !== 0 ? MINUS + text : text;
}

/** False for a weight converted from the other unit: nobody types 132.27736 lb. */
export const isAsTyped = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

/** A weight typed in this unit shows as it was typed; one converted from the other is rounded to a tenth. */
export function weightNum(kg: number, unit: WeightUnit, grouping = true): string {
  const n = fromKg(kg, unit);
  return num(n, isAsTyped(n) ? 2 : 1, grouping);
}

export const weight = (kg: number, unit: WeightUnit, decimals?: number) =>
  `${decimals === undefined ? weightNum(kg, unit) : num(fromKg(kg, unit), decimals)} ${unit}`;

/** Rowers and pools count meters; everything else uses the chosen unit. */
export const distanceUnitFor = (style: PaceStyle | undefined, unit: DistanceUnit): DistanceUnit | 'm' =>
  style === 'per500' || style === 'per100' ? 'm' : unit;

export function distance(m: number, unit: DistanceUnit, style?: PaceStyle): string {
  const u = distanceUnitFor(style, unit);
  return `${num(fromMeters(m, u), u === 'm' ? 0 : 2)} ${u}`;
}

/** 95 -> "1:35", 3725 -> "1:02:05" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/** Whole-workout length: "52 min", "1 h 12 min" */
export function duration(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'Under 1 min';
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return rest ? `${Math.floor(min / 60)} h ${rest} min` : `${Math.floor(min / 60)} h`;
}

export function paceLabel(secondsPerMeter: number, style: PaceStyle, unit: DistanceUnit): string {
  const perUnit = unit === 'km' ? 1000 : M_PER_MI;
  switch (style) {
    case 'pace': return `${clock(secondsPerMeter * perUnit)} /${unit}`;
    case 'speed': return `${num(3600 / (secondsPerMeter * perUnit), 1)} ${unit === 'km' ? 'km/h' : 'mph'}`;
    case 'per500': return `${clock(secondsPerMeter * 500)} /500 m`;
    case 'per100': return `${clock(secondsPerMeter * 100)} /100 m`;
    case 'none': return '';
  }
}

export interface Units {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
}

/** One set as a line of text: "80 kg × 8", "+10 kg × 6", "5.2 km · 26:10" */
export function setText(set: SetEntry, kind: Kind, style: PaceStyle | undefined, u: Units): string {
  const load = set.kg ? `${set.kg > 0 && kind !== 'lift' ? '+' : ''}${weight(set.kg, u.weightUnit)}` : '';
  const reps = set.reps === 1 ? '1 rep' : `${set.reps ?? 0} reps`;
  switch (kind) {
    case 'lift': return `${weight(set.kg ?? 0, u.weightUnit)} × ${set.reps ?? 0}`;
    case 'bodyweight': return load ? `${load} × ${set.reps ?? 0}` : reps;
    case 'hold': return [load, clock(set.seconds ?? 0)].filter(Boolean).join(' · ');
    case 'cardio':
      return [
        set.meters ? distance(set.meters, u.distanceUnit, style) : '',
        set.seconds ? clock(set.seconds) : '',
      ].filter(Boolean).join(' · ');
  }
}

/** Several sets on one line, naming a repeated weight once: "115 kg × 9, 8, 6" */
export function setsText(sets: SetEntry[], kind: Kind, style: PaceStyle | undefined, u: Units): string {
  const out: string[] = [];
  let before: SetEntry | undefined;
  for (const s of sets) {
    const text = setText(s, kind, style, u);
    const cut = text.indexOf(' × ');
    const again = before && cut >= 0 && (before.kg ?? 0) === (s.kg ?? 0);
    out.push(again ? text.slice(cut + 3) : text);
    before = s;
  }
  // "12 reps, 11 reps" says the unit once too.
  const plain = kind === 'bodyweight' && sets.length > 1 && sets.every((s) => !s.kg);
  const joined = plain ? `${sets.map((s) => s.reps ?? 0).join(', ')} reps` : out.join(', ');
  // Lines may only break after a comma, never inside a set.
  return joined.replace(/([^,]) /g, '$1\u00a0');
}

/** The short form for the narrow "Last time" column: no units, since the headers carry them. */
export function setBrief(set: SetEntry, kind: Kind, style: PaceStyle | undefined, u: Units): string {
  const load = set.kg ? weightNum(set.kg, u.weightUnit, false) : '';
  const signed = load && (set.kg ?? 0) > 0 ? `+${load}` : load;
  switch (kind) {
    case 'lift': return `${load || 0} × ${set.reps ?? 0}`;
    case 'bodyweight': return signed ? `${signed} × ${set.reps ?? 0}` : `${set.reps ?? 0}`;
    case 'hold': return [signed, clock(set.seconds ?? 0)].filter(Boolean).join(' · ');
    case 'cardio': {
      const du = distanceUnitFor(style, u.distanceUnit);
      return [
        set.meters ? num(fromMeters(set.meters, du), du === 'm' ? 0 : 2, false) : '',
        set.seconds ? clock(set.seconds) : '',
      ].filter(Boolean).join(' · ');
    }
  }
}

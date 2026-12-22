import type { Exercise, Kind, Muscle, PaceStyle } from './types.ts';

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

type Row = [name: string, also?: string];
const group = (muscle: Muscle, kind: Kind, rows: Row[]): Exercise[] =>
  rows.map(([name, also]) => ({ id: slug(name), name, kind, muscle, ...(also && { also }) }));
const cardio = (name: string, pace: PaceStyle, also?: string): Exercise => ({
  id: slug(name), name, kind: 'cardio', muscle: 'Cardio', pace, ...(also && { also }),
});

/**
 * The built-in exercises. An id is made from the name and is saved in every
 * workout, so never rename an entry here: add a new one instead.
 */
export const LIBRARY: Exercise[] = [
  ...group('Chest', 'lift', [
    ['Bench Press', 'barbell flat bp'], ['Incline Bench Press', 'barbell'], ['Decline Bench Press', 'barbell'],
    ['Dumbbell Bench Press', 'db flat'], ['Incline Dumbbell Press', 'db'], ['Machine Chest Press'],
    ['Dumbbell Fly', 'db flye'], ['Cable Fly', 'crossover flye'], ['Pec Deck', 'machine fly flye'],
  ]),
  ...group('Chest', 'bodyweight', [
    ['Push-Up', 'pushup press up'], ['Incline Push-Up', 'pushup'], ['Diamond Push-Up', 'pushup triceps'], ['Dip', 'dips parallel bars'],
  ]),
  ...group('Back', 'lift', [
    ['Deadlift', 'barbell conventional dl'], ['Barbell Row', 'bent over'], ['Pendlay Row', 'barbell'],
    ['Dumbbell Row', 'db one arm'], ['T-Bar Row', 'tbar'], ['Seated Cable Row', 'low row'],
    ['Chest-Supported Row', 'incline'], ['Machine Row'], ['Lat Pulldown', 'pull down'],
    ['Straight-Arm Pulldown', 'cable pullover'], ['Rack Pull', 'deadlift'], ['Barbell Shrug', 'traps'], ['Dumbbell Shrug', 'db traps'],
  ]),
  ...group('Back', 'bodyweight', [
    ['Pull-Up', 'pullup'], ['Chin-Up', 'chinup biceps'], ['Assisted Pull-Up', 'pullup machine band'],
    ['Inverted Row', 'australian pull up'], ['Back Extension', 'hyperextension'],
  ]),
  ...group('Back', 'hold', [['Dead Hang', 'grip bar'], ['Superman Hold']]),
  ...group('Shoulders', 'lift', [
    ['Overhead Press', 'ohp military barbell'], ['Dumbbell Shoulder Press', 'db seated'], ['Machine Shoulder Press'],
    ['Arnold Press', 'dumbbell'], ['Push Press', 'barbell'], ['Lateral Raise', 'dumbbell side'],
    ['Cable Lateral Raise', 'side'], ['Front Raise', 'dumbbell'], ['Rear Delt Fly', 'dumbbell reverse flye'],
    ['Reverse Pec Deck', 'rear delt machine'], ['Face Pull', 'cable rear delt'], ['Upright Row'],
  ]),
  ...group('Shoulders', 'bodyweight', [['Pike Push-Up', 'pushup'], ['Handstand Push-Up', 'pushup hspu']]),
  ...group('Shoulders', 'hold', [['Handstand Hold']]),
  ...group('Arms', 'lift', [
    ['Barbell Curl', 'biceps'], ['EZ-Bar Curl', 'biceps'], ['Dumbbell Curl', 'db biceps'], ['Hammer Curl', 'dumbbell biceps'],
    ['Incline Dumbbell Curl', 'biceps'], ['Preacher Curl', 'biceps'], ['Cable Curl', 'biceps'], ['Concentration Curl', 'biceps'],
    ['Reverse Curl', 'forearms'], ['Wrist Curl', 'forearms'], ['Close-Grip Bench Press', 'triceps cgbp'],
    ['Triceps Pushdown', 'cable rope'], ['Overhead Triceps Extension', 'cable dumbbell'], ['Skull Crusher', 'lying triceps extension'],
    ['Triceps Kickback', 'dumbbell'],
  ]),
  ...group('Arms', 'bodyweight', [['Bench Dip', 'triceps']]),
  ...group('Legs', 'lift', [
    ['Squat', 'back barbell'], ['Front Squat', 'barbell'], ['Goblet Squat', 'dumbbell kettlebell'], ['Hack Squat', 'machine'],
    ['Leg Press', 'machine'], ['Bulgarian Split Squat', 'dumbbell'], ['Lunge', 'walking dumbbell'], ['Step-Up', 'dumbbell'],
    ['Romanian Deadlift', 'rdl hamstrings'], ['Sumo Deadlift'], ['Trap Bar Deadlift', 'hex'], ['Good Morning', 'barbell hamstrings'],
    ['Hip Thrust', 'glutes barbell'], ['Glute Bridge', 'barbell'], ['Kettlebell Swing', 'kb'],
    ['Leg Extension', 'quads machine'], ['Lying Leg Curl', 'hamstrings machine'], ['Seated Leg Curl', 'hamstrings machine'],
    ['Standing Calf Raise', 'calves'], ['Seated Calf Raise', 'calves'], ['Hip Abduction', 'glutes machine'],
    ['Hip Adduction', 'inner thigh machine'], ['Cable Kickback', 'glutes'],
  ]),
  ...group('Legs', 'bodyweight', [
    ['Bodyweight Squat', 'air'], ['Pistol Squat', 'single leg'], ['Nordic Curl', 'hamstrings'], ['Box Jump', 'plyo'], ['Bodyweight Lunge', 'walking'],
  ]),
  ...group('Legs', 'hold', [['Wall Sit']]),
  ...group('Core', 'lift', [['Cable Crunch', 'abs'], ['Pallof Press', 'cable anti rotation']]),
  ...group('Core', 'bodyweight', [
    ['Crunch', 'abs'], ['Sit-Up', 'situp abs'], ['Bicycle Crunch', 'abs'], ['Hanging Leg Raise', 'abs'], ['Hanging Knee Raise', 'abs'],
    ['Lying Leg Raise', 'abs'], ['Ab Wheel Rollout', 'roller'], ['Russian Twist', 'obliques'], ['Mountain Climber'], ['Dead Bug'],
  ]),
  ...group('Core', 'hold', [['Plank', 'abs front'], ['Side Plank', 'obliques'], ['Hollow Hold', 'abs'], ['L-Sit', 'lsit']]),
  ...group('Full Body', 'lift', [
    ['Power Clean', 'olympic barbell'], ['Clean and Jerk', 'olympic barbell'], ['Snatch', 'olympic barbell'],
    ['Thruster', 'barbell dumbbell'], ['Turkish Get-Up', 'kettlebell tgu'],
  ]),
  ...group('Full Body', 'bodyweight', [['Burpee'], ['Muscle-Up']]),
  ...group('Full Body', 'hold', [["Farmer's Carry", 'farmers walk grip']]),
  cardio('Running', 'pace', 'run jog outdoor'),
  cardio('Treadmill', 'pace', 'run walk incline'),
  cardio('Walking', 'pace', 'walk'),
  cardio('Hiking', 'pace', 'hike'),
  cardio('Cycling', 'speed', 'bike ride outdoor'),
  cardio('Stationary Bike', 'speed', 'cycling spin indoor'),
  cardio('Rowing Machine', 'per500', 'rower erg row'),
  cardio('SkiErg', 'per500', 'ski'),
  cardio('Swimming', 'per100', 'swim pool'),
  cardio('Elliptical', 'speed', 'cross trainer'),
  cardio('Stair Climber', 'none', 'stairmaster stepper'),
  cardio('Jump Rope', 'none', 'skipping'),
];

export const MUSCLES: Muscle[] = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Full Body', 'Cardio'];

export const KIND_NAME: Record<Kind, string> = {
  lift: 'Weight and reps',
  bodyweight: 'Bodyweight reps',
  hold: 'Hold for time',
  cardio: 'Distance and time',
};

export interface Starter {
  name: string;
  detail: string;
  routines: { name: string; exercises: [id: string, sets: number][] }[];
}

/** Ready-made routines offered while you have none of your own. */
export const STARTERS: Starter[] = [
  {
    name: 'Push, Pull, Legs',
    detail: '3 routines for 3 to 6 days a week',
    routines: [
      { name: 'Push', exercises: [['bench-press', 3], ['overhead-press', 3], ['incline-dumbbell-press', 3], ['lateral-raise', 3], ['triceps-pushdown', 3]] },
      { name: 'Pull', exercises: [['pull-up', 3], ['barbell-row', 3], ['lat-pulldown', 3], ['face-pull', 3], ['barbell-curl', 3]] },
      { name: 'Legs', exercises: [['squat', 3], ['romanian-deadlift', 3], ['leg-press', 3], ['lying-leg-curl', 3], ['standing-calf-raise', 3]] },
    ],
  },
  {
    name: 'Upper, Lower',
    detail: '2 routines for 2 to 4 days a week',
    routines: [
      { name: 'Upper', exercises: [['bench-press', 3], ['barbell-row', 3], ['overhead-press', 3], ['lat-pulldown', 3], ['dumbbell-curl', 3], ['triceps-pushdown', 3]] },
      { name: 'Lower', exercises: [['squat', 3], ['romanian-deadlift', 3], ['bulgarian-split-squat', 3], ['leg-extension', 3], ['seated-leg-curl', 3], ['standing-calf-raise', 3]] },
    ],
  },
  {
    name: 'Full Body',
    detail: '1 routine for 2 to 3 days a week',
    routines: [
      { name: 'Full Body', exercises: [['squat', 3], ['bench-press', 3], ['barbell-row', 3], ['overhead-press', 3], ['romanian-deadlift', 3], ['plank', 3]] },
    ],
  },
  {
    name: 'Bodyweight',
    detail: '1 routine, just a pull-up bar',
    routines: [
      { name: 'Bodyweight', exercises: [['pull-up', 3], ['push-up', 3], ['bodyweight-squat', 3], ['inverted-row', 3], ['hanging-knee-raise', 3], ['plank', 3]] },
    ],
  },
];

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = (s: string) => fold(s).replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);

/** Higher is a better match, 0 is none. Every typed word must start some word of the exercise. */
export function matchScore(e: Exercise, query: string): number {
  const q = words(query);
  if (!q.length) return 1;
  const name = words(e.name);
  // "pullup" should find "Pull-Up", and "pull up" should find it too.
  const joined = name.join('');
  const extra = [...words(e.also ?? ''), ...words(e.muscle)];
  let score = 0;
  for (const w of q) {
    if (name.includes(w)) score += 4;
    else if (name.some((n) => n.startsWith(w))) score += 3;
    else if (joined.startsWith(w)) score += 3;
    else if (extra.some((n) => n.startsWith(w))) score += 1;
    else return 0;
  }
  if (joined === q.join('')) score += 10;
  else if (joined.startsWith(q.join(''))) score += 3;
  return score + 1 / (1 + name.length);
}

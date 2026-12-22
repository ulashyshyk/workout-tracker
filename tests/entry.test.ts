import { describe, expect, it } from 'vitest';
import type { SetEntry, SetField } from '../src/model/types.ts';
import { LIBRARY } from '../src/model/library.ts';
import { flipSign, fromRaw, show, showRaw, stepped, toRaw, typeKey } from '../src/model/entry.ts';

const ex = (id: string) => LIBRARY.find((e) => e.id === id)!;
const kg = { weightUnit: 'kg', distanceUnit: 'km' } as const;
const lb = { weightUnit: 'lb', distanceUnit: 'mi' } as const;
const type = (keys: string, field: SetField) => [...keys].reduce((raw, k) => typeKey(raw, k, field), '');
const set = (p: Partial<SetEntry>): SetEntry => ({ id: 's', kg: null, reps: null, meters: null, seconds: null, ...p });

describe('number pad', () => {
  it('types weights', () => {
    expect(type('82.5', 'kg')).toBe('82.5');
    expect(type('.5', 'kg')).toBe('0.5');
    expect(type('05', 'kg')).toBe('5');
    expect(type('1.2.5', 'kg')).toBe('1.25');
    expect(type('1.255', 'kg')).toBe('1.25');
    expect(type('99999', 'kg')).toBe('9999');
    expect(type('0', 'kg')).toBe('0');
    expect(fromRaw('82.', 'kg', ex('squat'), kg)).toBe(82);
    expect(fromRaw('', 'kg', ex('squat'), kg)).toBe(null);
  });
  it('types times from the right, like a microwave', () => {
    expect(['2', '26', '261', '2610', '12610'].map((r) => showRaw(r, 'seconds'))).toEqual(['0:02', '0:26', '2:61', '26:10', '1:26:10']);
    expect(fromRaw(type('2610', 'seconds'), 'seconds', ex('running'), kg)).toBe(1570);
    expect(fromRaw(type('90', 'seconds'), 'seconds', ex('plank'), kg)).toBe(90);
    expect(fromRaw(type('10000', 'seconds'), 'seconds', ex('running'), kg)).toBe(3600);
    expect(type('0', 'seconds')).toBe('');
    expect(type('007', 'seconds')).toBe('7');
    expect(type('12345678', 'seconds')).toBe('123456');
  });
  it('opens a box on what it already shows', () => {
    for (const [s, field, id, u] of [
      [set({ kg: 82.5 }), 'kg', 'squat', kg], [set({ kg: 61.23496995 }), 'kg', 'squat', lb], [set({ kg: -20 }), 'kg', 'pull-up', kg],
      [set({ reps: 12 }), 'reps', 'squat', kg], [set({ meters: 5200 }), 'meters', 'running', kg], [set({ meters: 2000 }), 'meters', 'rowing-machine', lb],
      [set({ seconds: 1570 }), 'seconds', 'running', kg], [set({ seconds: 3605 }), 'seconds', 'running', kg], [set({ seconds: 45 }), 'seconds', 'plank', kg],
    ] as const) {
      const raw = toRaw(s, field, ex(id), u);
      expect(showRaw(raw, field), id).toBe(show(s, field, ex(id), u));
      expect(fromRaw(raw, field, ex(id), u)).toBeCloseTo(s[field]!, 1);
    }
  });
  it('switches between added weight and assistance', () => {
    expect(flipSign('20')).toBe('-20');
    expect(flipSign('-20')).toBe('20');
    expect(typeKey('-', '2', 'kg')).toBe('-2');
    expect(fromRaw('-20', 'kg', ex('pull-up'), kg)).toBe(-20);
    expect(showRaw('-20', 'kg')).toBe('\u221220');
  });
  it('steps by a useful amount', () => {
    expect(stepped(80, 1, 'kg', ex('squat'), kg)).toBe(82.5);
    expect(show(set({ kg: stepped(null, 1, 'kg', ex('squat'), lb) }), 'kg', ex('squat'), lb)).toBe('5');
    expect(stepped(0, -1, 'kg', ex('squat'), kg)).toBe(0);
    expect(stepped(0, -1, 'kg', ex('pull-up'), kg)).toBe(-2.5);
    expect(stepped(5000, 1, 'meters', ex('running'), kg)).toBe(5100);
    expect(stepped(2000, 1, 'meters', ex('rowing-machine'), kg)).toBe(2100);
    expect(stepped(60, -1, 'seconds', ex('plank'), kg)).toBe(55);
  });
});

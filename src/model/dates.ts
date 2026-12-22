const DAY = 86_400_000;

/** English text in the phone's own regional style (day first, 24-hour clock and so on). */
function pickLocale(): string {
  const tag = typeof navigator === 'undefined' ? 'en-US' : navigator.language || 'en-US';
  if (/^en\b/i.test(tag)) return tag;
  const region = tag.match(/-([A-Z]{2})\b/)?.[1];
  try {
    return region ? new Intl.Locale(`en-${region}`).toString() : 'en-GB';
  } catch {
    return 'en-GB';
  }
}
const locale = pickLocale();
const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(locale, o);
  return (d: Date | number) => f.format(d);
};

export const timeText = fmt({ hour: 'numeric', minute: '2-digit' });
export const weekdayShort = fmt({ weekday: 'short' });
export const dayOfMonth = (t: number) => String(new Date(t).getDate());
export const dateLong = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const dayMonth = fmt({ day: 'numeric', month: 'short' });
const dayMonthYear = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const monthShort = fmt({ month: 'short' });

/** Local calendar day as YYYY-MM-DD. toISOString would use UTC and pick the wrong day at night. */
export function dayKey(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Noon on that local day, so clock changes can't push it onto a neighbour. */
export function dayTime(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

export const monthKey = (t: number) => dayKey(t).slice(0, 7);
export const monthLabel = (t: number) => monthYear(t);

/** Whole local days between two moments. */
export const daysBetween = (from: number, to: number) =>
  Math.round((dayTime(dayKey(to)) - dayTime(dayKey(from))) / DAY);

export function shortDate(t: number, now = Date.now()): string {
  return new Date(t).getFullYear() === new Date(now).getFullYear() ? dayMonth(t) : dayMonthYear(t);
}

export function relativeDay(t: number, now = Date.now()): string {
  const days = daysBetween(t, now);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return `${days} days ago`;
  return shortDate(t, now);
}

export function partOfDay(t: number): string {
  const h = new Date(t).getHours();
  return h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 22 ? 'Evening' : 'Night';
}

/** Value for <input type="datetime-local">, in local time. */
export function localInput(t: number): string {
  const d = new Date(t);
  return `${dayKey(t)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

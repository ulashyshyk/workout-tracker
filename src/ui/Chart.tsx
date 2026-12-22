import { useEffect, useId, useRef, useState } from 'react';
import { monthShort, shortDate } from '../model/dates.ts';

const DAY = 86_400_000;
const HEIGHT = 208;
const TOP = 14;
const BOTTOM = 26;
const RIGHT = 46;

export interface Point { t: number; v: number }
interface Props {
  /** What is being shown, read out by VoiceOver. */
  label: string;
  /** The line, oldest first. */
  points: Point[];
  /** The single readings behind an averaged line, one for each point of it. */
  dots?: Point[];
  text: (v: number) => string;
  /** Names the line's value in the bubble when `dots` has the main one. */
  lineName?: string;
  axis: (v: number) => string;
  /** Multiplies a value into the unit the axis counts in. */
  scale?: number;
  time?: boolean;
  /** Lower is better, so the axis runs downwards. */
  inverted?: boolean;
  kind?: string;
}

const STEPS = [1, 2, 2.5, 5, 10];
const TIME_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 36000];

/** Three to five round numbers that cover the range. */
function ticksFor(min: number, max: number, time: boolean): number[] {
  const span = Math.max(max - min, time ? 4 : Math.abs(max) * 0.02, 0.5);
  const power = 10 ** Math.floor(Math.log10(span / 3));
  const step = time
    ? (TIME_STEPS.find((s) => span / s <= 4) ?? Math.ceil(span / 4 / 36000) * 36000)
    : STEPS.map((s) => s * power).find((s) => span / s <= 4)!;
  const first = Math.floor(min / step + 1e-9) * step;
  const out = [first];
  while (out.at(-1)! < max - step * 1e-6) out.push(out.at(-1)! + step);
  if (out.length < 3) out.push(out.at(-1)! + step);
  return out;
}

/** Dates along the bottom, spaced to suit how much time is showing. */
function datesFor(from: number, to: number): { t: number; text: string }[] {
  const days = (to - from) / DAY;
  const out: { t: number; text: string }[] = [];
  if (days <= 50) {
    const every = days <= 8 ? 2 : days <= 20 ? 5 : 10;
    const last = new Date(to);
    last.setHours(12, 0, 0, 0);
    for (let i = 0; i < 12; i++) {
      const d = new Date(last.getFullYear(), last.getMonth(), last.getDate() - i * every, 12).getTime();
      if (d < from) break;
      out.unshift({ t: d, text: shortDate(d, to) });
    }
    return out;
  }
  const every = days <= 200 ? 1 : days <= 420 ? 2 : days <= 800 ? 4 : 12;
  const d = new Date(from);
  let month = new Date(d.getFullYear(), Math.ceil((d.getMonth() + (d.getDate() > 1 ? 1 : 0)) / every) * every, 1);
  while (month.getTime() <= to) {
    out.push({ t: month.getTime(), text: month.getMonth() === 0 ? String(month.getFullYear()) : monthShort(month) });
    month = new Date(month.getFullYear(), month.getMonth() + every, 1);
  }
  return out;
}

export function Chart({ label, points, dots, text, lineName, axis, scale = 1, time = false, inverted, kind }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<number | null>(null);
  const id = useId();

  useEffect(() => {
    const el = box.current!;
    const watch = new ResizeObserver(() => { if (el.clientWidth) setWidth(el.clientWidth); });
    watch.observe(el);
    setWidth(el.clientWidth);
    return () => watch.disconnect();
  }, []);
  useEffect(() => setHeld(null), [points]);

  const all = dots ? [...points, ...dots] : points;
  const values = all.map((p) => p.v * scale);
  const ticks = ticksFor(Math.min(...values), Math.max(...values), time);
  const [low, high] = [ticks[0], ticks.at(-1)!];
  const [first, last] = [points[0].t, points.at(-1)!.t];
  // A lone point, or points a day apart, still need some width to sit in.
  const pad = Math.max(0, (3 * DAY - (last - first)) / 2);
  const [from, to] = [first - pad, last + pad];
  const right = width - RIGHT;
  const x = (t: number) => 8 + ((t - from) / (to - from)) * (right - 18);
  const y = (v: number) => {
    const share = (v * scale - low) / (high - low);
    return TOP + (inverted ? share : 1 - share) * (HEIGHT - TOP - BOTTOM);
  };
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const marks = points.length <= 24 && !dots ? points.map((_, i) => i) : [points.length - 1];
  // Hundreds of full-size dots would bury the line.
  const many = (dots?.length ?? 0) > 150;
  const at = held === null ? -1 : Math.min(held, points.length - 1);
  const on = at < 0 ? null : (dots ?? points)[at];
  const latest = (dots ?? points).at(-1)!;

  let edge = -Infinity;
  const dates = datesFor(from, to).filter((d) => {
    const half = d.text.length * 3.4;
    const middle = x(d.t);
    if (middle - half < edge + 8 || middle - half < -2 || middle + half > right + 6) return false;
    edge = middle + half;
    return true;
  });

  const hold = (clientX: number) => {
    const finger = clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.t) - finger) < Math.abs(x(points[best].t) - finger)) best = i; });
    setHeld(best);
  };
  const move = (by: number) => setHeld((h) => Math.min(points.length - 1, Math.max(0, h === null ? points.length - 1 : h + by)));

  return (
    <div className="chart" ref={box} data-kind={kind} role="group" tabIndex={0} aria-label={label} aria-describedby={id}
      onPointerDown={(e) => hold(e.clientX)}
      onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) hold(e.clientX); }}
      onPointerUp={(e) => { if (e.pointerType !== 'mouse') setHeld(null); }}
      onPointerLeave={() => setHeld(null)}
      onPointerCancel={() => setHeld(null)}
      onBlur={() => setHeld(null)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (by) { e.preventDefault(); move(by); }
      }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((v) => {
            const h = y(v / scale);
            return <g key={v}><line className="grid" x1="0" x2={right} y1={h} y2={h} /><text x={right + 8} y={h + 4}>{axis(v)}</text></g>;
          })}
          {dates.map((d) => <text key={d.t} x={x(d.t)} y={HEIGHT - 6} textAnchor="middle">{d.text}</text>)}
          {dots && <g className="readings" opacity={many ? 0.24 : 0.4}>{dots.map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={many ? 1.5 : 3} />)}</g>}
          <path className="line" d={path} />
          {marks.map((i) => <circle key={i} className="mark" cx={x(points[i].t)} cy={y(points[i].v)} r="4.5" />)}
          {on && <line className="hair" x1={x(on.t)} x2={x(on.t)} y1={0} y2={HEIGHT - BOTTOM} />}
          {on && <circle className="mark" cx={x(on.t)} cy={y(on.v)} r="6" />}
        </svg>
      )}
      {on && (
        <div className="bubble" style={{ left: Math.min(Math.max(x(on.t), 62), Math.max(62, width - 66)) }}>
          <b>{text(on.v)}</b>{lineName && <span>{lineName} {text(points[at].v)}</span>}<span>{shortDate(on.t)}</span>
        </div>
      )}
      <p id={id} className="hidden" aria-live="polite">
        {on ? `${text(on.v)}, ${shortDate(on.t)}` : `${points.length} ${points.length === 1 ? 'point' : 'points'}, latest ${text(latest.v)}. Use the left and right arrow keys to read each one.`}
      </p>
    </div>
  );
}

/** A small line for lists: the shape of the last dozen results. */
export function Spark({ values, inverted, kind }: { values: number[]; inverted?: boolean; kind: string }) {
  const list = values.slice(-12);
  const [min, max] = [Math.min(...list), Math.max(...list)];
  const x = (i: number) => 5 + (list.length === 1 ? 54 : (i / (list.length - 1)) * 54);
  const y = (v: number) => {
    const share = max === min ? 0.5 : (v - min) / (max - min);
    return 5 + (inverted ? share : 1 - share) * 20;
  };
  return (
    <svg className="spark" data-kind={kind} width="64" height="30" aria-hidden="true">
      <polyline points={list.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      <circle cx={x(list.length - 1)} cy={y(list.at(-1)!)} r="3.5" />
    </svg>
  );
}

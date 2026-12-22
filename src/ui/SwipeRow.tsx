import { useEffect, useRef, type ReactNode } from 'react';

/** How far a row stays open, which is also the width of its Delete button. */
const OPEN = 92;
const RED = 'swipe-delete';

/**
 * A row that slides left to show a Delete button, as lists do across iOS. Sliding it most of
 * the way deletes without a second tap.
 */
export function SwipeRow({ label, onDelete, children }: { label: string; onDelete: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onDelete);
  latest.current = onDelete;

  useEffect(() => {
    const el = ref.current!;
    let from: { x: number; y: number; at: number; pull: number } | null = null;
    let dragging = false;
    let pull = 0;
    let gone = false;

    const place = (px: number) => { pull = px; el.style.setProperty('--pull', `${px}px`); };
    const outside = (e: TouchEvent) => { if (!el.contains(e.target as Node)) rest(0); };
    const rest = (px: number) => {
      place(px);
      el.toggleAttribute('data-open', px > 0);
      // Touching anything else closes it again.
      if (px) document.addEventListener('touchstart', outside, { capture: true, passive: true });
      else document.removeEventListener('touchstart', outside, { capture: true });
    };
    const remove = () => {
      if (gone) return;
      gone = true;
      rest(el.offsetWidth);
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!calm) el.animate([{ height: `${el.offsetHeight}px` }, { height: 0 }], { duration: 180, delay: 100, easing: 'ease-out', fill: 'forwards' });
      setTimeout(() => latest.current(), calm ? 0 : 270);
    };

    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      from = e.touches.length === 1 && !gone ? { x: t.clientX, y: t.clientY, at: e.timeStamp, pull } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x;
      const dy = e.touches[0].clientY - from.y;
      if (!dragging) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { from = null; return; }
        if (Math.abs(dx) < 10 || (dx > 0 && !from.pull)) return;
        dragging = true;
        el.setAttribute('data-dragging', '');
      }
      if (e.cancelable) e.preventDefault();
      place(Math.max(0, from.pull - dx));
    };
    const end = (e: TouchEvent) => {
      const began = from;
      from = null;
      if (!dragging) {
        // A tap on an open row only closes it.
        if (began?.pull && !(e.target as Element).closest(`.${RED}`)) { e.preventDefault(); rest(0); }
        return;
      }
      dragging = false;
      el.removeAttribute('data-dragging');
      const speed = began ? (pull - began.pull) / Math.max(1, e.timeStamp - began.at) : 0;
      if (e.type !== 'touchend') rest(0);
      else if (pull > el.offsetWidth * 0.55) remove();
      else rest(speed > 0.4 || (pull > OPEN / 2 && speed > -0.4) ? OPEN : 0);
    };

    const red = el.querySelector(`.${RED}`)!;
    red.addEventListener('click', remove);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      document.removeEventListener('touchstart', outside, { capture: true });
      red.removeEventListener('click', remove);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);

  return (
    <div className="swipe" ref={ref}>
      {children}
      <button type="button" className={RED} aria-label={label}>Delete</button>
    </div>
  );
}

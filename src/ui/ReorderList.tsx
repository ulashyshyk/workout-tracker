import { useRef, type ReactNode } from 'react';
import { Icon } from './icons.tsx';

interface Props<T> { items: T[]; name: (item: T) => string; onChange: (items: T[]) => void; children: (item: T, handle: ReactNode) => ReactNode }

/** Rows you can drag by their handle, or move with the arrow keys while the handle has focus. */
export function ReorderList<T extends { id: string }>({ items, name, onChange, children }: Props<T>) {
  const list = useRef<HTMLDivElement>(null);

  const drop = (from: number, to: number) => {
    if (from === to) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };

  const start = (e: React.PointerEvent<HTMLButtonElement>, from: number) => {
    if (e.button) return;
    const handle = e.currentTarget;
    const rows = [...list.current!.children] as HTMLElement[];
    const scroller = list.current!.closest('.scroll')!;
    const boxes = rows.map((r) => ({ top: r.offsetTop, height: r.offsetHeight }));
    const me = rows[from];
    const [startY, startScroll] = [e.clientY, scroller.scrollTop];
    let [pointer, to, frame] = [e.clientY, from, 0];

    const place = () => {
      const shift = pointer - startY + scroller.scrollTop - startScroll;
      const middle = boxes[from].top + boxes[from].height / 2 + shift;
      to = from;
      boxes.forEach((b, i) => {
        const center = b.top + b.height / 2;
        if (i < from && middle < center) to = Math.min(to, i);
        if (i > from && middle > center) to = Math.max(to, i);
      });
      me.style.transform = `translateY(${shift}px)`;
      rows.forEach((r, i) => {
        if (i !== from) r.style.transform = i > from && i <= to ? `translateY(${-boxes[from].height}px)` : i < from && i >= to ? `translateY(${boxes[from].height}px)` : '';
      });
    };
    // Scrolls when the row is held near the top or bottom of the list.
    const tick = () => {
      const view = scroller.getBoundingClientRect();
      const by = pointer < view.top + 90 ? -7 : pointer > view.bottom - 70 ? 7 : 0;
      if (by) { scroller.scrollTop += by; place(); }
      frame = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => { pointer = ev.clientY; place(); };
    const end = (ev: PointerEvent) => {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      list.current?.removeAttribute('data-dragging');
      me.removeAttribute('data-held');
      rows.forEach((r) => { r.style.transform = ''; });
      if (ev.type === 'pointerup') drop(from, to);
    };
    handle.setPointerCapture(e.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    list.current!.setAttribute('data-dragging', '');
    me.setAttribute('data-held', '');
    frame = requestAnimationFrame(tick);
  };

  return (
    <div className="reorder" ref={list}>
      {items.map((item, i) => (
        <div className="reorder-row" key={item.id}>
          {children(item, (
            <button type="button" className="handle" aria-label={`Move ${name(item)}, ${i + 1} of ${items.length}. Use the up and down arrow keys.`}
              onPointerDown={(e) => start(e, i)}
              onKeyDown={(e) => {
                const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                if (!by || i + by < 0 || i + by >= items.length) return;
                e.preventDefault();
                drop(i, i + by);
              }}>
              <Icon name="handle" />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

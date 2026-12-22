import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons.tsx';

interface KeypadProps {
  decimal: boolean;
  /** Shows a plus/minus key, for assisted bodyweight sets. */
  sign?: boolean;
  /** The kg and lb switch, where a weight can be typed. */
  units?: ReactNode;
  next: string;
  onDigit: (d: string) => void;
  onBackspace: () => void;
  onSign?: () => void;
  onStep: (by: 1 | -1) => void;
  onNext: () => void;
  onHide: () => void;
}

/**
 * The app's own number pad. The iPhone's keyboard covers half the screen, and in Home Screen
 * apps it can leave the layout shrunken after closing, so logging a set never opens it.
 */
export function Keypad(p: KeypadProps) {
  const latest = useRef(p);
  latest.current = p;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ref.current?.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.32,.72,0,1)' });
    }
    // A real keyboard works too.
    const key = (e: KeyboardEvent) => {
      const k = latest.current;
      if (e.metaKey || e.ctrlKey || e.altKey || ref.current?.closest('[inert]')) return;
      if (/^\d$/.test(e.key)) k.onDigit(e.key);
      else if ((e.key === '.' || e.key === ',') && k.decimal) k.onDigit('.');
      else if (e.key === '-' && k.sign) k.onSign?.();
      else if (e.key === 'Backspace') k.onBackspace();
      else if (e.key === 'ArrowUp') k.onStep(1);
      else if (e.key === 'ArrowDown') k.onStep(-1);
      else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) k.onNext();
      else if (e.key === 'Escape') k.onHide();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, []);

  return (
    <div className="keypad" ref={ref} role="group" aria-label="Number pad">
      <div className="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <Key key={d} act={() => p.onDigit(d)}>{d}</Key>)}
        {p.decimal ? <Key label="Decimal point" act={() => p.onDigit('.')}>.</Key> : <span />}
        <Key act={() => p.onDigit('0')}>0</Key>
        <Key soft repeat label="Delete" act={p.onBackspace}><Icon name="backspace" size={26} /></Key>
      </div>
      <div className="side">
        <div className="pair">
          <button type="button" className="key" data-soft="" aria-label="Hide number pad" onClick={p.onHide}><Icon name="down" size={24} /></button>
          {p.sign && p.onSign && <Key soft label="Switch between added weight and assistance" act={p.onSign}><span className="pm">+/&minus;</span></Key>}
        </div>
        <div className="pair">
          <Key soft repeat label="Less" act={() => p.onStep(-1)}><Icon name="minus" size={24} /></Key>
          <Key soft repeat label="More" act={() => p.onStep(1)}><Icon name="plus" size={24} /></Key>
        </div>
        {p.units}
        <button type="button" className="key" data-main="" onClick={p.onNext}>{p.next}</button>
      </div>
    </div>
  );
}

/**
 * Acts as soon as a finger lands: waiting for the click loses digits when two thumbs overlap.
 * A click with no finger before it comes from VoiceOver or a keyboard.
 */
function Key({ act, label, soft, repeat, children }: { act: () => void; label?: string; soft?: boolean; repeat?: boolean; children: ReactNode }) {
  const latest = useRef(act);
  latest.current = act;
  const touched = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const again = () => {
    latest.current();
    timer.current = setTimeout(again, 90);
  };
  return (
    <button type="button" className="key" data-soft={soft || undefined} aria-label={label}
      onPointerDown={(e) => {
        if (e.button) return;
        touched.current = true;
        act();
        if (repeat) timer.current = setTimeout(again, 450);
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onClick={() => { if (touched.current) touched.current = false; else act(); }}>
      {children}
    </button>
  );
}

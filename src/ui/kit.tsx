import { useId, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons.tsx';
import { useClose, useLeave } from './layers.tsx';

interface ScreenProps {
  title: string;
  /** Shown in the middle of the bar in place of the title. */
  center?: ReactNode;
  /** Shows the title large at the top of the page, shrinking into the bar as you scroll. */
  large?: boolean;
  left?: ReactNode;
  right?: ReactNode;
  /** Stays fixed under the scrolling part. */
  footer?: ReactNode;
  children: ReactNode;
}

export function Screen({ title, center, large, left, right, footer, children }: ScreenProps) {
  const [scrolled, setScrolled] = useState(false);
  const inline = large && !left;
  return (
    <div className="screen">
      <header className="bar" data-stuck={scrolled || undefined} data-center={center ? '' : undefined}>
        <div className="bar-side">{left}</div>
        {large ? <div className="bar-title" aria-hidden="true" data-hidden={!scrolled || undefined}>{title}</div>
          : <div className="bar-title"><h1 className={center ? 'hidden' : undefined}>{title}</h1>{center}</div>}
        <div className="bar-side" data-end="">{right}</div>
      </header>
      <div className="scroll" data-inline={inline || undefined} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > (large ? 36 : 6))}>
        {large && <h1 className="large">{title}</h1>}
        {children}
      </div>
      {footer}
    </div>
  );
}

export const IconButton = ({ icon, label, onClick }: { icon: IconName; label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void }) => (
  <button type="button" className="round" aria-label={label} onClick={onClick}><Icon name={icon} /></button>
);
export const BackButton = () => <IconButton icon="back" label="Back" onClick={useClose()} />;
export const CancelButton = ({ label = 'Cancel' }: { label?: string }) => <IconButton icon="close" label={label} onClick={useLeave()} />;

interface ButtonProps { children: ReactNode; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; role?: 'main' | 'quiet' | 'danger'; icon?: IconName; wide?: boolean; small?: boolean; label?: string }
export const Button = ({ children, onClick, role = 'quiet', icon, wide, small, label }: ButtonProps) => (
  <button type="button" className="button" data-role={role} data-wide={wide || undefined} data-small={small || undefined} aria-label={label} onClick={onClick}>
    {icon && <Icon name={icon} size={20} />}{children}
  </button>
);

/** A rounded group of rows, with an optional heading above and note below. */
export function Group({ title, action, note, children, className }: { title?: string; action?: ReactNode; note?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section className="block" aria-labelledby={title ? id : undefined}>
      {title && <div className="block-head"><h2 id={id}>{title}</h2>{action}</div>}
      <div className={`group ${className ?? ''}`}>{children}</div>
      {note && <p className="block-note">{note}</p>}
    </section>
  );
}

interface RowProps { title: ReactNode; sub?: ReactNode; lead?: ReactNode; end?: ReactNode; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void; chevron?: boolean; tone?: 'tint' | 'danger' }
export function Row({ title, sub, lead, end, onClick, chevron, tone }: RowProps) {
  const inside = (
    <>
      {lead}
      <span className="row-text"><span className="row-title">{title}</span>{sub && <span className="row-sub">{sub}</span>}</span>
      {end && <span className="row-end">{end}</span>}
      {chevron && <span className="chevron"><Icon name="forward" size={16} /></span>}
    </>
  );
  return onClick
    ? <button type="button" className="row" data-tone={tone} onClick={onClick}>{inside}</button>
    : <div className="row" data-tone={tone}>{inside}</div>;
}

export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  const step = (by: number) => onChange(options[(at + by + options.length) % options.length].value);
  return (
    <div className="segments" role="radiogroup" aria-label={label} style={{ '--n': options.length, '--at': at } as React.CSSProperties}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        step(by);
        (e.currentTarget.querySelectorAll('button')[(at + by + options.length) % options.length] as HTMLElement).focus();
      }}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, label, onChange }: { value: number; min: number; max: number; label: string; onChange: (n: number) => void }) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Fewer" disabled={value <= min} onClick={() => onChange(value - 1)}><Icon name="minus" size={18} /></button>
      <output>{value}</output>
      <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" size={18} /></button>
    </span>
  );
}

export const Empty = ({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) => (
  <div className="empty"><Icon name={icon} size={44} /><h2>{title}</h2><p>{children}</p></div>
);

export const Medal = ({ count, label }: { count?: number; label?: string }) => (
  <span className="medal" role="img" aria-label={count === undefined ? 'Personal record' : `${count} personal ${count === 1 ? 'record' : 'records'}`}>
    <Icon name="medal" size={17} />{label ?? count}
  </span>
);

export const Stats = ({ items }: { items: { label: string; value: string }[] }) => (
  <dl className="stats">
    {items.map((s) => {
      // "1 h 12 min" reads better with the numbers large and the units small.
      const parts = s.value.split(/([\d.,:]+)/).filter(Boolean);
      return <div key={s.label}><dt>{s.label}</dt><dd>{parts.map((p, i) => (/\d/.test(p) ? <b key={i}>{p}</b> : <span key={i}>{p}</span>))}</dd></div>;
    })}
  </dl>
);

import type { ReactNode } from 'react';
import type { Kind } from '../model/types.ts';

/** Drawn on a 24 by 24 grid with a round 1.9 stroke, to sit next to the system font. */
const SHAPES = {
  dumbbell: <><path d="M2.6 10v4M6 6.8v10.4M18 6.8v10.4M21.4 10v4M6 12h12" strokeWidth="2.4" /></>,
  history: <><path d="M4.6 7.6a8.6 8.6 0 1 1-1.2 4.9" /><path d="M4.2 3.6v4.3h4.3M12 7.6V12l3 1.9" /></>,
  progress: <><path d="M3.2 17.2 9 10.8l4 3.7 7.6-8.3" /><path d="M15.4 6h5.4v5.4" /></>,
  scale: <><rect x="3.4" y="3.4" width="17.2" height="17.2" rx="5" /><path d="M7.4 9.9a6.6 6.6 0 0 1 9.2 0l-2.1 2.5a3.6 3.6 0 0 0-5 0Z" /></>,
  gear: <><path d="M10.26 5.01L10.55 2.81L13.45 2.81L13.74 5.01L15.71 5.83L17.47 4.48L19.52 6.53L18.17 8.29L18.99 10.26L21.19 10.55L21.19 13.45L18.99 13.74L18.17 15.71L19.52 17.47L17.47 19.52L15.71 18.17L13.74 18.99L13.45 21.19L10.55 21.19L10.26 18.99L8.29 18.17L6.53 19.52L4.48 17.47L5.83 15.71L5.01 13.74L2.81 13.45L2.81 10.55L5.01 10.26L5.83 8.29L4.48 6.53L6.53 4.48L8.29 5.83Z" /><circle cx="12" cy="12" r="2.9" /></>,
  heart: <path d="M12 20.2C6.2 16 3.2 12.8 3.2 9.2A4.7 4.7 0 0 1 12 6.9a4.7 4.7 0 0 1 8.8 2.3c0 3.6-3 6.8-8.8 11Z" />,
  bar: <><path d="M3 3.8h18" strokeWidth="2.3" /><path d="M7.8 3.8v4.4l4.2 3 4.2-3V3.8M12 11.2v5l-2.4 4.6M12 16.2l2.4 4.6" /><circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none" /></>,
  stopwatch: <><circle cx="12" cy="13.6" r="7.2" /><path d="M12 13.6V9.8M9.8 2.9h4.4M12 2.9v3.3" /></>,
  medal: <><circle cx="12" cy="15" r="5.6" /><path d="M8.4 10.6 5.2 3.2h4.4L12 8.4l2.4-5.2h4.4l-3.2 7.4" /></>,
  plus: <path d="M12 5v14M5 12h14" strokeWidth="2.2" />,
  minus: <path d="M5 12h14" strokeWidth="2.2" />,
  check: <path d="m5.2 12.6 4.4 4.5 9.2-10" strokeWidth="2.6" />,
  close: <path d="m6.2 6.2 11.6 11.6M17.8 6.2 6.2 17.8" strokeWidth="2.2" />,
  back: <path d="m14.6 4.8-7.2 7.2 7.2 7.2" strokeWidth="2.3" />,
  forward: <path d="m9.4 5.4 6.6 6.6-6.6 6.6" strokeWidth="2.3" />,
  down: <path d="m5 9 7 7 7-7" strokeWidth="2.3" />,
  more: <><circle cx="5.2" cy="12" r="1.9" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" /><circle cx="18.8" cy="12" r="1.9" fill="currentColor" stroke="none" /></>,
  search: <><circle cx="10.6" cy="10.6" r="6.6" /><path d="m15.5 15.5 4.9 4.9" /></>,
  trash: <path d="M4.4 6.6h15.2M9.4 6.6V4.3h5.2v2.3M6.2 6.6l.9 13h9.8l.9-13M10.2 10.4v5.6M13.8 10.4v5.6" />,
  pencil: <path d="m4.2 19.8.9-4.3L16.3 4.3a1.7 1.7 0 0 1 2.4 0l1 1a1.7 1.7 0 0 1 0 2.4L8.5 18.9Z" />,
  handle: <path d="M4.5 8h15M4.5 12h15M4.5 16h15" />,
  reorder: <path d="M8 19.5v-15M4.3 8.2 8 4.5l3.7 3.7M16 4.5v15M12.3 15.8l3.7 3.7 3.7-3.7" />,
  swap: <path d="M4.5 8.5h15l-3.7-3.7M19.5 15.5h-15l3.7 3.7" />,
  share: <path d="M8.2 9H6.7a1.9 1.9 0 0 0-1.9 1.9v7.7a1.9 1.9 0 0 0 1.9 1.9h10.6a1.9 1.9 0 0 0 1.9-1.9v-7.7A1.9 1.9 0 0 0 17.3 9h-1.5M12 14.5V3.2M8.5 6.5 12 3l3.5 3.5" />,
  restore: <path d="M8.2 9H6.7a1.9 1.9 0 0 0-1.9 1.9v7.7a1.9 1.9 0 0 0 1.9 1.9h10.6a1.9 1.9 0 0 0 1.9-1.9v-7.7A1.9 1.9 0 0 0 17.3 9h-1.5M12 3v11.5M8.5 11 12 14.5l3.5-3.5" />,
  pageMenu: <path d="M4 7h16M4 12h16M4 17h9.5" />,
  addBox: <><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M12 8.2v7.6M8.2 12h7.6" /></>,
  note: <><path d="M5 4.5h14v10l-5 5H5Z" /><path d="M19 14.5h-5v5M8.5 9h7M8.5 12.5h4" /></>,
  backspace: <path d="M8.8 5.5h10a1.9 1.9 0 0 1 1.9 1.9v9.2a1.9 1.9 0 0 1-1.9 1.9h-10L3 12ZM11 9.5l5 5M16 9.5l-5 5" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {SHAPES[name]}
  </svg>
);

const KIND_ICON: Record<Kind, IconName> = { lift: 'dumbbell', bodyweight: 'bar', hold: 'stopwatch', cardio: 'heart' };
export const KindIcon = ({ kind }: { kind: Kind }) => <span className="kind" data-kind={kind}><Icon name={KIND_ICON[kind]} size={18} /></span>;

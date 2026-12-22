import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { Icon, type IconName } from './icons.tsx';

/**
 * Everything that stacks on the screen: pages pushed inside a tab, sheets over the tabs,
 * then menus, alerts and the short messages at the top. Layers stay mounted underneath,
 * so going back always finds the page where you left it.
 */
export type Tab = 'workout' | 'history' | 'progress' | 'weight';

interface Layer {
  key: number;
  node: ReactNode;
  closing?: boolean;
  /** Skip the slide: a finger already moved it, or it was open from the start. */
  still?: boolean;
}
type SheetSize = 'full' | 'tall' | 'fit';
interface Sheet extends Layer { label: string; size: SheetSize; from: Element | null }
interface Action { label: string; value: string; role?: 'main' | 'danger' | 'cancel' }
interface Alert { title: string; text?: string; actions: Action[]; answer: (value: string) => void; from: Element | null }
export interface MenuItem { label: string; icon: IconName; danger?: boolean; pick: () => void }
interface Menu { items: MenuItem[]; box: DOMRect; from: HTMLElement }

interface Ui {
  tab: Tab;
  pages: Record<Tab, Layer[]>;
  sheets: Sheet[];
  alerts: Alert[];
  menu: Menu | null;
  toast: { key: number; text: string } | null;
}

let ui: Ui = { tab: 'workout', pages: { workout: [], history: [], progress: [], weight: [] }, sheets: [], alerts: [], menu: null, toast: null };
let nextKey = 1;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const set = (patch: Partial<Ui>) => { ui = { ...ui, ...patch }; listeners.forEach((f) => f()); };
export const useUi = <T,>(pick: (u: Ui) => T): T => useSyncExternalStore(subscribe, () => pick(ui));

const setPages = (tab: Tab, change: (list: Layer[]) => Layer[]) => set({ pages: { ...ui.pages, [tab]: change(ui.pages[tab]) } });

/** Tapping the tab you're on goes back to its first page, then to the top. */
export function goTab(tab: Tab) {
  if (tab !== ui.tab) return set({ tab });
  const top = ui.pages[tab].findLast((p) => !p.closing);
  if (top) return setPages(tab, () => [{ ...top, closing: true }]);
  document.querySelector(`[data-tab="${tab}"] > .screen > .scroll`)?.scrollTo({ top: 0, behavior: 'smooth' });
}

export const push = (node: ReactNode) => setPages(ui.tab, (list) => [...list, { key: nextKey++, node }]);
function popPage(key: number, still = false) {
  for (const tab of Object.keys(ui.pages) as Tab[]) {
    if (ui.pages[tab].some((p) => p.key === key)) setPages(tab, (list) => list.map((p) => (p.key === key ? { ...p, closing: true, still } : p)));
  }
}

export function openSheet(label: string, node: ReactNode, size: SheetSize = 'tall', still = false) {
  set({ sheets: [...ui.sheets, { key: nextKey++, node, label, size, still, from: document.activeElement }], menu: null });
}
const closeSheet = (key: number, still = false) => set({ sheets: ui.sheets.map((s) => (s.key === key ? { ...s, closing: true, still } : s)) });

/** Closes every sheet at once, for flows that end somewhere else. */
export const closeSheets = () => set({ sheets: ui.sheets.map((s) => ({ ...s, closing: true, still: false })) });

/** Sheets holding edits that would be lost. Anything but Save asks before closing them. */
const guarded = new Set<number>();
async function leaveSheet(key: number) {
  if (guarded.has(key)) {
    const choice = await ask('Discard your changes?', "They haven't been saved.", [
      { label: 'Keep Editing', value: 'keep', role: 'cancel' }, { label: 'Discard', value: 'discard', role: 'danger' },
    ]);
    if (choice === 'keep') return;
  }
  closeSheet(key);
}

function removeLayer(key: number) {
  guarded.delete(key);
  const sheet = ui.sheets.find((s) => s.key === key);
  const pages = Object.fromEntries(Object.entries(ui.pages).map(([t, list]) => [t, list.filter((p) => p.key !== key)])) as Ui['pages'];
  set({ sheets: ui.sheets.filter((s) => s.key !== key), pages });
  if (sheet?.from instanceof HTMLElement && sheet.from.isConnected) sheet.from.focus({ preventScroll: true });
}

/** Shows an alert and resolves to the value of the button that was tapped. */
export const ask = (title: string, text: string, actions: Action[]) =>
  new Promise<string>((resolve) => {
    set({ menu: null, alerts: [...ui.alerts, { title, text, actions, from: document.activeElement, answer: resolve }] });
  });
export const tell = (title: string, text: string) => ask(title, text, [{ label: 'OK', value: 'ok', role: 'main' }]);

function answer(alert: Alert, value: string) {
  set({ alerts: ui.alerts.filter((a) => a !== alert) });
  if (alert.from instanceof HTMLElement && alert.from.isConnected) alert.from.focus({ preventScroll: true });
  alert.answer(value);
}

export const openMenu = (from: HTMLElement, items: MenuItem[]) => set({ menu: { items, from, box: from.getBoundingClientRect() } });
const closeMenu = () => { const from = ui.menu?.from; set({ menu: null }); from?.focus({ preventScroll: true }); };

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(text: string) {
  clearTimeout(toastTimer);
  set({ toast: { key: nextKey++, text } });
  toastTimer = setTimeout(() => set({ toast: null }), 2600);
}

interface Around { key: number; close: () => void; leave: () => void }
const LayerContext = createContext<Around>({ key: 0, close() {}, leave() {} });
/** Closes the page or sheet this component sits in. */
export const useClose = () => useContext(LayerContext).close;
/** The same, but asks first when there are unsaved edits. */
export const useLeave = () => useContext(LayerContext).leave;
export function useUnsaved(dirty: boolean) {
  const { key } = useContext(LayerContext);
  useEffect(() => { if (dirty) guarded.add(key); else guarded.delete(key); }, [key, dirty]);
}

/**
 * For a page about one item: when the item is deleted, keeps the last version on screen
 * while the page closes itself.
 */
export function useItem<T>(item: T | undefined): T | undefined {
  const kept = useRef(item);
  if (item) kept.current = item;
  const close = useClose();
  useEffect(() => { if (!item) close(); }, [!item]);
  return kept.current;
}

/* ---- Motion ----
   Played from script rather than CSS, so re-showing an element never replays its entrance. */

const EASE = 'cubic-bezier(.32,.72,0,1)';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function useSlide(layer: Layer, ref: RefObject<HTMLElement | null>, axis: 'X' | 'Y', scrim?: RefObject<HTMLElement | null>) {
  const away = axis === 'X' ? 'translateX(100%)' : 'translateY(100%)';
  useLayoutEffect(() => {
    if (layer.still) return;
    const frames = calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: away }, { transform: 'none' }];
    ref.current?.animate(frames, { duration: calm() ? 150 : 420, easing: EASE });
    scrim?.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
  }, []);
  useEffect(() => {
    if (!layer.closing) return;
    const el = ref.current;
    if (!el || layer.still) return removeLayer(layer.key);
    scrim?.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' });
    const frames = calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: getComputedStyle(el).transform }, { transform: away }];
    el.animate(frames, { duration: calm() ? 150 : 300, easing: EASE, fill: 'forwards' });
    // A timer rather than the animation's own end event, which never fires while the app is in the background.
    const timer = setTimeout(() => removeLayer(layer.key), calm() ? 150 : 290);
    return () => clearTimeout(timer);
  }, [layer.closing]);
}

/**
 * Lets a finger drag a layer away: pages from the left edge, sheets by their top bar.
 * Home Screen apps have no system back swipe, so this stands in for it.
 */
function useDragAway(ref: RefObject<HTMLElement | null>, axis: 'x' | 'y', starts: (e: TouchEvent) => boolean, gone: () => void, held?: () => boolean) {
  useEffect(() => {
    const el = ref.current!;
    let from: { x: number; y: number; at: number } | null = null;
    let moved = 0;
    let dragging = false;
    const start = (e: TouchEvent) => {
      from = e.touches.length === 1 && starts(e) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp } : null;
      dragging = false;
      moved = 0;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x;
      const dy = e.touches[0].clientY - from.y;
      const [along, across] = axis === 'x' ? [dx, dy] : [dy, dx];
      if (!dragging) {
        if (Math.abs(across) > 10 && Math.abs(across) > Math.abs(along)) { from = null; return; }
        if (along < 8) return;
        dragging = true;
      }
      if (e.cancelable) e.preventDefault();
      moved = Math.max(0, along);
      el.style.transform = axis === 'x' ? `translateX(${moved}px)` : `translateY(${moved}px)`;
    };
    const end = (e: TouchEvent) => {
      if (!from || !dragging) { from = null; return; }
      const size = axis === 'x' ? el.offsetWidth : el.offsetHeight;
      const speed = moved / Math.max(1, e.timeStamp - from.at);
      const far = e.type === 'touchend' && (moved > size * 0.35 || (moved > 40 && speed > 0.6));
      // With unsaved edits the sheet springs back and asks instead.
      const go = far && !held?.();
      const at = el.style.transform;
      from = null;
      el.style.transform = '';
      const to = go ? (axis === 'x' ? 'translateX(100%)' : 'translateY(100%)') : 'none';
      el.animate([{ transform: at }, { transform: to }], { duration: 240, easing: EASE, fill: go ? 'forwards' : 'none' });
      if (far) setTimeout(gone, 230);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
}

function PageView({ layer, covered }: { layer: Layer; covered: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useSlide(layer, ref, 'X');
  useDragAway(ref, 'x', (e) => e.touches[0].clientX < 28, () => popPage(layer.key, true));
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="page" ref={ref} tabIndex={-1} inert={covered || layer.closing}>
      <LayerContext value={useMemo(() => ({ key: layer.key, close: () => popPage(layer.key), leave: () => popPage(layer.key) }), [layer.key])}>{layer.node}</LayerContext>
    </div>
  );
}

/** One tab: its first screen with any pushed pages on top. */
export function TabView({ tab, children }: { tab: Tab; children: ReactNode }) {
  const current = useUi((u) => u.tab === tab);
  const pages = useUi((u) => u.pages[tab]);
  const seen = useRef(current);
  seen.current ||= current;
  const open = pages.filter((p) => !p.closing);
  if (!seen.current) return null;
  return (
    <section className="tab" data-tab={tab} hidden={!current}>
      <div className="screen-root" data-tab={tab} inert={open.length > 0}>{children}</div>
      {pages.map((p) => <PageView key={p.key} layer={p} covered={open.at(-1)?.key !== p.key} />)}
    </section>
  );
}

function SheetView({ sheet, covered }: { sheet: Sheet; covered: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  useSlide(sheet, ref, 'Y', scrim);
  const held = () => guarded.has(sheet.key);
  useDragAway(ref, 'y', (e) => !!(e.target as Element).closest('.bar'), () => (held() ? leaveSheet(sheet.key) : closeSheet(sheet.key, true)), held);
  const around = useMemo(() => ({ key: sheet.key, close: () => closeSheet(sheet.key), leave: () => { leaveSheet(sheet.key); } }), [sheet.key]);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="sheet-wrap" inert={covered || sheet.closing}>
      <div className="scrim" ref={scrim} onClick={around.leave} />
      <div className="sheet" data-size={sheet.size} role="dialog" aria-modal="true" aria-label={sheet.label} tabIndex={-1} ref={ref}>
        <LayerContext value={around}>{sheet.node}</LayerContext>
      </div>
    </div>
  );
}

function AlertView({ alert }: { alert: Alert }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    if (!calm()) ref.current?.animate([{ opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE });
  }, []);
  return (
    <div className="alert-wrap">
      <div className="alert" role="alertdialog" aria-modal="true" aria-labelledby="alert-title" aria-describedby="alert-text" tabIndex={-1} ref={ref}>
        <h2 id="alert-title">{alert.title}</h2>
        <p id="alert-text">{alert.text}</p>
        <div className="alert-actions" data-stacked={alert.actions.length > 2 || alert.actions.some((a) => a.label.length > 13) || undefined}>
          {alert.actions.map((a) => (
            <button key={a.value} type="button" className="button" data-role={a.role} onClick={() => answer(alert, a.value)}>{a.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function MenuView({ menu }: { menu: Menu }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const { innerWidth: w, innerHeight: h } = window;
    const below = menu.box.bottom + 6 + el.offsetHeight < h - 24;
    const right = menu.box.left + menu.box.width / 2 > w / 2;
    el.style.top = `${below ? menu.box.bottom + 6 : Math.max(12, menu.box.top - 6 - el.offsetHeight)}px`;
    el.style.left = `${Math.min(Math.max(12, right ? menu.box.right - el.offsetWidth : menu.box.left), w - el.offsetWidth - 12)}px`;
    el.style.transformOrigin = `${right ? 'right' : 'left'} ${below ? 'top' : 'bottom'}`;
    if (!calm()) el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE });
    el.querySelector('button')?.focus({ preventScroll: true });
  }, []);
  const step = (by: number) => {
    const all = [...ref.current!.querySelectorAll('button')];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + by + all.length) % all.length].focus();
  };
  return (
    <div className="menu-wrap" onClick={closeMenu}>
      <div className="menu" role="menu" ref={ref} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') step(1); else if (e.key === 'ArrowUp') step(-1); else return; e.preventDefault(); }}>
        {menu.items.map((m) => (
          <button key={m.label} type="button" role="menuitem" data-danger={m.danger || undefined} onClick={() => { closeMenu(); m.pick(); }}>
            <Icon name={m.icon} size={20} />{m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Sheets, menu, alerts and messages, in stacking order. */
export function Overlays() {
  const { sheets, menu, alerts, toast: message } = useUi((u) => u);
  const open = sheets.filter((s) => !s.closing);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const alert = ui.alerts.at(-1);
      const cancel = alert?.actions.find((a) => a.role === 'cancel') ?? (alert?.actions.length === 1 ? alert.actions[0] : undefined);
      const sheet = ui.sheets.findLast((s) => !s.closing);
      const page = ui.pages[ui.tab].findLast((p) => !p.closing);
      if (alert) { if (cancel) answer(alert, cancel.value); }
      else if (ui.menu) closeMenu();
      else if (sheet) leaveSheet(sheet.key);
      else if (page) popPage(page.key);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  // The strip behind the clock is iOS's to paint, so it gets the dimmed color separately.
  const dim = open.some((s) => s.size !== 'full') || alerts.length > 0;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-dim', dim);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dim ? '#aeaeb2' : '#f2f2f7');
  }, [dim]);
  return (
    <>
      {sheets.map((s) => <SheetView key={s.key} sheet={s} covered={open.at(-1)?.key !== s.key || alerts.length > 0 || !!menu} />)}
      {menu && <MenuView key={menu.items[0].label} menu={menu} />}
      {alerts.map((a, i) => <AlertView key={i} alert={a} />)}
      <div className="toast-wrap" role="status">{message && <div className="toast" key={message.key}>{message.text}</div>}</div>
    </>
  );
}

const covered = (u: Ui) => u.sheets.some((s) => !s.closing) || u.alerts.length > 0 || !!u.menu;
export const anythingOpen = () => covered(ui);
/** True while anything covers the tabs, so they stop taking taps and focus. */
export const useCovered = () => useUi(covered);

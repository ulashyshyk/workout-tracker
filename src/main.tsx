import { createRoot } from 'react-dom/client';
import './app.css';
import { App } from './App.tsx';
import { getState, load } from './store/app.ts';
import { openActive } from './screens/Active.tsx';
import { anythingOpen } from './ui/layers.tsx';
import { installed } from './screens/Start.tsx';

const root = document.getElementById('root')!;
const html = document.documentElement;

/* The stylesheet takes the iPhone's own text size. Keep it within what the layout can hold. */
html.style.fontSize = `${Math.min(21, Math.max(15, parseFloat(getComputedStyle(html).fontSize)))}px`;

/* On iOS 27 a Home Screen app can start below the status bar and still be told to leave room
   for it (WebKit bug 313800). When that height is already missing, don't add it again. */
function fitStatusBar() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top,0px);visibility:hidden';
  document.body.append(probe);
  const inset = probe.offsetHeight;
  probe.remove();
  const upright = innerHeight > innerWidth;
  const alreadyInset = installed && upright && inset > 0 && screen.height - innerHeight >= inset - 2;
  html.style.setProperty('--sat', alreadyInset ? '0px' : 'env(safe-area-inset-top, 0px)');
}
fitStatusBar();

/* After the keyboard closes, iOS can leave a Home Screen app shorter than the screen until it is
   relaunched. Hiding and showing the page in one step makes it measure again. */
let width = innerWidth;
let tallest = innerHeight;
addEventListener('resize', () => {
  tallest = innerWidth === width ? Math.max(tallest, innerHeight) : innerHeight;
  if (innerWidth !== width) fitStatusBar();
  width = innerWidth;
});
addEventListener('focusout', () => setTimeout(() => {
  if (document.activeElement?.matches('input, textarea')) return;
  scrollTo(0, 0);
  if (!installed || tallest - innerHeight <= 4) return;
  const scrolled = [...root.querySelectorAll('.scroll')].map((el) => [el, el.scrollTop] as const);
  root.style.display = 'none';
  void root.offsetHeight;
  root.style.display = '';
  scrolled.forEach(([el, top]) => { el.scrollTop = top; });
}, 150));

/* Safari only shows pressed buttons as pressed when the page listens for touches. */
document.addEventListener('touchstart', () => {}, { passive: true });

/* Look for a new version at launch and whenever the app comes back, since iOS keeps it
   suspended for days. A version that has arrived is switched to on the next return, unless
   something is open. */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const workers = navigator.serviceWorker;
  let running = !!workers.controller;
  let newer = false;
  workers.addEventListener('controllerchange', () => { newer = running; running = true; });
  workers.register('./sw.js').then((registration) => {
    const check = () => { registration.update().catch(() => { /* no signal */ }); };
    check();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (newer && !anythingOpen()) location.reload();
      else check();
    });
  }).catch(() => { /* the app still works, only not offline */ });
}

// iOS often closes the app in the middle of a workout, so go straight back to it.
load().then(() => { if (getState().active) openActive(true); });
createRoot(root).render(<App />);

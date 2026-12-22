import { useState } from 'react';
import { load, saveSettings } from '../store/app.ts';
import { Button, Group } from '../ui/parts.ts';
import { Icon, type IconName } from '../ui/icons.tsx';
import { useCovered } from '../ui/layers.tsx';
import { chooseBackup } from './files.ts';
import { UnitRows } from './Settings.tsx';

const ua = navigator.userAgent;
const isApple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const STAY = 'workout-tracker:stay-in-browser';
const staying = () => { try { return localStorage.getItem(STAY) === '1'; } catch { return false; } };

/** On an iPhone the app is meant to run from the Home Screen, so a Safari visit starts here. */
export const needsInstall = () => isApple && !installed && !staying();

export function Install({ onStay }: { onStay: () => void }) {
  return (
    <main className="start">
      <div className="start-scroll">
        <img src="./icon-192.png" alt="" width="92" height="92" />
        <h1>Add Workouts to your Home Screen</h1>
        <p>It then opens like any other app and works with no signal.</p>
        <ol className="steps">
          <li><span>In Safari, tap <Icon name="pageMenu" /> in the address bar, then <b>Share</b>.<small>If you see <Icon name="share" size={20} /> instead, tap that.</small></span></li>
          <li><span>Scroll down and tap <Icon name="addBox" /> <b>Add to Home Screen</b>.</span></li>
          <li><span>Leave <b>Open as Web App</b> on and tap <b>Add</b>.</span></li>
        </ol>
      </div>
      <div className="start-foot">
        <Button wide onClick={() => { try { localStorage.setItem(STAY, '1'); } catch { /* asked again next time */ } onStay(); }}>Use It in the Browser</Button>
        <p>Workouts you log in the browser don't move to the Home Screen app.</p>
      </div>
    </main>
  );
}

const POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'dumbbell', title: 'Log a set in one tap', text: 'Sets start with your last numbers. Tick them off, or change what you need.' },
  { icon: 'progress', title: 'See your progress', text: 'Every exercise gets its own chart and records.' },
  { icon: 'share', title: 'Stays on your phone', text: 'No account. Back up to a file whenever you like.' },
];

/** First launch: what the app does, and which units to use. */
export function Welcome() {
  const covered = useCovered();
  return (
    <main className="start" inert={covered}>
      <div className="start-scroll">
        <h1>Welcome to Workouts</h1>
        <ul className="points">
          {POINTS.map((p) => <li key={p.title}><Icon name={p.icon} size={34} /><span><b>{p.title}</b>{p.text}</span></li>)}
        </ul>
        <Group title="Your units"><UnitRows /></Group>
      </div>
      <div className="start-foot">
        <Button role="main" wide onClick={() => saveSettings({ welcomed: true })}>Continue</Button>
        <button type="button" className="add-set" onClick={chooseBackup}>Restore from a Backup</button>
      </div>
    </main>
  );
}

/** Saved workouts couldn't be read. Nothing is written until they can be. */
export function LoadFailed() {
  const [busy, setBusy] = useState(false);
  return (
    <main className="start">
      <div className="start-scroll">
        <h1>Couldn't open your workouts</h1>
        <p>They're still on your phone. Try again, or close the app and open it once more.</p>
      </div>
      <div className="start-foot"><Button role="main" wide onClick={async () => { if (busy) return; setBusy(true); await load(); setBusy(false); }}>Try Again</Button></div>
    </main>
  );
}

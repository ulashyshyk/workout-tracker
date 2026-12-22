import { useState } from 'react';
import { saveAgain, useApp } from './store/app.ts';
import { goTab, Overlays, TabView, toast, useCovered, useUi, type Tab } from './ui/layers.tsx';
import { Icon, type IconName } from './ui/icons.tsx';
import { Button } from './ui/parts.ts';
import { Elapsed, openActive } from './screens/Active.tsx';
import { BodyWeightTab } from './screens/BodyWeight.tsx';
import { HistoryTab } from './screens/History.tsx';
import { ProgressTab } from './screens/Progress.tsx';
import { Install, LoadFailed, needsInstall, Welcome } from './screens/Start.tsx';
import { WorkoutTab } from './screens/WorkoutTab.tsx';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'workout', label: 'Workout', icon: 'dumbbell' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'progress', label: 'Progress', icon: 'progress' },
  { id: 'weight', label: 'Body Weight', icon: 'scale' },
];

export function App() {
  const status = useApp((s) => s.status);
  const welcomed = useApp((s) => s.settings.welcomed);
  const [install, setInstall] = useState(needsInstall);
  if (install) return <Install onStay={() => setInstall(false)} />;
  if (status === 'failed') return <LoadFailed />;
  if (status === 'loading') return null;
  return <>{welcomed ? <Main /> : <Welcome />}<Overlays /></>;
}

function Main() {
  const tab = useUi((u) => u.tab);
  const covered = useCovered();
  const active = useApp((s) => s.active);
  return (
    <>
      <div className="app" inert={covered} data-active={!!active || undefined}>
        <main>
          <TabView tab="workout"><WorkoutTab /></TabView>
          <TabView tab="history"><HistoryTab /></TabView>
          <TabView tab="progress"><ProgressTab /></TabView>
          <TabView tab="weight"><BodyWeightTab /></TabView>
        </main>
        <div className="bottom">
          {active && (
            <button type="button" className="resume glass" onClick={() => openActive()}>
              <span className="pulse" /><span className="resume-name">{active.name.trim() || 'Workout'}</span><Elapsed since={active.startedAt} />
            </button>
          )}
          <nav className="tabbar glass" aria-label="Main">
            {TABS.map((t) => (
              <button key={t.id} type="button" aria-current={t.id === tab ? 'page' : undefined} onClick={() => goTab(t.id)}><Icon name={t.icon} size={25} /><span>{t.label}</span></button>
            ))}
          </nav>
        </div>
      </div>
      <UnsavedBanner />
    </>
  );
}

function UnsavedBanner() {
  const unsaved = useApp((s) => s.unsaved);
  if (!unsaved) return null;
  return (
    <div className="unsaved" role="alert">
      <p><b>Your last change isn't saved yet</b>Keep the app open and try again. If it keeps failing, free up space on your phone.</p>
      <Button small onClick={async () => { toast((await saveAgain()) ? 'Saved' : "Still couldn't save"); }}>Try Again</Button>
    </div>
  );
}

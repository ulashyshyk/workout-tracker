import { useState } from 'react';
import type { Routine } from '../model/types.ts';
import { STARTERS } from '../model/library.ts';
import { relativeDay } from '../model/dates.ts';
import { addStarter, exerciseOf, orderRoutines, saveSettings, useApp } from '../store/app.ts';
import { openSheet, push } from '../ui/layers.tsx';
import { Button, CancelButton, Group, IconButton, Row, Screen } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';
import { ReorderList } from '../ui/ReorderList.tsx';
import { beginBlank, beginRoutine } from './Active.tsx';
import { RoutineEditor, RoutinePage } from './Routines.tsx';
import { Settings } from './Settings.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';
import { backUp } from './files.ts';

/** Ask for a backup after this many workouts, since they live on this phone alone. */
const BACKUP_EVERY = 10;

export function WorkoutTab() {
  const routines = useApp((s) => s.routines);
  const create = () => openSheet('New routine', <RoutineEditor />);
  return (
    <Screen title="Workout" large right={<><UnitSwitch /><IconButton icon="gear" label="Settings" onClick={() => openSheet('Settings', <Settings />)} /></>}>
      <BackupReminder />
      <button type="button" className="blank-start block tight" onClick={beginBlank}>
        <span className="lead"><Icon name="plus" size={26} /></span>
        <span className="row-text"><span className="row-title">Blank Workout</span><span className="row-sub">Add exercises as you go</span></span>
      </button>
      {routines.length > 0 ? (
        <section className="block" aria-labelledby="routines">
          <div className="block-head">
            <h2 id="routines">Routines</h2>
            <span className="block-actions">
              {routines.length > 1 && <IconButton icon="reorder" label="Reorder routines" onClick={() => openSheet('Reorder routines', <ReorderRoutines />)} />}
              <IconButton icon="plus" label="New routine" onClick={create} />
            </span>
          </div>
          {routines.map((r) => <RoutineCard key={r.id} routine={r} />)}
        </section>
      ) : (
        <>
          <Group title="Routines" note="Save the workouts you repeat. You can change everything later.">
            <Row tone="tint" lead={<span className="lead"><Icon name="plus" /></span>} title="New Routine" onClick={create} />
          </Group>
          <Group title="Or start from these">
            {STARTERS.map((s) => (
              <Row key={s.name} title={s.name} sub={s.detail} end={<Button small label={`Add ${s.name}`} onClick={() => addStarter(s)}>Add</Button>} />
            ))}
          </Group>
        </>
      )}
    </Screen>
  );
}

function RoutineCard({ routine }: { routine: Routine }) {
  const exercises = useApp((s) => s.exercises);
  const last = useApp((s) => s.workouts.find((w) => w.routineId === routine.id));
  return (
    <div className="routine">
      <button type="button" className="routine-open" onClick={() => push(<RoutinePage id={routine.id} />)}>
        <span className="routine-name">{routine.name}</span>
        <span className="routine-list">{routine.entries.map((e) => exerciseOf(exercises, e.exerciseId).name).join(', ') || 'No exercises yet'}</span>
        <span className="routine-last">{last ? relativeDay(last.startedAt) : 'Not done yet'}</span>
      </button>
      <Button role="main" small label={`Start ${routine.name}`} onClick={() => beginRoutine(routine)}>Start</Button>
    </div>
  );
}

function ReorderRoutines() {
  const routines = useApp((s) => s.routines);
  return (
    <Screen title="Reorder" left={<CancelButton label="Done" />}>
      <div className="group block">
        <ReorderList items={routines} name={(r) => r.name} onChange={orderRoutines}>
          {(r, handle) => <div className="row"><span className="row-text"><span className="row-title">{r.name}</span></span>{handle}</div>}
        </ReorderList>
      </div>
    </Screen>
  );
}

function BackupReminder() {
  const count = useApp((s) => s.workouts.length);
  const mark = useApp((s) => s.settings.backupMark ?? 0);
  const [busy, setBusy] = useState(false);
  if (count - mark < BACKUP_EVERY) return null;
  return (
    <section className="reminder block tight" aria-label="Backup reminder">
      <p><b>Back up your workouts</b>They're only on this phone, so keep a copy in Files or iCloud Drive.</p>
      <div>
        <Button small onClick={() => saveSettings({ backupMark: count })}>Not Now</Button>
        <Button small role="main" onClick={async () => { if (busy) return; setBusy(true); await backUp(); setBusy(false); }}>Back Up</Button>
      </div>
    </section>
  );
}

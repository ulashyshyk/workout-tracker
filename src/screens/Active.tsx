import { useEffect, useRef, useState } from 'react';
import type { Routine, RoutineEntry, Workout } from '../model/types.ts';
import { groupBy, samePlan, setCount, totals } from '../model/stats.ts';
import { routineEntries } from '../model/workouts.ts';
import { clock, distance, duration, weight } from '../model/units.ts';
import { dateLong, timeText } from '../model/dates.ts';
import { discardActive, exerciseOf, finishActive, getState, saveRoutine, saveWorkout, startAgain, startBlank, startRoutine, updateActive, useApp, useIndex } from '../store/app.ts';
import { ask, closeSheets, openSheet, tell, toast, useClose } from '../ui/layers.tsx';
import { Button, Group, IconButton, KindIcon, Row, Screen, Stats } from '../ui/parts.ts';
import { useEditor } from './Editor.tsx';
import { RecordLines } from './History.tsx';
import { RoutineEditor } from './Routines.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

export const openActive = (still = false) => openSheet('Workout in progress', <ActiveWorkout />, 'full', still);

/** Starts something new, checking first if a workout is already going. */
async function begin(start: () => void) {
  if (getState().active) {
    const choice = await ask('You already have a workout going', 'Go back to it, or discard it and start this one?', [
      { label: 'Back to My Workout', value: 'resume', role: 'main' },
      { label: 'Discard and Start New', value: 'new', role: 'danger' },
      { label: 'Cancel', value: 'cancel', role: 'cancel' },
    ]);
    if (choice === 'cancel') return;
    if (choice === 'new') start();
  } else start();
  openActive();
}
export const beginBlank = () => begin(startBlank);
export const beginRoutine = (r: Routine) => begin(() => startRoutine(r));
export const beginAgain = (w: Workout) => begin(() => startAgain(w));

export function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="elapsed" role="timer">{clock((now - since) / 1000)}</span>;
}

function ActiveWorkout() {
  const active = useApp((s) => s.active);
  const kept = useRef(active);
  if (active) kept.current = active;
  // The sheet still needs something to show while it slides away after finishing.
  return kept.current && <ActiveScreen workout={kept.current} />;
}

function ActiveScreen({ workout }: { workout: Workout }) {
  const { body, pad, settle } = useEditor(workout, updateActive, true);
  const close = useClose();

  const finish = async () => {
    const plan = settle();
    const sets = plan.entries.flatMap((e) => e.sets);
    const left = sets.filter((s) => !s.done).length;
    if (left === sets.length) {
      const choice = await ask('No sets ticked yet', 'Tick the sets you did so they get saved.', [
        { label: 'Keep Going', value: 'stay', role: 'cancel' }, { label: 'Discard Workout', value: 'discard', role: 'danger' },
      ]);
      if (choice === 'discard') { closeSheets(); discardActive(); }
      return;
    }
    const choice = await ask('Finish this workout?', left ? `${left === 1 ? "1 set isn't" : `${left} sets aren't`} ticked and won't be saved.` : 'All your sets are ticked.', [
      { label: 'Keep Going', value: 'stay', role: 'cancel' }, { label: 'Finish', value: 'finish', role: 'main' },
    ]);
    if (choice !== 'finish') return;
    const done = await finishActive();
    if (!done) return void tell("Couldn't save your workout", "It's still in progress, so nothing is lost. Try Finish again.");
    closeSheets();
    openSheet('Workout summary', <Summary id={done.id} plan={routineEntries(plan)} />);
  };

  const discard = async () => {
    settle();
    const choice = await ask('Discard this workout?', "Nothing you've ticked will be saved.", [
      { label: 'Keep Going', value: 'stay', role: 'cancel' }, { label: 'Discard', value: 'discard', role: 'danger' },
    ]);
    if (choice === 'discard') { closeSheets(); discardActive(); }
  };

  return (
    <Screen title="Workout in progress" center={<Elapsed since={workout.startedAt} />} footer={pad}
      left={<IconButton icon="down" label="Hide workout" onClick={() => { settle(); close(); }} />}
      right={<><UnitSwitch /><Button role="main" small onClick={finish}>Finish</Button></>}>
      <input className="title-field" type="text" maxLength={60} autoCapitalize="words" aria-label="Workout name" value={workout.name}
        onFocus={settle} onChange={(e) => updateActive((w) => ({ ...w, name: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <p className="subtitle">Started at {timeText(workout.startedAt)}</p>
      {body}
      <textarea className="field block" rows={2} maxLength={5000} aria-label="Workout note" placeholder="How did it go?" value={workout.note ?? ''}
        onFocus={settle} onChange={(e) => updateActive((w) => ({ ...w, note: e.target.value }))} />
      <div className="block"><Button role="danger" wide onClick={discard}>Discard Workout</Button></div>
    </Screen>
  );
}

/** What the workout came to, and the chance to keep it as a routine. `plan` counts skipped sets too. */
function Summary({ id, plan }: { id: string; plan: RoutineEntry[] }) {
  const workout = useApp((s) => s.workouts.find((w) => w.id === id));
  const routine = useApp((s) => s.routines.find((r) => r.id === workout?.routineId));
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  const hits = useIndex().hits.get(id) ?? [];
  const close = useClose();
  if (!workout) return null;

  const t = totals(workout, exercises);
  const sets = setCount(t);
  const changed = routine && !samePlan(plan, routine.entries);
  const byExercise = groupBy(hits, (h) => h.exerciseId);
  const weighted = t.kg > 0 || hits.some((h) => h.key === 'weight' || h.key === 'added' || h.key === 'max');

  return (
    <Screen title={workout.name} large left={<IconButton icon="close" label="Close" onClick={close} />} right={weighted && <UnitSwitch />}>
      <p className="subtitle">{dateLong(workout.startedAt)}</p>
      <Stats items={[
        { label: 'Time', value: duration(t.ms) },
        { label: sets.label, value: String(sets.count) },
        ...(t.kg ? [{ label: 'Volume', value: weight(t.kg, settings.weightUnit, 0) }] : []),
        ...(t.meters ? [{ label: 'Distance', value: distance(t.meters, settings.distanceUnit) }] : []),
      ]} />
      {byExercise.size > 0 && (
        <Group title={hits.length === 1 ? 'New record' : 'New records'}>
          {[...byExercise].map(([exerciseId, list]) => {
            const ex = exerciseOf(exercises, exerciseId);
            return <Row key={exerciseId} lead={<KindIcon kind={ex.kind} />} title={ex.name} sub={<RecordLines hits={list} medal />} />;
          })}
        </Group>
      )}
      {changed && (
        <Group title="Keep your changes?" note={`You changed the exercises or sets of ${routine.name} today. Update it to start this way next time.`}>
          <Row tone="tint" title={`Update ${routine.name}`} onClick={() => {
            saveRoutine({ ...routine, entries: plan });
            toast(`${routine.name} updated`);
          }} />
        </Group>
      )}
      {!routine && (
        <Group title="Do this again?" note="A routine starts with these exercises, filled in with your last numbers.">
          <Row tone="tint" title="Save as Routine" onClick={() => openSheet('New routine', (
            <RoutineEditor draft={{ name: workout.name, entries: routineEntries(workout) }} onSaved={(r) => saveWorkout({ ...workout, routineId: r.id })} />
          ))} />
        </Group>
      )}
      <div className="block"><Button role="main" wide onClick={close}>Done</Button></div>
    </Screen>
  );
}

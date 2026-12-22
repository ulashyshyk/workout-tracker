import { useState } from 'react';
import type { Routine, RoutineEntry } from '../model/types.ts';
import { setsText } from '../model/units.ts';
import { relativeDay } from '../model/dates.ts';
import { uid } from '../model/id.ts';
import { deleteRoutine, exerciseOf, newRoutineOrder, saveRoutine, sessionsOf, useApp, useIndex } from '../store/app.ts';
import { ask, openSheet, push, toast, useClose, useItem, useUnsaved } from '../ui/layers.tsx';
import { BackButton, Button, CancelButton, Group, KindIcon, Row, Screen, Stepper } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';
import { ReorderList } from '../ui/ReorderList.tsx';
import { openPicker } from './Picker.tsx';
import { beginRoutine } from './Active.tsx';
import { ExercisePage } from './ExercisePage.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

const warmupsText = (n: number) => `${n} warm-up${n > 1 ? 's' : ''}`;
const planText = (e: RoutineEntry) => `${e.sets} ${e.sets === 1 ? 'set' : 'sets'}${e.warmups ? ` + ${warmupsText(e.warmups)}` : ''}`;

/** What's in a routine and what you did for each exercise last time. */
export function RoutinePage({ id }: { id: string }) {
  const routine = useItem(useApp((s) => s.routines.find((r) => r.id === id)));
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  const done = useApp((s) => s.workouts.find((w) => w.routineId === id));
  const index = useIndex();
  if (!routine) return null;
  return (
    <Screen title={routine.name} large left={<BackButton />}
      right={<><UnitSwitch /><Button small onClick={() => openSheet('Edit routine', <RoutineEditor routine={routine} />)}>Edit</Button></>}
      footer={<div className="float" data-tabs=""><Button role="main" wide onClick={() => beginRoutine(routine)}>Start Workout</Button></div>}>
      <p className="subtitle">{done ? `Last done ${relativeDay(done.startedAt).toLowerCase()}` : 'Not done yet'}</p>
      <div className="group block">
        {routine.entries.map((e) => {
          const ex = exerciseOf(exercises, e.exerciseId);
          const last = sessionsOf(index, ex.id).at(-1)?.sets.filter((s) => !s.warmup) ?? [];
          return (
            <Row key={e.id} lead={<KindIcon kind={ex.kind} />} title={ex.name} chevron onClick={() => push(<ExercisePage id={ex.id} />)}
              sub={<>{planText(e)}{last.length > 0 && <span className="record-line">Last time {setsText(last, ex.kind, ex.pace, settings)}</span>}</>} />
          );
        })}
        {!routine.entries.length && <Row title="No exercises yet" sub="Tap Edit to add some." />}
      </div>
    </Screen>
  );
}

/** Creates a routine, starts one from a finished workout, or edits an existing one. */
export function RoutineEditor({ routine, draft, onSaved }: { routine?: Routine; draft?: { name: string; entries: RoutineEntry[] }; onSaved?: (r: Routine) => void }) {
  const start = routine ?? draft;
  const exercises = useApp((s) => s.exercises);
  const count = useApp((s) => s.routines.length);
  const close = useClose();
  const [name, setName] = useState(start?.name ?? '');
  const [entries, setEntries] = useState<RoutineEntry[]>(start?.entries ?? []);
  const [problem, setProblem] = useState('');
  useUnsaved(name !== (start?.name ?? '') || entries !== (start?.entries ?? entries) || (!start && entries.length > 0));
  const nameOf = (e: RoutineEntry) => exerciseOf(exercises, e.exerciseId).name;
  const patch = (id: string, change: Partial<RoutineEntry>) => setEntries(entries.map((e) => (e.id === id ? { ...e, ...change } : e)));
  // Stays on screen at 0, so the rows below don't jump up under your finger.
  const hasWarmups = (e: RoutineEntry) => e.warmups > 0 || !!start?.entries.some((x) => x.id === e.id && x.warmups > 0);

  const save = () => {
    if (!entries.length) return setProblem('Add at least one exercise.');
    const saved: Routine = { id: routine?.id ?? uid(), order: routine?.order ?? newRoutineOrder(), name: name.trim() || `Routine ${count + 1}`, entries };
    saveRoutine(saved);
    onSaved?.(saved);
    if (!routine) toast(`${saved.name} saved`);
    close();
  };
  const remove = async () => {
    const choice = await ask(`Delete ${routine!.name}?`, 'Workouts you did with it stay in your history.', [
      { label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Delete', value: 'yes', role: 'danger' },
    ]);
    if (choice === 'yes') { close(); deleteRoutine(routine!.id); }
  };

  return (
    <Screen title={routine ? 'Edit Routine' : 'New Routine'} left={<CancelButton />} right={<Button role="main" small onClick={save}>Save</Button>}>
      <input className="field" type="text" maxLength={60} autoCapitalize="words" aria-label="Routine name" placeholder="Name, like Push Day" value={name}
        onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <Group title="Exercises" note={entries.length > 0 ? 'When you start, sets are filled in with your last numbers.' : undefined}>
        <ReorderList items={entries} name={nameOf} onChange={setEntries}>
          {(e, handle) => (
            <div className="row" data-edit="">
              <button type="button" className="remove" aria-label={`Remove ${nameOf(e)}`} onClick={() => setEntries(entries.filter((x) => x.id !== e.id))}><Icon name="minus" size={16} /></button>
              <span className="row-text"><span className="row-title">{nameOf(e)}</span></span>
              <Stepper label={`Sets of ${nameOf(e)}`} value={e.sets} min={1} max={20} onChange={(sets) => patch(e.id, { sets })} />
              {handle}
              {hasWarmups(e) && (
                <>
                  <span className="row-sub">Warm-ups</span>
                  <Stepper label={`Warm-ups of ${nameOf(e)}`} value={e.warmups} min={0} max={10} onChange={(warmups) => patch(e.id, { warmups })} />
                </>
              )}
            </div>
          )}
        </ReorderList>
        <Row tone="tint" lead={<span className="lead"><Icon name="plus" /></span>} title="Add Exercises" onClick={() => openPicker({
          title: 'Add Exercises',
          onPick: (ids) => {
            setProblem('');
            setEntries((list) => [...list, ...ids.map((id) => ({ id: uid(), exerciseId: id, warmups: 0, sets: exerciseOf(exercises, id).kind === 'cardio' ? 1 : 3 }))]);
          },
        })} />
      </Group>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {routine && <div className="block"><Button role="danger" wide onClick={remove}>Delete Routine</Button></div>}
    </Screen>
  );
}

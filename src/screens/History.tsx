import { useState } from 'react';
import type { Workout } from '../model/types.ts';
import { groupBy, missingField, recordName, recordText, setCount, setScores, totals, totalsText, type RecordHit } from '../model/stats.ts';
import { cleaned, newWorkout, reopened, routineEntries } from '../model/workouts.ts';
import { distance, duration, setText, weight } from '../model/units.ts';
import { dateLong, dayOfMonth, localInput, monthKey, monthLabel, timeText, weekdayShort } from '../model/dates.ts';
import { deleteWorkout, exerciseOf, saveWorkout, useApp, useIndex } from '../store/app.ts';
import { ask, openSheet, push, useClose, useItem, useUnsaved } from '../ui/layers.tsx';
import { BackButton, Button, CancelButton, Empty, Group, IconButton, KindIcon, Medal, Row, Screen, Stats } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';
import { useEditor } from './Editor.tsx';
import { RoutineEditor } from './Routines.tsx';
import { beginAgain } from './Active.tsx';
import { ExercisePage } from './ExercisePage.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

const PAGE = 60;

export function HistoryTab() {
  const workouts = useApp((s) => s.workouts);
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  const { hits } = useIndex();
  const [limit, setLimit] = useState(PAGE);
  const perMonth = groupBy(workouts, (w) => monthKey(w.startedAt));
  const months = groupBy(workouts.slice(0, limit), (w) => monthKey(w.startedAt));

  return (
    <Screen title="History" large right={<><UnitSwitch /><IconButton icon="plus" label="Add a past workout" onClick={() => openSheet('Past workout', <EditWorkout />)} /></>}>
      {!workouts.length && <Empty icon="history" title="No workouts yet">Finished workouts show up here. To add one you already did, tap the plus.</Empty>}
      {[...months].map(([key, list]) => {
        const total = perMonth.get(key)!.length;
        return (
          <Group key={key} title={monthLabel(list[0].startedAt)} action={<span className="count">{total} {total === 1 ? 'workout' : 'workouts'}</span>}>
            {list.map((w) => (
              <Row key={w.id} title={w.name} chevron onClick={() => push(<WorkoutPage id={w.id} />)}
                sub={<>{totalsText(totals(w, exercises), settings)}{!w.routineId && <span className="one-line">{w.entries.map((e) => exerciseOf(exercises, e.exerciseId).name).join(', ')}</span>}</>}
                lead={<span className="date"><b>{dayOfMonth(w.startedAt)}</b><span>{weekdayShort(w.startedAt)}</span></span>}
                end={hits.has(w.id) && <Medal count={hits.get(w.id)!.length} />} />
            ))}
          </Group>
        );
      })}
      {workouts.length > limit && <div className="block"><Button wide onClick={() => setLimit(limit + PAGE)}>Show Older</Button></div>}
    </Screen>
  );
}

/** "Heaviest weight 115 kg, was 112.5 kg", one line for each record. */
export function RecordLines({ hits, medal }: { hits: RecordHit[]; medal?: boolean }) {
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  return hits.map((h) => {
    const ex = exerciseOf(exercises, h.exerciseId);
    return (
      <span className="record-line" key={h.key}>
        {medal && <Icon name="medal" size={15} />}{recordName(h.key, ex.pace)} <b className="whole">{recordText(h.key, h.value, ex, settings)}</b>, was <span className="whole">{recordText(h.key, h.previous, ex, settings)}</span>
      </span>
    );
  });
}

export function WorkoutPage({ id }: { id: string }) {
  const workout = useItem(useApp((s) => s.workouts.find((w) => w.id === id)));
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  const hits = useIndex().hits.get(id) ?? [];
  if (!workout) return null;
  const t = totals(workout, exercises);
  const sets = setCount(t);
  const weighted = workout.entries.some((e) => exerciseOf(exercises, e.exerciseId).kind === 'lift' || e.sets.some((s) => s.kg));

  return (
    <Screen title={workout.name} large left={<BackButton />}
      right={<>{weighted && <UnitSwitch />}<Button small onClick={() => openSheet('Edit workout', <EditWorkout workout={workout} />)}>Edit</Button></>}>
      <p className="subtitle">{dateLong(workout.startedAt)}, {timeText(workout.startedAt)}</p>
      <Stats items={[
        ...(t.ms >= 30_000 ? [{ label: 'Time', value: duration(t.ms) }] : []),
        { label: sets.label, value: String(sets.count) },
        ...(t.kg ? [{ label: 'Volume', value: weight(t.kg, settings.weightUnit, 0) }] : []),
        ...(t.meters ? [{ label: 'Distance', value: distance(t.meters, settings.distanceUnit) }] : []),
      ]} />
      {workout.note && <p className="note">{workout.note}</p>}
      {workout.entries.map((entry) => {
        const ex = exerciseOf(exercises, entry.exerciseId);
        const mine = hits.filter((h) => h.exerciseId === ex.id);
        // The first set to reach each record gets the medal.
        const won = new Set(mine.map((h) => entry.sets.find((s) => setScores(s, ex)[h.key] === h.value)?.id));
        let count = 0;
        return (
          <section className="block" key={entry.id}>
            <div className="group">
              <Row lead={<KindIcon kind={ex.kind} />} title={<b>{ex.name}</b>} chevron onClick={() => push(<ExercisePage id={ex.id} />)} />
              <ol className="lines">
                {entry.sets.map((s) => (
                  <li key={s.id}>
                    <span className="line-no" data-warm={s.warmup || undefined}>{s.warmup ? <><span aria-hidden="true">W</span><span className="hidden">Warm-up</span></> : ++count}</span>
                    <span>{setText(s, ex.kind, ex.pace, settings)}</span>
                    {won.has(s.id) && <Medal />}
                  </li>
                ))}
              </ol>
              {mine.length > 0 && <p className="lines-note"><RecordLines hits={mine} /></p>}
            </div>
          </section>
        );
      })}
      <div className="group block">
        <Row tone="tint" title="Do This Again" onClick={() => beginAgain(workout)} />
        <Row tone="tint" title="Save as Routine" onClick={() => openSheet('New routine', <RoutineEditor draft={{ name: workout.name, entries: routineEntries(workout) }} />)} />
      </div>
    </Screen>
  );
}

/** Corrects a saved workout, or adds one you did without the app. */
function EditWorkout({ workout }: { workout?: Workout }) {
  const [first] = useState((): Workout => {
    if (workout) return reopened(workout);
    const start = Date.now() - 3_600_000;
    return { ...newWorkout(start), endedAt: Date.now() };
  });
  const [draft, setDraft] = useState(first);
  const [problem, setProblem] = useState('');
  const exercises = useApp((s) => s.exercises);
  const close = useClose();
  const { body, pad, settle } = useEditor(draft, (f) => { setProblem(''); setDraft(f); }, false);
  useUnsaved(draft !== first);

  const setTime = (key: 'startedAt' | 'endedAt', value: string) => {
    const t = new Date(value).getTime();
    if (Number.isNaN(t)) return;
    // Moving the start keeps the length, as in Calendar.
    setDraft((w) => (key === 'startedAt' ? { ...w, startedAt: t, endedAt: t + Math.max(0, w.endedAt - w.startedAt) } : { ...w, endedAt: t }));
  };

  const save = async () => {
    const w = settle();
    let incomplete = 0;
    const checked = { ...w, entries: w.entries.map((e) => ({ ...e, sets: e.sets.map((s) => {
      const done = !missingField(s, exerciseOf(exercises, e.exerciseId).kind);
      if (!done) incomplete++;
      return { ...s, done };
    }) })) };
    const clean = cleaned(checked, true);
    if (!clean.entries.length) return setProblem('Add at least one set with its numbers filled in.');
    if (clean.endedAt < clean.startedAt) return setProblem('The end is before the start.');
    if (clean.startedAt > Date.now()) return setProblem("The start is in the future.");
    if (incomplete) {
      const choice = await ask('Save without the empty sets?', `${incomplete === 1 ? '1 set is' : `${incomplete} sets are`} missing numbers and will be left out.`, [
        { label: 'Keep Editing', value: 'no', role: 'cancel' }, { label: 'Save', value: 'yes', role: 'main' },
      ]);
      if (choice === 'no') return;
    }
    saveWorkout(clean);
    close();
  };

  const remove = async () => {
    const choice = await ask('Delete this workout?', "It's removed from your history, records and charts. This can't be undone.", [
      { label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Delete', value: 'yes', role: 'danger' },
    ]);
    if (choice === 'yes') { close(); deleteWorkout(draft.id); }
  };

  return (
    <Screen title={workout ? 'Edit Workout' : 'Past Workout'} large left={<CancelButton />} footer={pad}
      right={<><UnitSwitch /><Button role="main" small onClick={save}>Save</Button></>}>
      <div className="group block first">
        <label className="row"><span className="row-text"><span className="row-title">Name</span></span>
          <input className="inline" type="text" maxLength={60} autoCapitalize="words" value={draft.name} onFocus={settle} onChange={(e) => { const name = e.target.value; setDraft((w) => ({ ...w, name })); }} /></label>
        <label className="row"><span className="row-text"><span className="row-title">Started</span></span>
          <input className="inline" type="datetime-local" value={localInput(draft.startedAt)} onFocus={settle} onChange={(e) => setTime('startedAt', e.target.value)} /></label>
        <label className="row"><span className="row-text"><span className="row-title">Ended</span></span>
          <input className="inline" type="datetime-local" value={localInput(draft.endedAt)} onFocus={settle} onChange={(e) => setTime('endedAt', e.target.value)} /></label>
      </div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {body}
      <textarea className="field block" rows={2} maxLength={5000} aria-label="Workout note" placeholder="Note" value={draft.note ?? ''}
        onFocus={settle} onChange={(e) => { const note = e.target.value; setDraft((w) => ({ ...w, note })); }} />
      {workout && <div className="block"><Button role="danger" wide onClick={remove}>Delete Workout</Button></div>}
    </Screen>
  );
}

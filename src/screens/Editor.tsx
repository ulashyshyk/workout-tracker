import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Exercise, SetEntry, SetField, WeightUnit, Workout, WorkoutEntry } from '../model/types.ts';
import { FIELDS, missingField, setScores, type Index, type RecordKey } from '../model/stats.ts';
import { carryForward, extraSet, lastTime } from '../model/workouts.ts';
import { allowsDecimal, allowsSign, fieldName, flipSign, fromRaw, header, show, showRaw, stepped, toRaw, typeKey } from '../model/entry.ts';
import { paceLabel, setBrief, setText } from '../model/units.ts';
import { exerciseOf, lastSession, plannedEntry, saveNote, useApp, useIndex } from '../store/app.ts';
import { ask, openMenu, openSheet, useClose, type MenuItem } from '../ui/layers.tsx';
import { Button, CancelButton, IconButton, KindIcon, Medal, Screen } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';
import { Keypad } from '../ui/Keypad.tsx';
import { ReorderList } from '../ui/ReorderList.tsx';
import { SwipeRow } from '../ui/SwipeRow.tsx';
import { openPicker } from './Picker.tsx';
import { ExercisePage } from './ExercisePage.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

type Change = (f: (w: Workout) => Workout) => void;

/** The number box being typed into. */
interface Open {
  entryId: string;
  setId: string;
  field: SetField;
  raw: string;
  /** The weight unit `raw` is in. */
  unit: WeightUnit;
  /** Still showing the old number, so the first key replaces it. */
  fresh: boolean;
  /** The set as it was when the box was opened. */
  before: SetEntry;
}

const inEntry = (w: Workout, entryId: string, f: (e: WorkoutEntry) => WorkoutEntry): Workout =>
  ({ ...w, entries: w.entries.map((e) => (e.id === entryId ? f(e) : e)) });
const inSets = (w: Workout, entryId: string, f: (sets: SetEntry[]) => SetEntry[]) => inEntry(w, entryId, (e) => ({ ...e, sets: f(e.sets) }));
const patchSet = (w: Workout, entryId: string, setId: string, patch: Partial<SetEntry>) =>
  inSets(w, entryId, (sets) => sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)));
const UNTICKED = { done: undefined, doneAt: undefined };

/** Sets ticked in this workout that beat your best so far, one medal per improvement. */
function newRecords(w: Workout, index: Index, exercises: Map<string, Exercise>): Set<string> {
  const found = new Set<string>();
  const running = new Map<string, Partial<Record<RecordKey, number>>>();
  for (const entry of w.entries) {
    const ex = exercises.get(entry.exerciseId);
    const old = index.bests.get(entry.exerciseId);
    if (!ex || !old) continue;
    const best = running.get(ex.id) ?? Object.fromEntries(Object.entries(old).map(([k, b]) => [k, b.value]));
    running.set(ex.id, best);
    for (const set of entry.sets) {
      if (!set.done) continue;
      for (const [key, value] of Object.entries(setScores(set, ex)) as [RecordKey, number][]) {
        const held = best[key];
        if (held !== undefined && (key === 'pace' ? value < held * (1 - 1e-9) : value > held * (1 + 1e-9))) {
          best[key] = value;
          found.add(set.id);
        }
      }
    }
  }
  return found;
}

/**
 * The exercises and sets of a workout, plus the number pad. `live` is a workout in progress,
 * where sets are ticked off one by one; otherwise you're correcting a finished one.
 */
export function useEditor(workout: Workout, change: Change, live: boolean): { body: ReactNode; pad: ReactNode; settle: () => Workout } {
  const settings = useApp((s) => s.settings);
  const exercises = useApp((s) => s.exercises);
  const notes = useApp((s) => s.notes);
  const index = useIndex();
  const [open, setOpen] = useState<Open | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const records = useMemo(() => (live ? newRecords(workout, index, exercises) : new Set<string>()), [live, workout, index, exercises]);

  const find = (w: Workout, o: { entryId: string; setId: string }) => {
    const entry = w.entries.find((e) => e.id === o.entryId);
    return { entry, set: entry?.sets.find((s) => s.id === o.setId), ex: exerciseOf(exercises, entry?.exerciseId ?? '') };
  };

  // Switching units with a weight open shows the same weight in the new one, ready to type over.
  if (open?.field === 'kg' && open.unit !== settings.weightUnit) {
    const { set, ex } = find(workout, open);
    setOpen(set ? { ...open, raw: toRaw(set, 'kg', ex, settings), unit: settings.weightUnit, fresh: true } : null);
  }

  /** The workout once the open box is left: later sets follow, and a set you emptied loses its tick. */
  const settled = (w: Workout): Workout => {
    if (!open) return w;
    const { set, ex } = find(w, open);
    if (!set || set === open.before) return w;
    const next = inSets(w, open.entryId, (sets) => carryForward(sets, open.setId, open.before));
    return set.done && missingField(set, ex.kind) ? patchSet(next, open.entryId, open.setId, UNTICKED) : next;
  };
  /** Closes the number pad and returns the workout as it now stands. */
  const settle = () => {
    const w = settled(workout);
    if (open) { change(() => w); setOpen(null); }
    return w;
  };

  const openBox = (w: Workout, entryId: string, setId: string, field: SetField) => {
    const { set, ex } = find(w, { entryId, setId });
    if (w !== workout) change(() => w);
    setOpen(set ? { entryId, setId, field, raw: toRaw(set, field, ex, settings), unit: settings.weightUnit, fresh: true, before: set } : null);
  };

  useEffect(() => {
    if (open) root.current?.querySelector('[data-on]')?.closest('.set')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open?.setId, open?.field]);

  const tick = (w: Workout, entryId: string, setId: string) => {
    const { set, ex } = find(w, { entryId, setId });
    if (!set) return;
    if (set.done) { change(() => patchSet(w, entryId, setId, UNTICKED)); setOpen(null); return; }
    const missing = missingField(set, ex.kind);
    if (missing) return openBox(w, entryId, setId, missing);
    change(() => patchSet(w, entryId, setId, { done: true, doneAt: Date.now() }));
    setOpen(null);
  };

  const pad = open && (() => {
    const { entry, set, ex } = find(workout, open);
    if (!entry || !set) return null;
    const enter = (value: number | null, raw: string, fresh = false) => {
      change((w) => patchSet(w, open.entryId, open.setId, { [open.field]: value, edited: true }));
      setOpen({ ...open, raw, fresh });
    };
    const type = (raw: string) => enter(fromRaw(raw, open.field, ex, settings), raw);
    const [first, second] = FIELDS[ex.kind];
    const following = entry.sets[entry.sets.indexOf(set) + 1];
    return (
      <Keypad
        decimal={allowsDecimal(open.field, ex, settings)} sign={allowsSign(open.field, ex)}
        next={open.field === first || (!live && following) ? 'Next' : 'Done'}
        onDigit={(d) => type(typeKey(open.fresh ? '' : open.raw, d, open.field))}
        onBackspace={() => type(open.fresh ? '' : open.raw.slice(0, -1))}
        onSign={() => type(flipSign(open.raw))}
        onStep={(by) => {
          const value = stepped(set[open.field], by, open.field, ex, settings);
          enter(value, toRaw({ ...set, [open.field]: value }, open.field, ex, settings), true);
        }}
        units={FIELDS[ex.kind].includes('kg') && <UnitSwitch />}
        onHide={settle}
        onNext={() => {
          const w = settled(workout);
          if (open.field === first) openBox(w, entry.id, set.id, second);
          else if (live && !set.done) tick(w, entry.id, set.id);
          else if (!live && following) openBox(w, entry.id, following.id, first);
          else settle();
        }}
      />
    );
  })();

  const exerciseMenu = (el: HTMLElement, entry: WorkoutEntry, ex: Exercise) => {
    settle();
    const ticked = live && entry.sets.some((s) => s.done);
    const sure = async (title: string, label: string) =>
      !ticked || (await ask(title, `The sets you ticked for ${ex.name} will be lost.`, [
        { label: 'Cancel', value: 'no', role: 'cancel' }, { label, value: 'yes', role: 'danger' },
      ])) === 'yes';
    const items: MenuItem[] = [
      { label: notes[ex.id] ? 'Edit Note' : 'Add Note', icon: 'note', pick: () => openSheet('Note', <NoteSheet ex={ex} />) },
      {
        label: 'Replace Exercise', icon: 'swap', pick: async () => {
          if (!(await sure('Replace this exercise?', 'Replace'))) return;
          openPicker({
            title: 'Replace With', single: true,
            onPick: ([id]) => change((w) => inEntry(w, entry.id, (e) => {
              const warmups = e.sets.filter((s) => s.warmup).length;
              return { ...plannedEntry(id, { warmups, sets: e.sets.length - warmups || 1 }), id: e.id };
            })),
          });
        },
      },
      ...(workout.entries.length > 1 ? [{
        label: 'Reorder Exercises', icon: 'reorder' as const, pick: () => openSheet('Reorder exercises', (
          <ReorderSheet entries={workout.entries} onChange={(ids) => change((w) => ({ ...w, entries: ids.map((id) => w.entries.find((e) => e.id === id)!).filter(Boolean) }))} />
        )),
      }] : []),
      {
        label: 'Remove Exercise', icon: 'trash', danger: true, pick: async () => {
          if (await sure('Remove this exercise?', 'Remove')) change((w) => ({ ...w, entries: w.entries.filter((e) => e.id !== entry.id) }));
        },
      },
    ];
    openMenu(el, items);
  };

  const deleteSet = (entry: WorkoutEntry, set: SetEntry) => change((w) => inSets(w, entry.id, (sets) => sets.filter((s) => s.id !== set.id)));
  /** The button takes the last set off. It sits next to Add Set, so a set you've ticked needs a second tap. */
  const removeLast = async (entry: WorkoutEntry, ex: Exercise) => {
    const set = entry.sets.at(-1)!;
    settle();
    if (live && set.done && (await ask('Remove the last set?', `You ticked ${setText(set, ex.kind, ex.pace, settings)}.`, [
      { label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Remove', value: 'yes', role: 'danger' },
    ])) !== 'yes') return;
    deleteSet(entry, set);
  };

  const setMenu = (el: HTMLElement, entry: WorkoutEntry, set: SetEntry) => {
    settle();
    openMenu(el, [
      { label: set.warmup ? 'Count as Working Set' : 'Mark as Warm-Up', icon: 'swap', pick: () => change((w) => patchSet(w, entry.id, set.id, { warmup: set.warmup ? undefined : true })) },
      { label: 'Delete Set', icon: 'trash', danger: true, pick: () => deleteSet(entry, set) },
    ]);
  };

  const body = (
    <div ref={root}>
      {workout.entries.map((entry) => {
        const ex = exerciseOf(exercises, entry.exerciseId);
        const previous = live ? lastTime(lastSession(ex.id), entry.sets) : [];
        let count = 0;
        return (
          <section className="exercise" key={entry.id} aria-label={ex.name}>
            <header>
              <button type="button" className="exercise-name" onClick={() => { settle(); openSheet(ex.name, <ExercisePage id={ex.id} sheet />); }}>
                <KindIcon kind={ex.kind} />{ex.name}
              </button>
              <IconButton icon="more" label={`Options for ${ex.name}`} onClick={(e) => exerciseMenu(e.currentTarget, entry, ex)} />
            </header>
            {notes[ex.id] && <button type="button" className="pinned" onClick={() => { settle(); openSheet('Note', <NoteSheet ex={ex} />); }}>{notes[ex.id]}</button>}
            <div className="sets" data-kind={ex.kind} data-live={live || undefined}>
              {entry.sets.length > 0 && (
                <div className="sets-head" aria-hidden="true">
                  <span>Set</span><span>{live && 'Last time'}</span>
                  {FIELDS[ex.kind].map((f) => <span key={f}>{header(f, ex, settings)}</span>)}
                </div>
              )}
              {entry.sets.map((set, i) => {
                const name = set.warmup ? 'W' : String(++count);
                const spoken = set.warmup ? 'Warm-up set' : `Set ${name}`;
                const last = previous[i];
                const pace = set.meters && set.seconds && ex.pace !== 'none' ? paceLabel(set.seconds / set.meters, ex.pace ?? 'pace', settings.distanceUnit) : '';
                return (
                  <SwipeRow key={set.id} label={`Delete ${spoken.toLowerCase()}`} onDelete={() => { settle(); deleteSet(entry, set); }}>
                    <div className="set" data-done={(live && set.done) || undefined}>
                      <button type="button" className="set-name" data-warm={set.warmup || undefined} aria-label={`${spoken} options`} onClick={(e) => setMenu(e.currentTarget, entry, set)}>{name}</button>
                      <span className="set-last">
                        {records.has(set.id) ? <Medal label="Record" /> : !live ? pace
                          : last ? setBrief(last, ex.kind, ex.pace, settings).split(' · ').map((part) => <span key={part}>{part.replace('× ', '×\u00a0')}</span>)
                          : <span aria-label="No last time">&ndash;</span>}
                      </span>
                      {FIELDS[ex.kind].map((field) => {
                        const on = open?.setId === set.id && open.field === field;
                        const text = on ? showRaw(open.raw, field) : show(set, field, ex, settings);
                        return (
                          <button key={field} type="button" className="box" data-on={on || undefined} data-fresh={(on && open.fresh && text !== '') || undefined}
                            data-planned={(live && !set.done && !set.edited) || undefined} data-long={text.length > 5 || undefined}
                            aria-label={`${spoken}, ${fieldName(field, ex, settings)}, ${text || 'empty'}`}
                            onClick={() => openBox(settled(workout), entry.id, set.id, field)}>
                            {text || (on ? '' : <span className="blank">&ndash;</span>)}
                          </button>
                        );
                      })}
                      {live && (
                        <button type="button" className="tick" role="checkbox" aria-checked={!!set.done} aria-label={`${spoken} done`} onClick={() => tick(settled(workout), entry.id, set.id)}>
                          <Icon name="check" size={20} />
                        </button>
                      )}
                      {live && pace && <span className="set-extra">{pace}</span>}
                    </div>
                  </SwipeRow>
                );
              })}
              <div className="set-actions">
                {entry.sets.length > 0 && (
                  <button type="button" className="add-set" data-quiet="" onClick={() => removeLast(entry, ex)}><Icon name="minus" size={18} />Remove Set</button>
                )}
                <button type="button" className="add-set" onClick={() => { settle(); change((w) => inSets(w, entry.id, (sets) => [...sets, extraSet(sets)])); }}>
                  <Icon name="plus" size={18} />Add Set
                </button>
              </div>
            </div>
          </section>
        );
      })}
      <Button icon="plus" wide onClick={() => {
        settle();
        openPicker({ title: 'Add Exercises', onPick: (ids) => change((w) => ({ ...w, entries: [...w.entries, ...ids.map((id) => plannedEntry(id))] })) });
      }}>Add Exercises</Button>
    </div>
  );

  return { body, pad, settle };
}

function ReorderSheet({ entries, onChange }: { entries: WorkoutEntry[]; onChange: (ids: string[]) => void }) {
  const exercises = useApp((s) => s.exercises);
  const [list, setList] = useState(entries);
  const name = (e: WorkoutEntry) => exerciseOf(exercises, e.exerciseId).name;
  return (
    <Screen title="Reorder" left={<CancelButton label="Done" />}>
      <div className="group block">
        <ReorderList items={list} name={name} onChange={(next) => { setList(next); onChange(next.map((e) => e.id)); }}>
          {(e, handle) => (
            <div className="row">
              <KindIcon kind={exerciseOf(exercises, e.exerciseId).kind} />
              <span className="row-text"><span className="row-title">{name(e)}</span></span>
              {handle}
            </div>
          )}
        </ReorderList>
      </div>
    </Screen>
  );
}

/** A note that stays with the exercise and shows every time you do it. */
function NoteSheet({ ex }: { ex: Exercise }) {
  const saved = useApp((s) => s.notes[ex.id]) ?? '';
  const [note, setNote] = useState(saved);
  const close = useClose();
  return (
    <Screen title={ex.name} left={<CancelButton />} right={<Button role="main" small onClick={() => { saveNote(ex.id, note); close(); }}>Save</Button>}>
      <textarea className="field" rows={4} maxLength={500} aria-label={`Note for ${ex.name}`} placeholder="Seat height, grip, cues…" value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="block-note">Shows every time you do this exercise.</p>
    </Screen>
  );
}

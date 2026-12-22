import { useMemo, useState } from 'react';
import type { Exercise, Kind, Muscle, PaceStyle } from '../model/types.ts';
import { KIND_NAME, matchScore, MUSCLES } from '../model/library.ts';
import { uid } from '../model/id.ts';
import { saveExercise, useApp, useIndex } from '../store/app.ts';
import { openSheet, useClose, useUnsaved } from '../ui/layers.tsx';
import { Button, CancelButton, Group, KindIcon, Row, Screen, Segments } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';

interface PickerProps { title: string; single?: boolean; onPick: (ids: string[]) => void }
export const openPicker = (p: PickerProps) => openSheet(p.title, <Picker {...p} />);

function Picker({ title, single, onPick }: PickerProps) {
  const exercises = useApp((s) => s.exercises);
  const index = useIndex();
  const close = useClose();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  const all = useMemo(() => [...exercises.values()].filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name, 'en')), [exercises]);
  const recent = useMemo(
    () => [...index.sessions].map(([id, s]) => ({ e: exercises.get(id), at: s.at(-1)!.at })).filter((x): x is { e: Exercise; at: number } => !!x.e && !x.e.archived)
      .sort((a, b) => b.at - a.at).slice(0, 8).map((x) => x.e),
    [index, exercises],
  );
  const typed = query.trim();
  const shown = all.filter((e) => !muscle || e.muscle === muscle);
  const found = typed ? shown.map((e) => ({ e, s: matchScore(e, typed) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.e) : shown;
  const exact = all.some((e) => e.name.toLowerCase() === typed.toLowerCase());

  const pick = (id: string) => {
    if (single) { onPick([id]); close(); return; }
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const create = () => openSheet('New exercise', <ExerciseEditor name={typed} muscle={muscle ?? undefined} onSaved={(e) => { setQuery(''); pick(e.id); }} />);

  const rows = (list: Exercise[]) => list.map((e) => {
    const on = picked.includes(e.id);
    return (
      <button type="button" className="row" key={e.id} role={single ? undefined : 'checkbox'} aria-checked={single ? undefined : on} onClick={() => pick(e.id)}>
        <KindIcon kind={e.kind} />
        <span className="row-text"><span className="row-title">{e.name}</span><span className="row-sub">{e.muscle}</span></span>
        {!single && <span className="circle" data-on={on || undefined}>{on && <Icon name="check" size={16} />}</span>}
      </button>
    );
  });

  return (
    <Screen title={title} left={<CancelButton />} right={<Button small onClick={create}>New</Button>}
      footer={picked.length > 0 && (
        <div className="float"><Button role="main" wide onClick={() => { onPick(picked); close(); }}>{picked.length === 1 ? 'Add 1 Exercise' : `Add ${picked.length} Exercises`}</Button></div>
      )}>
      <label className="search"><Icon name="search" size={20} />
        <input type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Search exercises" placeholder="Search" value={query}
          onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </label>
      <div className="chips" role="group" aria-label="Muscle group">
        {[null, ...MUSCLES].map((m) => <button key={m ?? 'all'} type="button" className="chip" aria-pressed={muscle === m} onClick={() => setMuscle(m)}>{m ?? 'All'}</button>)}
      </div>
      {!typed && !muscle && recent.length > 0 && <Group title="Recent">{rows(recent)}</Group>}
      {found.length > 0 && (typed || muscle
        ? <div className="group block">{rows(found)}</div>
        : MUSCLES.map((m) => <Group key={m} title={m}>{rows(found.filter((e) => e.muscle === m))}</Group>))}
      {typed && !exact && (
        <div className="group block"><Row tone="tint" lead={<span className="lead"><Icon name="addBox" /></span>} title={`Create “${typed}”`} onClick={create} /></div>
      )}
    </Screen>
  );
}

const KIND_HELP: Record<Kind, string> = {
  lift: 'Barbells, dumbbells, machines',
  bodyweight: 'Pull-ups, push-ups, added weight optional',
  hold: 'Planks, hangs, carries',
  cardio: 'Runs, rides, rows',
};

/** Creates an exercise, or edits one of your own. */
export function ExerciseEditor({ exercise, name: startName = '', muscle: startMuscle, onSaved }: { exercise?: Exercise; name?: string; muscle?: Muscle; onSaved?: (e: Exercise) => void }) {
  const exercises = useApp((s) => s.exercises);
  const used = useIndex().sessions.has(exercise?.id ?? '');
  const close = useClose();
  const [name, setName] = useState(exercise?.name ?? startName.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase()));
  const [kind, setKind] = useState<Kind>(exercise?.kind ?? (startMuscle === 'Cardio' ? 'cardio' : 'lift'));
  const [muscle, setMuscle] = useState<Muscle>(() => [exercise?.muscle, startMuscle].find((m) => m && m !== 'Cardio') ?? 'Chest');
  const [pace, setPace] = useState<PaceStyle>(exercise?.pace ?? 'pace');
  const [problem, setProblem] = useState('');
  useUnsaved(name.trim() !== (exercise?.name ?? '') && name.trim() !== startName.trim());

  const save = () => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) return setProblem('Give the exercise a name.');
    if ([...exercises.values()].some((e) => e.id !== exercise?.id && !e.archived && e.name.toLowerCase() === clean.toLowerCase())) {
      return setProblem('You already have an exercise with this name.');
    }
    const saved: Exercise = { id: exercise?.id ?? `my-${uid()}`, name: clean, kind, muscle: kind === 'cardio' ? 'Cardio' : muscle, custom: true, ...(kind === 'cardio' && { pace }) };
    saveExercise(saved);
    close();
    onSaved?.(saved);
  };

  return (
    <Screen title={exercise ? 'Edit Exercise' : 'New Exercise'} left={<CancelButton />} right={<Button role="main" small onClick={save}>Save</Button>}>
      <input className="field" type="text" maxLength={60} autoCapitalize="words" aria-label="Exercise name" aria-invalid={!!problem} placeholder="Name" value={name} onChange={(e) => { setName(e.target.value); setProblem(''); }} />
      {problem && <p className="problem" role="alert">{problem}</p>}
      <Group title="You log" note={used ? "This can't change once you've logged the exercise." : undefined}>
        {(Object.keys(KIND_NAME) as Kind[]).map((k) => (
          <button type="button" className="row" role="radio" aria-checked={k === kind} key={k} disabled={used && k !== kind} onClick={() => setKind(k)}>
            <KindIcon kind={k} />
            <span className="row-text"><span className="row-title">{KIND_NAME[k]}</span><span className="row-sub">{KIND_HELP[k]}</span></span>
            {k === kind && <span className="row-check"><Icon name="check" size={20} /></span>}
          </button>
        ))}
      </Group>
      {kind === 'cardio' ? (
        <Group title="Show speed as" className="pad">
          <Segments label="Show speed as" value={pace} onChange={setPace} options={[{ value: 'pace', label: 'Pace' }, { value: 'speed', label: 'Speed' }, { value: 'none', label: 'Neither' }]} />
        </Group>
      ) : (
        <Group title="Muscle group" className="pad">
          <div className="chips" data-wrap="" role="radiogroup" aria-label="Muscle group">
            {MUSCLES.filter((m) => m !== 'Cardio').map((m) => <button key={m} type="button" role="radio" className="chip" aria-checked={muscle === m} onClick={() => setMuscle(m)}>{m}</button>)}
          </div>
        </Group>
      )}
    </Screen>
  );
}

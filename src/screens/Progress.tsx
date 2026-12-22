import { useMemo, useState } from 'react';
import type { Exercise } from '../model/types.ts';
import { matchScore } from '../model/library.ts';
import { metricsFor } from '../model/stats.ts';
import { useApp, useIndex } from '../store/app.ts';
import { push } from '../ui/layers.tsx';
import { Empty, KindIcon, Row, Screen, Segments } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';
import { Spark } from '../ui/Chart.tsx';
import { ExercisePage } from './ExercisePage.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

type Filter = 'all' | 'lift' | 'bodyweight' | 'cardio';
const fits = (e: Exercise, f: Filter) => f === 'all' || e.kind === f || (f === 'bodyweight' && e.kind === 'hold');

/** Every exercise you've logged, latest first. */
export function ProgressTab() {
  const { sessions } = useIndex();
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const items = useMemo(() => [...sessions].flatMap(([id, list]) => {
    const ex = exercises.get(id);
    if (!ex) return [];
    // The first chart that has anything in it: a run logged by time alone has no distance.
    for (const m of metricsFor(ex, list, settings)) {
      const values = list.map(m.of).filter((v) => v !== null);
      if (values.length) return [{ ex, m, values, at: list.at(-1)!.at }];
    }
    return [];
  }).sort((a, b) => b.at - a.at), [sessions, exercises, settings]);

  const kinds = new Set(items.map((x) => (x.ex.kind === 'hold' ? 'bodyweight' : x.ex.kind)));
  const shown = items.filter((x) => fits(x.ex, filter) && matchScore(x.ex, query) > 0);

  return (
    <Screen title="Progress" large right={<UnitSwitch />}>
      {!items.length && <Empty icon="progress" title="Nothing to chart yet">Finish a workout and each exercise gets its own chart and records here.</Empty>}
      {items.length > 8 && (
        <label className="search"><Icon name="search" size={20} />
          <input type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Search your exercises" placeholder="Search" value={query}
            onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
      )}
      {kinds.size > 1 && (
        <div className="block tight"><Segments<Filter> label="Show" value={filter} onChange={setFilter} options={[
          { value: 'all', label: 'All' },
          ...(kinds.has('lift') ? [{ value: 'lift' as const, label: 'Lifting' }] : []),
          ...(kinds.has('bodyweight') ? [{ value: 'bodyweight' as const, label: 'Bodyweight' }] : []),
          ...(kinds.has('cardio') ? [{ value: 'cardio' as const, label: 'Cardio' }] : []),
        ]} /></div>
      )}
      {shown.length > 0 && (
        <div className="group block tight">
          {shown.map(({ ex, m, values }) => (
            <Row key={ex.id} lead={<KindIcon kind={ex.kind} />} title={ex.name} sub={<>{m.label} <span className="whole">{m.text(values.at(-1)!)}</span></>} chevron
              end={values.length > 1 && <Spark values={values} inverted={m.inverted} kind={ex.kind} />} onClick={() => push(<ExercisePage id={ex.id} />)} />
          ))}
        </div>
      )}
      {items.length > 0 && !shown.length && <p className="chart-empty">No matches</p>}
    </Screen>
  );
}

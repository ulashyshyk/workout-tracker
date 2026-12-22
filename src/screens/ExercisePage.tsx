import { useMemo, useState } from 'react';
import { metricsFor, RECORD_NAME, recordName, recordText, repRecords, type Metric, type RecordKey } from '../model/stats.ts';
import { clock, setsText, setText, weightNum } from '../model/units.ts';
import { relativeDay, shortDate } from '../model/dates.ts';
import { deleteExercise, exerciseOf, sessionsOf, useApp, useIndex } from '../store/app.ts';
import { ask, openMenu, openSheet, push, useClose } from '../ui/layers.tsx';
import { BackButton, Button, CancelButton, Empty, Group, IconButton, Row, Screen, Segments } from '../ui/parts.ts';
import { Chart, type Point } from '../ui/Chart.tsx';
import { ExerciseEditor } from './Picker.tsx';
import { WorkoutPage } from './History.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

const DAY = 86_400_000;
export const RANGES = [{ value: '1m', label: '1M', days: 31 }, { value: '3m', label: '3M', days: 92 }, { value: '6m', label: '6M', days: 183 }, { value: '1y', label: '1Y', days: 366 }, { value: 'all', label: 'All', days: Infinity }] as const;
export type RangeId = (typeof RANGES)[number]['value'];
export const inRange = <T extends { t: number }>(points: T[], range: RangeId): T[] => {
  const from = Date.now() - RANGES.find((r) => r.value === range)!.days * DAY;
  return points.filter((p) => p.t >= from);
};

/** "Up 7.5 kg since 3 Oct" */
function changeText(points: Point[], m: Metric): string {
  if (points.length < 2) return points.length ? relativeDay(points[0].t) : '';
  const [a, b] = [points[0], points.at(-1)!];
  const since = `since ${shortDate(a.t)}`;
  const diff = (b.v - a.v) * (m.inverted ? m.scale : 1);
  if (m.inverted) {
    const s = Math.round(Math.abs(diff));
    return s ? `${s < 60 ? `${s} s` : clock(s)} ${diff < 0 ? 'faster' : 'slower'} ${since}` : `Same as ${shortDate(a.t)}`;
  }
  const text = m.text(Math.abs(diff));
  return m.text(b.v) === m.text(a.v) ? `Same as ${shortDate(a.t)}` : `${diff > 0 ? 'Up' : 'Down'} ${text} ${since}`;
}

const SHOWN = 12;

/** One exercise over time: its chart, records and every session. */
export function ExercisePage({ id, sheet }: { id: string; sheet?: boolean }) {
  const exercises = useApp((s) => s.exercises);
  const settings = useApp((s) => s.settings);
  const index = useIndex();
  const close = useClose();
  const ex = exerciseOf(exercises, id);
  const sessions = sessionsOf(index, id);
  const bests = index.bests.get(id) ?? {};
  const metrics = useMemo(() => metricsFor(ex, sessions, settings), [ex, sessions, settings]);
  const [metricId, setMetricId] = useState('');
  const [all, setAll] = useState(false);
  const metric = metrics.find((m) => m.id === metricId) ?? metrics[0];
  const points = useMemo(() => sessions.flatMap((s): Point[] => { const v = metric.of(s); return v === null ? [] : [{ t: s.at, v }]; }), [sessions, metric]);
  const span = points.length ? (Date.now() - points[0].t) / DAY : 0;
  const [range, setRange] = useState<RangeId>(span > 200 ? '6m' : 'all');
  const shown = useMemo(() => inRange(points, range), [points, range]);
  const reps = ex.kind === 'lift' ? repRecords(sessions) : [];
  const weighted = ex.kind === 'lift' || sessions.some((s) => s.sets.some((x) => x.kg));

  const menu = (el: HTMLElement) => openMenu(el, [
    { label: 'Edit Exercise', icon: 'pencil', pick: () => openSheet('Edit exercise', <ExerciseEditor exercise={ex} />) },
    {
      label: 'Delete Exercise', icon: 'trash', danger: true, pick: async () => {
        const choice = await ask(`Delete ${ex.name}?`, sessions.length ? 'It leaves your routines and the exercise list. Workouts you did with it stay.' : 'It leaves your routines and the exercise list.', [
          { label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Delete', value: 'yes', role: 'danger' },
        ]);
        if (choice === 'yes') { close(); deleteExercise(id); }
      },
    },
  ]);

  return (
    <Screen title={ex.name} large left={sheet ? <CancelButton label="Close" /> : <BackButton />}
      right={(
        <>
          {weighted && <UnitSwitch />}
          {ex.custom && !ex.archived && <IconButton icon="more" label="Exercise options" onClick={(e) => menu(e.currentTarget)} />}
        </>
      )}>
      <p className="subtitle">{ex.muscle}</p>
      {!sessions.length && <Empty icon="progress" title="Nothing logged yet">Your chart and records appear after the first workout with this exercise.</Empty>}
      {sessions.length > 0 && metrics.length > 1 && (
        <div className="block first"><Segments label="Chart" value={metric.id} onChange={setMetricId} options={metrics.map((m) => ({ value: m.id, label: m.label }))} /></div>
      )}
      {points.length > 0 && (
        <section className="group card block" aria-label={metric.title}>
          <div className="headline">
            <span>{metric.title}</span>
            <b>{metric.text((shown.at(-1) ?? points.at(-1)!).v)}</b>
            <span>{changeText(shown, metric)}</span>
          </div>
          {shown.length
            ? <Chart label={`${ex.name}, ${metric.title.toLowerCase()} over time`} points={shown} text={metric.text} axis={metric.axis} scale={metric.scale} time={metric.time} inverted={metric.inverted} kind={ex.kind} />
            : <p className="chart-empty">Nothing in this period</p>}
          {span > 92 && (
            <Segments label="Period" value={range} onChange={setRange} options={RANGES.filter((r) => r.value !== '1m').map(({ value, label }) => ({ value, label }))} />
          )}
        </section>
      )}
      {Object.keys(bests).length > 0 && (
        <Group title="Records">
          {(Object.keys(RECORD_NAME) as RecordKey[]).map((key) => {
            const best = bests[key];
            return best && (
              <Row key={key} title={recordName(key, ex.pace)} end={<b>{recordText(key, best.value, ex, settings)}</b>}
                sub={`${key === 'max' ? `${setText(best.set, ex.kind, ex.pace, settings)}, ` : ''}${relativeDay(best.at)}`} />
            );
          })}
        </Group>
      )}
      {reps.length > 1 && (
        <Group title="Heaviest by reps">
          <ul className="tiles">
            {reps.map((r) => <li key={r.reps}><span>{r.reps === 1 ? '1 rep' : `${r.reps}+ reps`}</span><b>{weightNum(r.kg, settings.weightUnit)}</b><span>{settings.weightUnit}</span></li>)}
          </ul>
        </Group>
      )}
      {sessions.length > 0 && (
        <Group title="Every time">
          {[...sessions].reverse().slice(0, all ? undefined : SHOWN).map((s) => (
            <Row key={s.workoutId} title={relativeDay(s.at)} chevron={!sheet}
              sub={setsText(s.sets.filter((x) => !x.warmup), ex.kind, ex.pace, settings) || 'Warm-up only'}
              onClick={sheet ? undefined : () => push(<WorkoutPage id={s.workoutId} />)} />
          ))}
        </Group>
      )}
      {sessions.length > SHOWN && !all && <div className="block"><Button wide onClick={() => setAll(true)}>Show All {sessions.length}</Button></div>}
    </Screen>
  );
}

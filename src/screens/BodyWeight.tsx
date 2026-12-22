import { useMemo, useState } from 'react';
import type { WeighIn, WeightUnit } from '../model/types.ts';
import { weightTrend } from '../model/stats.ts';
import { typeKey } from '../model/entry.ts';
import { fromKg, num, toKg, weight } from '../model/units.ts';
import { dayKey, dayTime, relativeDay, shortDate } from '../model/dates.ts';
import { deleteWeighIn, saveWeighIn, useApp } from '../store/app.ts';
import { ask, openSheet, useClose } from '../ui/layers.tsx';
import { Button, CancelButton, Empty, Group, IconButton, Row, Screen, Segments } from '../ui/parts.ts';
import { Chart } from '../ui/Chart.tsx';
import { Keypad } from '../ui/Keypad.tsx';
import { inRange, RANGES, type RangeId } from './ExercisePage.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

const DAY = 86_400_000;
const SHOWN = 14;

export function BodyWeightTab() {
  const list = useApp((s) => s.weighIns);
  const unit = useApp((s) => s.settings.weightUnit);
  const trend = useMemo(() => weightTrend(list), [list]);
  const span = trend.length ? (Date.now() - trend[0].t) / DAY : 0;
  const [chosen, setRange] = useState<RangeId | null>(null);
  const [all, setAll] = useState(false);
  const range = chosen ?? (span > 100 ? '3m' : 'all');
  const shown = useMemo(() => inRange(trend, range), [trend, range]);
  const text = (kg: number) => weight(kg, unit, 1);
  const latest = trend.at(-1);
  const change = shown.length > 1 ? shown.at(-1)!.average - shown[0].average : 0;
  const log = () => openSheet('Log body weight', <WeighInSheet />, 'fit');

  return (
    <Screen title="Body Weight" large right={<><UnitSwitch /><IconButton icon="plus" label="Log body weight" onClick={log} /></>}>
      {!latest && (
        <>
          <Empty icon="scale" title="No weigh-ins yet">Log your weight whenever you like. The chart smooths out day-to-day swings.</Empty>
          <Button role="main" wide onClick={log}>Log Body Weight</Button>
        </>
      )}
      {latest && (
        <section className="group card block tight" aria-label="Body weight over time">
          <div className="headline">
            <span>{relativeDay(latest.t)}</span>
            <b>{text(latest.kg)}</b>
            <span>{shown.length > 1 ? (text(Math.abs(change)) === text(0) ? `Steady since ${shortDate(shown[0].t)}` : `${change > 0 ? 'Up' : 'Down'} ${text(Math.abs(change))} since ${shortDate(shown[0].t)}`) : ''}</span>
          </div>
          {shown.length
            ? <Chart label="Body weight over time" points={shown.map((p) => ({ t: p.t, v: p.average }))} dots={shown.map((p) => ({ t: p.t, v: p.kg }))}
                text={text} lineName="7-day average" axis={(v) => num(v, 1)} scale={fromKg(1, unit)} />
            : <p className="chart-empty">Nothing in this period</p>}
          {shown.length > 1 && <p className="legend"><i data-mark="dot" />Weigh-in<i data-mark="line" />7-day average</p>}
          {span > 31 && <Segments label="Period" value={range} onChange={setRange} options={RANGES.filter((r) => r.value !== '6m').map(({ value, label }) => ({ value, label }))} />}
        </section>
      )}
      {latest && (
        <Group title="Weigh-ins">
          {[...list].reverse().slice(0, all ? undefined : SHOWN).map((w) => (
            <Row key={w.day} title={relativeDay(dayTime(w.day))} end={<b>{text(w.kg)}</b>} chevron onClick={() => openSheet('Edit weigh-in', <WeighInSheet entry={w} />, 'fit')} />
          ))}
        </Group>
      )}
      {list.length > SHOWN && !all && <div className="block"><Button wide onClick={() => setAll(true)}>Show All {list.length}</Button></div>}
    </Screen>
  );
}

/** One weigh-in per day: logging the same day again corrects it. */
function WeighInSheet({ entry }: { entry?: WeighIn }) {
  const list = useApp((s) => s.weighIns);
  const unit = useApp((s) => s.settings.weightUnit);
  const close = useClose();
  const today = dayKey(Date.now());
  const [day, setDay] = useState(entry?.day ?? today);
  const start = entry ?? list.find((w) => w.day === today) ?? list.at(-1);
  const [kg, setKg] = useState(start?.kg ?? null);
  // What's been typed so far. Switching units shows the same weight in the new one, ready to type over.
  const [typed, setTyped] = useState<{ raw: string; unit: WeightUnit } | null>(null);
  if (typed && typed.unit !== unit) setTyped(null);
  const [problem, setProblem] = useState(false);
  const fresh = typed === null;
  const raw = typed?.raw ?? (kg === null ? '' : num(fromKg(kg, unit), 1, false));
  const taken = list.some((w) => w.day === day && w.day !== entry?.day);

  const save = () => {
    if (kg === null || kg < 20 || kg > 500) return setProblem(true);
    saveWeighIn({ day, kg }, entry?.day);
    close();
  };
  const remove = async () => {
    const choice = await ask('Delete this weigh-in?', `${weight(entry!.kg, unit, 1)}, ${relativeDay(dayTime(entry!.day)).toLowerCase()}`, [
      { label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Delete', value: 'yes', role: 'danger' },
    ]);
    if (choice === 'yes') { close(); deleteWeighIn(entry!.day); }
  };
  const enter = (next: string, typing: boolean) => {
    const n = parseFloat(next);
    setProblem(false);
    setKg(Number.isNaN(n) ? null : toKg(n, unit));
    setTyped(typing ? { raw: next, unit } : null);
  };

  return (
    <Screen title={entry ? 'Edit Weigh-In' : 'Body Weight'} left={<CancelButton />}
      right={entry && <IconButton icon="trash" label="Delete weigh-in" onClick={remove} />}
      footer={(
        <Keypad decimal units={<UnitSwitch />} next="Save"
          onDigit={(d) => { const next = typeKey(fresh ? '' : raw, d, 'kg'); if ((next.split('.')[1] ?? '').length < 2) enter(next, true); }}
          onBackspace={() => enter(fresh ? '' : raw.slice(0, -1), true)}
          onStep={(by) => enter(num(Math.max(0, (parseFloat(raw) || 0) + by * 0.1), 1, false), false)}
          onNext={save} onHide={close} />
      )}>
      <p className="big-number" data-fresh={(fresh && raw !== '') || undefined}><b>{raw || '0'}</b> <span>{unit}</span></p>
      {problem && <p className="problem" role="alert">Enter a weight between {weight(20, unit, 0)} and {weight(500, unit, 0)}.</p>}
      <div className="group block">
        <label className="row"><span className="row-text"><span className="row-title">Date</span>{taken && <span className="row-sub">Replaces the weigh-in from this day</span>}</span>
          <input className="inline" type="date" max={today} value={day} onChange={(e) => { if (e.target.value && e.target.value <= today) setDay(e.target.value); }} /></label>
      </div>
    </Screen>
  );
}

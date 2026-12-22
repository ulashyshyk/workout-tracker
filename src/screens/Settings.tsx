import { relativeDay } from '../model/dates.ts';
import { KIND_NAME } from '../model/library.ts';
import type { DistanceUnit, WeightUnit } from '../model/types.ts';
import { eraseAll, saveSettings, useApp } from '../store/app.ts';
import { ask, closeSheets, openSheet, tell, toast } from '../ui/layers.tsx';
import { CancelButton, Group, KindIcon, Row, Screen, Segments } from '../ui/parts.ts';
import { Icon } from '../ui/icons.tsx';
import { ExerciseEditor } from './Picker.tsx';
import { ExercisePage } from './ExercisePage.tsx';
import { backUp, chooseBackup } from './files.ts';

export function UnitRows() {
  const { weightUnit, distanceUnit } = useApp((s) => s.settings);
  return (
    <>
      <div className="row"><span className="row-text"><span className="row-title">Weight</span></span>
        <Segments<WeightUnit> label="Weight unit" value={weightUnit} onChange={(v) => saveSettings({ weightUnit: v })} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} /></div>
      <div className="row"><span className="row-text"><span className="row-title">Distance</span></span>
        <Segments<DistanceUnit> label="Distance unit" value={distanceUnit} onChange={(v) => saveSettings({ distanceUnit: v })} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'mi' }]} /></div>
    </>
  );
}

export function Settings() {
  const { lastBackupAt } = useApp((s) => s.settings);
  const custom = useApp((s) => s.custom);
  const mine = custom.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name, 'en'));

  const erase = async () => {
    const choice = await ask('Erase everything?', "Every workout, routine and weigh-in on this phone will be deleted. This can't be undone.", [
      { label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Erase', value: 'yes', role: 'danger' },
    ]);
    if (choice !== 'yes') return;
    if (await eraseAll()) { closeSheets(); toast('Everything erased'); }
    else tell("Couldn't erase your data", 'Nothing was changed. Close the app, open it again and try once more.');
  };

  return (
    <Screen title="Settings" left={<CancelButton label="Close" />}>
      <Group title="Units"><UnitRows /></Group>
      <Group title="Backup" note="Your workouts are saved on this phone only. Removing the app from your Home Screen deletes them, so keep a backup in Files or iCloud Drive.">
        <Row tone="tint" lead={<span className="lead"><Icon name="share" /></span>} title="Back Up" sub={lastBackupAt ? `Last backup: ${relativeDay(lastBackupAt).toLowerCase()}` : 'No backup yet'} onClick={backUp} />
        <Row tone="tint" lead={<span className="lead"><Icon name="restore" /></span>} title="Restore from a Backup" onClick={chooseBackup} />
      </Group>
      <Group title="Your exercises">
        {mine.map((e) => <Row key={e.id} lead={<KindIcon kind={e.kind} />} title={e.name} sub={KIND_NAME[e.kind]} chevron onClick={() => openSheet(e.name, <ExercisePage id={e.id} sheet />)} />)}
        <Row tone="tint" lead={<span className="lead"><Icon name="plus" /></span>} title="New Exercise" onClick={() => openSheet('New exercise', <ExerciseEditor />)} />
      </Group>
      <div className="group block"><Row tone="danger" title="Erase Everything" onClick={erase} /></div>
      <p className="block-note center">Version {__VERSION__}</p>
    </Screen>
  );
}

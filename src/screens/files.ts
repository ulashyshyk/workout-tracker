import { readBackup, writeBackup } from '../model/backup.ts';
import { dayKey } from '../model/dates.ts';
import { backupData, getState, restore, saveSettings } from '../store/app.ts';
import { ask, tell, toast } from '../ui/layers.tsx';
import { shortDate } from '../model/dates.ts';

/** Opens the share sheet with the backup file, or downloads it where there isn't one. */
export async function backUp(): Promise<void> {
  const json = writeBackup(backupData(), new Date());
  const name = `Workouts ${dayKey(Date.now())}`;
  // Some browsers refuse to share .json but accept the same thing as .txt.
  const file = [
    new File([json], `${name}.json`, { type: 'application/json' }),
    new File([json], `${name}.txt`, { type: 'text/plain' }),
  ].find((f) => matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] }));

  if (file) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      return void tell("Couldn't share the backup", 'Close the app, open it again and try once more.');
    }
  } else {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.json` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  saveSettings({ lastBackupAt: Date.now(), backupMark: getState().workouts.length });
  toast('Backup made');
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function chooseBackup() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true });
  document.body.append(input);
  input.addEventListener('cancel', () => input.remove());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (file) await openBackup(await file.text().catch(() => ''));
  });
  input.click();
}

async function openBackup(text: string) {
  const found = readBackup(text);
  if (!found.ok) return void tell("Can't use this file", found.reason);
  const { workouts, routines, weighIns } = found.data;
  const from = found.exportedAt ? ` from ${shortDate(found.exportedAt)}` : '';
  const skipped = found.skipped ? ` ${plural(found.skipped, 'damaged item')} will be skipped.` : '';
  const choice = await ask('Restore this backup?',
    `It has ${plural(workouts.length, 'workout')}, ${plural(routines.length, 'routine')} and ${plural(weighIns.length, 'weigh-in')}${from}. They're added to what's already here.${skipped}`,
    [{ label: 'Cancel', value: 'no', role: 'cancel' }, { label: 'Restore', value: 'yes', role: 'main' }]);
  if (choice !== 'yes') return;
  if (await restore(found.data, found.exportedAt)) toast('Backup restored');
  else tell("Couldn't restore the backup", 'Nothing was changed. Free up some space on your phone and try again.');
}

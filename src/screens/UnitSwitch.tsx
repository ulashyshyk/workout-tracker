import type { WeightUnit } from '../model/types.ts';
import { saveSettings, useApp } from '../store/app.ts';
import { Segments } from '../ui/parts.ts';

const UNITS: { value: WeightUnit; label: string }[] = [{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }];

/**
 * Sits in the corner of every screen with weights on it, and on the number pad. It changes the
 * whole app at once. Weights are stored in kilograms, so only the numbers on screen change.
 */
export function UnitSwitch() {
  const unit = useApp((s) => s.settings.weightUnit);
  return <Segments label="Weight unit" value={unit} onChange={(weightUnit) => saveSettings({ weightUnit })} options={UNITS} />;
}

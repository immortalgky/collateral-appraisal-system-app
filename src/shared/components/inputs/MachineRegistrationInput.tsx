import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '../form/ValidationText';
import {
  composeMachineRegistration,
  countMachines,
  digitsOnly,
  parseMachineRegistration,
  type MachineRegistrationParts,
} from '../../utils/machineRegistration';
import { ERROR_TEXT, HELPER_TEXT } from './controlStyles';
import RadioGroup from './RadioGroup';
import TextInput from './TextInput';

interface MachineRegistrationInputProps {
  /** Goes on the prefix box, so the field's label points at the first thing to type in. */
  id?: string;
  /** The stored string: `41-310-306-0001`, `41-310-306-0001-0010`, or any older text. */
  value?: string | null;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /**
   * Called with the machine count when a typed number gives one (1, or end - start + 1), and with
   * the stored quantity (`getBaselineQuantity`) when the boxes are emptied again, so a number
   * that was typed over never leaves its count behind.
   */
  onQuantityChange?: (count: number | null) => void;
  /** The quantity the form loaded or was last reset with. */
  getBaselineQuantity?: () => number | null;
  /**
   * The quantity field's current value. Where there is no `getBaseline` / `getBaselineQuantity` (a
   * row of a field array, whose index shifts when a row is removed) the box keeps the number and
   * quantity it was handed when it mounted, or last read from outside, as the ones to give back.
   */
  quantity?: number | null;
  /** Whether the boxes hold a half-typed number (the value is '' then). Told after every render. */
  onPartialChange?: (partial: boolean) => void;
  /** The value the form loaded or was last reset with: what the box goes back to when emptied. */
  getBaseline?: () => string;
  disabled?: boolean;
  error?: string;
  label?: string;
}

const EMPTY: MachineRegistrationParts = { mode: 'single', prefix: '', start: '', end: '' };

/** The boxes for a stored value: a number in the pattern fills them, any other text leaves them empty. */
const toParts = (value: string): MachineRegistrationParts => {
  const parts = parseMachineRegistration(value);
  return parts.mode === 'legacy' ? EMPTY : parts;
};

/**
 * The registration number as boxes: single machine (`NN-NNN-NNN-NNNN`) or a run
 * (`NN-NNN-NNN-NNNN-NNNN`), joined into the one string the form stores. A line under the boxes
 * always shows the value as it will be saved, whatever its format: a stored number of another
 * shape opens with empty boxes and stays untouched until a complete number is typed over it.
 *
 * Only a complete number replaces the value. While the boxes are empty or half-typed the value
 * is what the form loaded with (`getBaseline`), so nothing stored is lost and no partial text is
 * written; a half-typed number is reported through `onPartialChange` and the schema refuses it.
 */
const MachineRegistrationInput = ({
  id,
  value,
  onChange,
  onBlur,
  onQuantityChange,
  getBaselineQuantity,
  quantity,
  onPartialChange,
  getBaseline,
  disabled = false,
  error,
  label,
}: MachineRegistrationInputProps) => {
  const { t } = useTranslation('common');
  const current = value ?? '';
  const [parts, setParts] = useState(() => toParts(current));
  // The last string this box wrote or read. A different `value` is the form changing it (a reset,
  // an unregistered clamp), and the boxes follow it.
  const [synced, setSynced] = useState(current);
  // Whether this box has set the quantity since the form loaded, and so has one to give back.
  const [setQuantity, setSetQuantity] = useState(false);
  const [baseline, setBaseline] = useState({ text: current, quantity: quantity ?? null });
  if (current !== synced) {
    setSynced(current);
    setParts(toParts(current));
    setSetQuantity(false);
    setBaseline({ text: current, quantity: quantity ?? null });
  }

  const update = (next: MachineRegistrationParts) => {
    const composed = composeMachineRegistration(next);
    const written = composed || (getBaseline ? getBaseline() : baseline.text);
    setParts(next);
    setSynced(written);
    onChange(written);
    const count = composed ? countMachines(composed) : null;
    if (count !== null) {
      onQuantityChange?.(count);
      setSetQuantity(true);
    } else if (!composed && setQuantity) {
      onQuantityChange?.(getBaselineQuantity ? getBaselineQuantity() : baseline.quantity);
      setSetQuantity(false);
    }
  };
  const setMode = (mode: 'single' | 'multiple') => {
    if (mode !== parts.mode) update({ ...parts, mode, end: '' });
  };

  const composed = composeMachineRegistration(parts);
  const partial = !composed && !!(parts.prefix || parts.start || parts.end);
  const count = countMachines(current);
  // Every render, not on a change of `partial`: a form reset can drop the flag while the boxes
  // still hold their half-typed text, and the form has to hear it again.
  useEffect(() => onPartialChange?.(partial));
  // A form that drops this box (the title's type changed) must not keep a refusal for it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => onPartialChange?.(false), []);
  const modeOptions = [
    { value: 'single', label: t('machineRegistration.single') },
    { value: 'multiple', label: t('machineRegistration.multiple') },
  ];
  const digitBox = (key: 'start' | 'end') => (
    <div className="w-[5.5rem] shrink-0">
      <TextInput
        inputMode="numeric"
        maxLength={4}
        placeholder="0000"
        aria-label={t(`machineRegistration.${key}`)}
        value={parts[key]}
        disabled={disabled}
        onChange={e =>
          update({ ...parts, [key]: digitsOnly(e.target.value, 4) } as MachineRegistrationParts)
        }
        onBlur={() => {
          // "7" reads as 0007: the number is always four digits.
          if (parts[key] && parts[key].length < 4)
            update({ ...parts, [key]: parts[key].padStart(4, '0') } as MachineRegistrationParts);
          onBlur?.();
        }}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <RadioGroup
        variant="button"
        orientation="horizontal"
        label={t('machineRegistration.type')}
        options={modeOptions}
        value={parts.mode}
        // Clicking the chosen chip hands back '': the type is always one of the options.
        onChange={next => next && setMode(next as 'single' | 'multiple')}
        disabled={disabled}
      />

      <div className="flex items-center gap-2">
        <div className="w-36 shrink-0">
          <TextInput
            id={id}
            inputMode="numeric"
            inputMask="99-999-999"
            value={parts.prefix}
            disabled={disabled}
            aria-label={t('machineRegistration.prefix')}
            onChange={e => update({ ...parts, prefix: e.target.value })}
            onBlur={onBlur}
          />
        </div>
        <span aria-hidden="true">-</span>
        {digitBox('start')}
        {parts.mode === 'multiple' && (
          <>
            <span aria-hidden="true">-</span>
            {digitBox('end')}
          </>
        )}
      </div>
      {current && (
        <p className={HELPER_TEXT} data-testid="machine-registration-summary">
          <span className="font-medium text-(--palette-ink)">{current}</span>
          {count !== null && <> · {t('machineRegistration.count', { n: count })}</>}
        </p>
      )}

      {error && (
        <p className={ERROR_TEXT}>
          <ValidationText message={error} label={label} />
        </p>
      )}
    </div>
  );
};

export default MachineRegistrationInput;

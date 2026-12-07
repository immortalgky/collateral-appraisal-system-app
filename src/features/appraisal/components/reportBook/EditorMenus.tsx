import { useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';
import { STANDARD_COLORS, THEME_COLUMNS, loadRecentColors, rememberColor } from './colorPalette';
import { PickerShell } from './EditorPickers';

export interface MenuItem {
  key: string;
  label: string;
  /** Set for a choice among several (a radio), left out for a plain action. */
  checked?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface MenuPickerProps {
  /** The trigger's content; the menu opens under it. */
  label: ReactNode;
  ariaLabel: string;
  disabled?: boolean;
  /** Why it is off, as a tooltip while it is. */
  hint?: string;
  items: MenuItem[];
  panelWidth?: string;
  /** Extra classes for the trigger button. */
  triggerClassName?: string;
}

const Chevron = () => <Icon name="chevron-down" style="regular" className="size-2.5 opacity-60" />;

/** A small dropdown of choices (block style, font size, table rows / columns / cells). */
export const MenuPicker = ({
  label,
  ariaLabel,
  disabled,
  hint,
  items,
  panelWidth = 'w-44',
  triggerClassName,
}: MenuPickerProps) => (
  <PickerShell
    ariaLabel={ariaLabel}
    disabled={disabled}
    hint={hint}
    panelWidth={clsx(panelWidth, 'p-1!')}
    className={clsx('flex items-center gap-1', triggerClassName)}
    label={
      <>
        {label}
        <Chevron />
      </>
    }
  >
    {close => (
      <div role="menu" aria-label={ariaLabel} className="flex flex-col">
        {items.map(item => (
          <button
            key={item.key}
            type="button"
            role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={item.checked}
            disabled={item.disabled}
            onClick={() => {
              item.onSelect();
              close();
            }}
            className={clsx(
              'flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-xs text-(--palette-ink) hover:bg-(--palette-surface-3) disabled:pointer-events-none disabled:opacity-40',
              item.checked &&
                'bg-(--palette-accent-wash) font-semibold text-(--palette-accent-ink)',
            )}
          >
            <span className="w-3.5 shrink-0">
              {item.checked && <Icon name="check" style="regular" className="size-3" />}
            </span>
            {item.label}
          </button>
        ))}
      </div>
    )}
  </PickerShell>
);

interface ColorPickerProps {
  value: string | null;
  disabled?: boolean;
  /** `null` takes the colour off. */
  onPick: (color: string | null) => void;
}

const Swatch = ({
  color,
  label,
  current,
  onPick,
}: {
  color: string;
  label: string;
  current: boolean;
  onPick: (color: string) => void;
}) => (
  <button
    type="button"
    role="menuitemradio"
    aria-checked={current}
    aria-label={label}
    title={label}
    onClick={() => onPick(color)}
    style={{ backgroundColor: color }}
    className={clsx(
      'size-5 cursor-pointer rounded-[3px] border border-black/15',
      current
        ? 'outline-2 outline-offset-1 outline-(--palette-accent)'
        : 'hover:outline-2 hover:outline-offset-0 hover:outline-(--palette-line-strong)',
    )}
  />
);

/**
 * Word's colour picker: automatic, the ten theme columns with their five variations, the ten
 * standard colours, "more colours" (the browser's own picker), and the colours used last.
 */
export const ColorPicker = ({ value, disabled, onPick }: ColorPickerProps) => {
  const { t } = useTranslation('appraisal');
  const name = t('reportBook.editor.textColor');
  const [recent, setRecent] = useState(loadRecentColors);
  const custom = useRef<HTMLInputElement>(null);
  const closePanel = useRef<() => void>(() => {});

  const pick = (color: string) => {
    onPick(color);
    setRecent(rememberColor(color));
    closePanel.current();
  };
  const hexLabel = (hex: string) => hex;

  return (
    <>
      <PickerShell
        ariaLabel={name}
        disabled={disabled}
        panelWidth="w-auto"
        className="flex items-center gap-1"
        label={
          <>
            <span
              className="border-b-[3px] px-px font-semibold leading-none"
              style={{ borderColor: value ?? 'transparent' }}
            >
              A
            </span>
            <Chevron />
          </>
        }
      >
        {close => {
          closePanel.current = close;
          return (
            <div role="menu" aria-label={name} className="flex flex-col gap-2">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onPick(null);
                  close();
                }}
                className="flex h-7 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-xs text-(--palette-ink) hover:bg-(--palette-surface-3)"
              >
                <span
                  className="size-4 rounded-[3px] border border-black/15 bg-black"
                  aria-hidden
                />
                {t('reportBook.editor.colors.automatic')}
              </button>

              <div>
                <p className="mb-1 text-xs font-semibold text-(--palette-ink-2)">
                  {t('reportBook.editor.colors.themeTitle')}
                </p>
                <div className="grid grid-cols-10 gap-0.5">
                  {THEME_COLUMNS.map(col => (
                    <Swatch
                      key={col.base}
                      color={col.base}
                      current={value === col.base}
                      label={t(`reportBook.editor.colors.theme.${col.key}`)}
                      onPick={pick}
                    />
                  ))}
                </div>
                <div className="mt-0.5 grid grid-cols-10 gap-0.5">
                  {[0, 1, 2, 3, 4].flatMap(row =>
                    THEME_COLUMNS.map(col => {
                      const { hex, shade } = col.shades[row];
                      const label = t('reportBook.editor.colors.withShade', {
                        name: t(`reportBook.editor.colors.theme.${col.key}`),
                        shade: t(`reportBook.editor.colors.${shade.kind}`, { n: shade.n }),
                      });
                      return (
                        <Swatch
                          key={`${col.key}-${row}`}
                          color={hex}
                          current={value === hex}
                          label={label}
                          onPick={pick}
                        />
                      );
                    }),
                  )}
                </div>
              </div>

              <div>
                <p className="mb-1 text-xs font-semibold text-(--palette-ink-2)">
                  {t('reportBook.editor.colors.standardTitle')}
                </p>
                <div className="grid grid-cols-10 gap-0.5">
                  {STANDARD_COLORS.map(c => (
                    <Swatch
                      key={c.key}
                      color={c.hex}
                      current={value === c.hex}
                      label={t(`reportBook.editor.colors.standard.${c.key}`)}
                      onPick={pick}
                    />
                  ))}
                </div>
              </div>

              {recent.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-(--palette-ink-2)">
                    {t('reportBook.editor.colors.recentTitle')}
                  </p>
                  <div className="flex gap-0.5">
                    {recent.map(hex => (
                      <Swatch
                        key={hex}
                        color={hex}
                        current={value === hex}
                        label={hexLabel(hex)}
                        onPick={pick}
                      />
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => custom.current?.click()}
                className="h-7 cursor-pointer rounded-lg px-2 text-left text-xs text-(--palette-ink) hover:bg-(--palette-surface-3)"
              >
                {t('reportBook.editor.colors.more')}
              </button>
            </div>
          );
        }}
      </PickerShell>
      {/* The browser's own picker. Out of the panel: it stays when the panel closes, and its answer is a plain #rrggbb. */}
      <input
        ref={custom}
        type="color"
        tabIndex={-1}
        aria-label={t('reportBook.editor.colors.more')}
        value={value ?? '#000000'}
        onChange={e => pick(e.target.value.toLowerCase())}
        className="sr-only"
      />
    </>
  );
};

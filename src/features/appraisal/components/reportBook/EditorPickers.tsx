import { useState, type ReactNode } from 'react';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import Icon from '@shared/components/Icon';
import type { GalleryImage } from '../../types/gallery';
import { useGetReportValues } from '../../api/reportBook';

const triggerClass = (open: boolean) =>
  clsx(
    'h-7 shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2 text-xs text-(--palette-ink) hover:bg-(--palette-surface-3) disabled:pointer-events-none disabled:opacity-40',
    open && 'bg-(--palette-accent-wash) text-(--palette-accent-ink)',
  );

const panelClass =
  'z-50 rounded-xl border border-(--palette-line) bg-(--palette-surface) p-3 shadow-(--palette-shadow-lift) [--anchor-gap:0.25rem]';

interface PickerShellProps {
  label: ReactNode;
  /** The trigger's name for assistive tech and the tooltip, when its label is only an icon. */
  ariaLabel?: string;
  disabled?: boolean;
  /** Why it is off, as a tooltip while it is. */
  hint?: string;
  className?: string;
  children: (close: () => void) => ReactNode;
  panelWidth: string;
}

export const PickerShell = ({
  label,
  ariaLabel,
  disabled,
  hint,
  className,
  children,
  panelWidth,
}: PickerShellProps) => (
  <Popover className="relative" title={disabled ? hint : undefined}>
    {({ open }) => (
      <>
        <PopoverButton
          disabled={disabled}
          aria-label={ariaLabel}
          title={ariaLabel}
          className={clsx(triggerClass(open), className)}
          // keeps the editor's caret where it was
          onMouseDown={e => e.preventDefault()}
        >
          {label}
        </PopoverButton>
        <PopoverPanel anchor={{ to: 'bottom start' }} className={clsx(panelClass, panelWidth)}>
          {({ close }) => <>{children(close)}</>}
        </PopoverPanel>
      </>
    )}
  </Popover>
);

interface GalleryPickerProps {
  photos: GalleryImage[];
  disabled?: boolean;
  hint?: string;
  onInsert: (photos: GalleryImage[], columns: 1 | 2 | 3) => void;
}

/** Pick photos from this appraisal's gallery and how many go in a row. */
export const GalleryPicker = ({ photos, disabled, hint, onInsert }: GalleryPickerProps) => {
  const { t } = useTranslation('appraisal');
  return (
    <PickerShell
      disabled={disabled}
      hint={hint}
      panelWidth="w-[26rem]"
      label={t('reportBook.editor.gallery')}
    >
      {close => (
        <GalleryPanel
          photos={photos}
          onCancel={close}
          onInsert={(picked, columns) => {
            onInsert(picked, columns);
            close();
          }}
        />
      )}
    </PickerShell>
  );
};

const GalleryPanel = ({
  photos,
  onInsert,
  onCancel,
}: {
  photos: GalleryImage[];
  onInsert: GalleryPickerProps['onInsert'];
  onCancel: () => void;
}) => {
  const { t } = useTranslation('appraisal');
  const [picked, setPicked] = useState<string[]>([]);
  const [columns, setColumns] = useState<1 | 2 | 3>(2);
  const toggle = (id: string) =>
    setPicked(prev => (prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]));
  const chosen = picked.flatMap(id => photos.find(p => p.id === id) ?? []);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold text-(--palette-ink)">
          {t('reportBook.editor.gallery')}
        </span>
        <span className="text-xs text-(--palette-ink-2)">
          {t('reportBook.editor.galleryPicked', { n: picked.length })}
        </span>
      </div>
      {photos.length === 0 ? (
        <p className="py-6 text-center text-sm text-(--palette-ink-2)">
          {t('reportBook.editor.galleryEmpty')}
        </p>
      ) : (
        <div className="grid max-h-72 grid-cols-4 gap-2 overflow-y-auto">
          {photos.map(photo => {
            const on = picked.includes(photo.id);
            return (
              <button
                key={photo.id}
                type="button"
                aria-pressed={on}
                title={photo.caption ?? photo.fileName ?? ''}
                onClick={() => toggle(photo.id)}
                className="group flex cursor-pointer flex-col gap-1 text-center"
              >
                <span
                  className={clsx(
                    'relative flex h-16 items-center justify-center overflow-hidden rounded-md bg-(--palette-surface-3) ring-2',
                    on ? 'ring-(--palette-accent)' : 'ring-transparent',
                  )}
                >
                  <img
                    src={photo.thumbnailSrc || photo.src}
                    alt={photo.alt}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                  {on && (
                    <span className="absolute inset-0 flex items-center justify-center bg-(--palette-accent)/70 text-white">
                      <Icon name="check" style="solid" className="size-4" />
                    </span>
                  )}
                </span>
                <span className="truncate text-xs text-(--palette-ink-2)">
                  {photo.caption ?? photo.fileName ?? `#${photo.photoNumber}`}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-(--palette-line) pt-3">
        <div
          role="radiogroup"
          aria-label={t('reportBook.editor.perRow')}
          className="flex items-center gap-2 text-xs text-(--palette-ink-2)"
        >
          {t('reportBook.editor.perRow')}
          <span className="flex overflow-hidden rounded-lg border border-(--palette-line)">
            {([1, 2, 3] as const).map(k => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={columns === k}
                aria-label={t('reportBook.editor.perRowN', { n: k })}
                onClick={() => setColumns(k)}
                className={clsx(
                  'flex h-7 w-9 cursor-pointer items-center justify-center gap-0.5',
                  columns === k ? 'bg-primary-700' : 'bg-(--palette-surface)',
                )}
              >
                {Array.from({ length: k }, (_, i) => (
                  <span
                    key={i}
                    className={clsx(
                      'block h-3 rounded-[2px]',
                      k === 1 ? 'w-3.5' : k === 2 ? 'w-[0.4rem]' : 'w-1',
                      columns === k ? 'bg-white' : 'bg-gray-400',
                    )}
                  />
                ))}
              </button>
            ))}
          </span>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            {t('reportBook.editor.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={chosen.length === 0}
            onClick={() => onInsert(chosen, columns)}
          >
            {t('reportBook.editor.insertPhotos', { n: chosen.length })}
          </Button>
        </div>
      </div>
    </div>
  );
};

interface ValuePickerProps {
  appraisalId: string | undefined;
  disabled?: boolean;
  /** The CURRENT value, as plain text: it is not bound to the system afterwards. */
  onInsert: (text: string) => void;
}

export const ValuePicker = ({ appraisalId, disabled, onInsert }: ValuePickerProps) => (
  <ValueShell disabled={disabled}>
    {close => (
      <ValueList
        appraisalId={appraisalId}
        onPick={text => {
          onInsert(text);
          close();
        }}
      />
    )}
  </ValueShell>
);

const ValueShell = ({
  disabled,
  children,
}: {
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}) => {
  const { t } = useTranslation('appraisal');
  return (
    <PickerShell
      disabled={disabled}
      panelWidth="w-[22rem]"
      className="border border-(--palette-accent-line) font-medium text-(--palette-accent-ink)"
      label={t('reportBook.editor.values')}
    >
      {children}
    </PickerShell>
  );
};

// Its own component so the values are fetched only once the panel is open (the panel mounts lazily).
const ValueList = ({
  appraisalId,
  onPick,
}: {
  appraisalId: string | undefined;
  onPick: (text: string) => void;
}) => {
  const { t } = useTranslation('appraisal');
  const { data, isLoading, isError } = useGetReportValues(appraisalId);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between px-2">
        <span className="text-sm font-semibold text-(--palette-ink)">
          {t('reportBook.editor.valuesTitle')}
        </span>
        <span className="text-xs text-(--palette-ink-2)">{t('reportBook.editor.valuesHint')}</span>
      </div>
      <div className="flex max-h-72 flex-col overflow-y-auto">
        {isLoading && (
          <p className="px-2 py-3 text-sm text-(--palette-ink-2)">{t('reportBook.loading')}</p>
        )}
        {isError && (
          <p className="px-2 py-3 text-sm text-(--palette-req)">
            {t('reportBook.editor.valuesFailed')}
          </p>
        )}
        {data?.map(v => (
          <button
            key={v.key}
            type="button"
            disabled={!v.value}
            onClick={() => onPick(v.value)}
            className="flex cursor-pointer flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-(--palette-surface-3) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="text-xs text-(--palette-ink-2)">{v.label}</span>
            <span className="text-sm font-medium text-(--palette-ink)">{v.value || '—'}</span>
          </button>
        ))}
      </div>
      <p className="mt-1 rounded-lg bg-(--palette-surface-2) px-2.5 py-2 text-xs text-(--palette-ink-2)">
        {t('reportBook.editor.valuesNote')}
      </p>
    </div>
  );
};

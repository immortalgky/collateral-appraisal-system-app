import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import type { SectionOrientation } from '../../api/reportBook';

interface OrientationToggleProps {
  value: SectionOrientation;
  onChange: (value: SectionOrientation) => void;
  disabled?: boolean;
}

/** Portrait / landscape, each with a small page outline. */
const OrientationToggle = ({ value, onChange, disabled }: OrientationToggleProps) => {
  const { t } = useTranslation('appraisal');
  const options: { value: SectionOrientation; label: string; page: string }[] = [
    {
      value: 'Portrait',
      label: t('reportBook.custom.portrait'),
      page: 'h-[0.7857rem] w-[0.5714rem]',
    },
    {
      value: 'Landscape',
      label: t('reportBook.custom.landscape'),
      page: 'h-[0.5714rem] w-[0.7857rem]',
    },
  ];
  return (
    <div
      role="radiogroup"
      aria-label={t('reportBook.custom.orientation')}
      className={clsx(
        'flex overflow-hidden rounded-lg border border-(--palette-line-strong)',
        disabled && 'opacity-60',
      )}
    >
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={clsx(
              'flex h-7 cursor-pointer items-center gap-1.5 px-2.5 text-xs whitespace-nowrap disabled:cursor-not-allowed',
              on
                ? 'bg-primary-700 font-semibold text-white'
                : 'bg-(--palette-surface) text-(--palette-ink)',
            )}
          >
            <span
              aria-hidden
              className={clsx(
                'block rounded-[1px] border-[1.5px]',
                o.page,
                on ? 'border-white' : 'border-(--palette-ink-2)',
              )}
            />
            {o.label}
          </button>
        );
      })}
    </div>
  );
};

export default OrientationToggle;

import type { ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/components/Icon';
import { CHIP_LOOK, cardLook, type CardLookFlags } from './lineageStyles';

// A small card sample, drawn with the same classes as a real card so the legend can never drift from it.
const card = (flags: CardLookFlags) => (
  <span className={clsx('h-4 w-7 shrink-0 rounded', cardLook(flags))} />
);

/**
 * What the marks on the lineage canvas mean. Pinned at the bottom of the detail panel, open by default;
 * `<details>` gives the collapse, keyboard and screen-reader state for free.
 */
function LineageLegend() {
  const { t } = useTranslation('appraisal');
  const rows: { mark: ReactNode; label: string }[] = [
    {
      mark: (
        <Icon name="crown" style="solid" className="text-xs text-amber-600 dark:text-amber-400" />
      ),
      label: t('activityTracking.lineage.legend.root'),
    },
    { mark: card({ selected: true }), label: t('activityTracking.lineage.legend.selected') },
    { mark: card({ onMainPath: true }), label: t('activityTracking.lineage.legend.mainPath') },
    {
      mark: <Icon name="star" style="solid" className="text-xs text-sky-600 dark:text-sky-400" />,
      // The star follows the appraisal date whichever date the timeline orders by.
      label: t('activityTracking.lineage.legend.latest'),
    },
    { mark: card({ viewing: true }), label: t('activityTracking.lineage.legend.viewing') },
    {
      mark: (
        <span className={clsx('px-1.5 leading-normal', CHIP_LOOK)}>
          {t('activityTracking.lineage.legend.moreSample')}
        </span>
      ),
      label: t('activityTracking.lineage.legend.more'),
    },
  ];

  return (
    <details open className="group border-t border-(--palette-line-soft) px-4 py-2.5">
      <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-(--palette-ink-2)">
        {t('activityTracking.lineage.legend.title')}
        <Icon
          name="chevron-up"
          style="solid"
          className="text-xs transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <ul className="mt-2 grid gap-1.5">
        {rows.map(({ mark, label }) => (
          <li key={label} className="flex items-center gap-2 text-xs text-(--palette-ink)">
            <span aria-hidden className="flex w-7 shrink-0 justify-center">
              {mark}
            </span>
            {label}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default LineageLegend;

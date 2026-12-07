import type { ReactNode } from 'react';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/components/Icon';
import LineageTag from './LineageTag';
import { cardLook, type CardLookFlags } from './lineageStyles';

// A small card sample, drawn with the same classes as a real card so the legend can never drift from it.
const card = (flags: CardLookFlags) => (
  <span className={clsx('block h-4 w-7 shrink-0 rounded', cardLook(flags))} />
);

/**
 * What the marks on the lineage canvas mean: a button bottom left that opens a small popover above it.
 * Headless UI gives it Esc, click-outside and the expanded state.
 */
function LineageLegend() {
  const { t } = useTranslation('appraisal');
  const rows: { mark: ReactNode; label: string }[] = [
    { mark: card({ selected: true }), label: t('activityTracking.lineage.legend.selected') },
    { mark: card({ onMainPath: true }), label: t('activityTracking.lineage.legend.mainPath') },
    { mark: card({ viewing: true }), label: t('activityTracking.lineage.legend.viewing') },
    { mark: card({ cancelled: true }), label: t('activityTracking.lineage.legend.cancelled') },
    { mark: card({ legacy: true }), label: t('activityTracking.lineage.legend.legacy') },
    { mark: <LineageTag kind="root" />, label: t('activityTracking.lineage.legend.root') },
    { mark: <LineageTag kind="latest" />, label: t('activityTracking.lineage.legend.latest') },
  ];

  return (
    <Popover className="relative">
      <PopoverPanel className="absolute bottom-full left-0 mb-2 w-72 rounded-xl border border-(--palette-line) bg-(--palette-surface) p-3 shadow-lg">
        <ul className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-2">
          {rows.map(({ mark, label }) => (
            <li
              key={label}
              className="col-span-2 grid grid-cols-subgrid items-center text-xs text-(--palette-ink)"
            >
              <span aria-hidden className="justify-self-start">
                {mark}
              </span>
              {label}
            </li>
          ))}
        </ul>
      </PopoverPanel>
      <PopoverButton className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-(--palette-line) bg-(--palette-surface) px-2.5 text-xs text-(--palette-ink) shadow-sm hover:bg-(--palette-surface-2)">
        <Icon name="circle-info" style="solid" className="text-xs" />
        {t('activityTracking.lineage.legend.title')}
      </PopoverButton>
    </Popover>
  );
}

export default LineageLegend;

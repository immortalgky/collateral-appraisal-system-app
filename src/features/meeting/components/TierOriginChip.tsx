import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { useTranslation } from 'react-i18next';

import Icon from '@/shared/components/Icon';
import type { TierOverrideDto } from '../api/types';
import { useMeetingFormat } from '../utils/useMeetingFormat';

/**
 * Where a tier-3 case's tier came from: "By value" when its value alone is tier 3, else a violet
 * chip (the verifier raised it) that opens the reason, who chose it and when.
 */
const TierOriginChip = ({ item }: { item: TierOverrideDto }) => {
  const { t } = useTranslation('meeting');
  const { formatDateTime } = useMeetingFormat();

  if (item.criterionTier == null) {
    return <span className="text-xs text-(--palette-gray-500)">{t('tierOrigin.byValue')}</span>;
  }

  const by = item.overriddenByName ?? item.overriddenBy;
  return (
    <Popover className="relative inline-block">
      <PopoverButton className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300 dark:hover:bg-violet-500/20">
        <Icon name="chevron-up" style="solid" className="size-2.5" />
        {t('tierOrigin.chip', { tier: item.criterionTier })}
      </PopoverButton>
      <PopoverPanel
        anchor="bottom start"
        className="z-50 mt-1.5 flex w-96 max-w-[90vw] flex-col gap-1.5 rounded-xl border border-(--palette-line) bg-(--palette-surface) p-3 text-left shadow-lg"
      >
        <div className="text-sm font-semibold text-(--palette-ink)">
          {t('tierOrigin.popoverTitle', { tier: item.criterionTier })}
        </div>
        {item.overrideReason && (
          <div className="text-sm whitespace-pre-wrap text-(--palette-ink-2)">
            “{item.overrideReason}”
          </div>
        )}
        <div className="text-xs text-(--palette-gray-500)">
          {[by, t('tierOrigin.step'), item.overriddenAt && formatDateTime(item.overriddenAt)]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </PopoverPanel>
    </Popover>
  );
};

export default TierOriginChip;

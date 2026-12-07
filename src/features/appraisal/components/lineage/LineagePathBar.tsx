import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/components/Icon';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import { dateSpan, MONTH_YEAR, nodeKey, pathTo, type LineageModel } from './lineageModel';

interface LineagePathBarProps {
  model: LineageModel;
  selectedKey: string;
  /** The node the panel shows; its crumb gets a light fill. */
  shownKey: string;
  onPick: (key: string) => void;
}

/**
 * The path from the Lineage Root to the selected appraisal as crumbs (each picks that node), and on the right how
 * big the whole lineage is and what time it spans.
 */
function LineagePathBar({ model, selectedKey, shownKey, onPick }: LineagePathBarProps) {
  const { t } = useTranslation('appraisal');
  const formatMonth = useDateFormatter(MONTH_YEAR);
  const path = pathTo(model, selectedKey);
  const span = dateSpan(model);
  const count = model.byKey.size;

  return (
    <nav
      aria-label={t('activityTracking.lineage.pathBar.label')}
      className="flex flex-wrap items-center gap-1.5"
    >
      <span className="mr-1 text-xs text-(--palette-ink-2)">
        {t('activityTracking.lineage.pathBar.label')}
      </span>
      {path.map((node, i) => {
        const key = nodeKey(node);
        const isSelected = key === selectedKey;
        const number = node.appraisalNumber ?? '';
        const label = node.isLegacyBook
          ? `${t('activityTracking.lineage.legacyTag')} ${number}`.trim()
          : isSelected
            ? t('activityTracking.lineage.pathBar.thisOne', { number })
            : number;
        return (
          <span key={key} className="inline-flex items-center gap-1.5">
            {i > 0 && (
              <Icon
                name="chevron-right"
                style="solid"
                className="text-xs text-(--palette-gray-400)"
              />
            )}
            <button
              type="button"
              onClick={() => onPick(key)}
              aria-current={isSelected ? 'true' : undefined}
              className={clsx(
                'h-7 cursor-pointer rounded-full border px-2.5 text-sm tabular-nums',
                isSelected
                  ? 'border-primary-700 bg-primary-700 font-semibold text-white'
                  : clsx(
                      'border-(--palette-input-edge) font-medium text-(--palette-ink) hover:bg-(--palette-primary-wash)',
                      key === shownKey ? 'bg-(--palette-primary-wash)' : 'bg-(--palette-surface)',
                    ),
              )}
            >
              {label}
            </button>
          </span>
        );
      })}
      <span className="ml-auto text-xs text-(--palette-ink-2) tabular-nums">
        {span
          ? t('activityTracking.lineage.pathBar.wholeLineageSpan', {
              count,
              first: formatMonth.format(new Date(span.first)),
              last: formatMonth.format(new Date(span.last)),
            })
          : t('activityTracking.lineage.pathBar.wholeLineage', { count })}
      </span>
    </nav>
  );
}

export default LineagePathBar;

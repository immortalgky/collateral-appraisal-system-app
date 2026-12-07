import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';
import { ZOOM_STEPS, type SheetZoom } from './sheetZoom';

/** "−  75%  +  [fit the width]": the buttons for a `useSheetZoom`. */
export const ZoomControl = ({
  state,
  fitScale,
  className,
}: {
  state: SheetZoom;
  fitScale: number;
  className?: string;
}) => {
  const { t } = useTranslation('appraisal');
  const percent = state.percentOf(fitScale);
  const steps = ZOOM_STEPS as readonly number[];
  const button =
    'flex size-6 cursor-pointer items-center justify-center rounded-md text-sm font-semibold text-(--palette-ink) hover:bg-(--palette-surface-3) disabled:cursor-default disabled:text-(--palette-ink-2) disabled:hover:bg-transparent';
  return (
    <div
      role="group"
      aria-label={t('zoom.label')}
      className={clsx('flex items-center gap-0.5 text-xs text-(--palette-ink-2)', className)}
    >
      <button
        type="button"
        className={button}
        aria-label={t('zoom.out')}
        title={t('zoom.out')}
        disabled={percent <= steps[0]}
        onClick={() => state.zoomOut(fitScale)}
      >
        −
      </button>
      <span className="min-w-[2.75rem] text-center tabular-nums" aria-live="polite">
        {percent}%
      </span>
      <button
        type="button"
        className={button}
        aria-label={t('zoom.in')}
        title={t('zoom.in')}
        disabled={percent >= steps[steps.length - 1]}
        onClick={() => state.zoomIn(fitScale)}
      >
        +
      </button>
      <button
        type="button"
        aria-pressed={state.zoom === 'fit'}
        onClick={state.fit}
        aria-label={t('zoom.fit')}
        title={t('zoom.fit')}
        className={clsx(
          'ml-1 h-6 cursor-pointer rounded-md px-2 whitespace-nowrap hover:bg-(--palette-surface-3)',
          state.zoom === 'fit'
            ? 'bg-(--palette-accent-wash) font-semibold text-(--palette-accent-ink)'
            : 'text-(--palette-ink)',
        )}
      >
        {/* a narrow header keeps the icon, and the name stays in the tooltip and the label */}
        <span className="hidden @min-[40rem]:inline">{t('zoom.fit')}</span>
        <span className="inline-flex @min-[40rem]:hidden">
          <Icon name="expand" style="solid" className="size-3" />
        </span>
      </button>
    </div>
  );
};

export default ZoomControl;

import { useTranslation } from 'react-i18next';

/**
 * A pane that is on its way: a toolbar bar and an A4 sheet of grey lines, so the screen answers the
 * click at once instead of looking hung.
 */
const PaneSkeleton = ({ className }: { className?: string }) => {
  const { t } = useTranslation('appraisal');
  const line = (w: string) => <div className={`h-3 rounded bg-(--palette-surface-3) ${w}`} />;
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t('reportBook.pending.loading')}
      className={`flex min-h-0 flex-1 animate-pulse flex-col gap-3 p-5 ${className ?? ''}`}
    >
      <div className="h-9 rounded-lg bg-(--palette-surface-3)" />
      <div className="flex flex-1 flex-col gap-3 rounded-xl bg-(--palette-surface-2) p-4">
        <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-3 rounded-sm bg-(--palette-surface) p-8 shadow-xs">
          <div className="mx-auto h-4 w-2/5 rounded bg-(--palette-surface-3)" />
          {line('w-full')}
          {line('w-11/12')}
          {line('w-full')}
          {line('w-3/4')}
          <div className="h-3" />
          {line('w-full')}
          {line('w-10/12')}
          {line('w-2/3')}
        </div>
      </div>
    </div>
  );
};

export default PaneSkeleton;

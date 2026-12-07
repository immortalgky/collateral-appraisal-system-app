import { Trans, useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import Icon from '@shared/components/Icon';

/** "Replaced by <section>" with a restore button: shown on a system part that a custom section replaces. */
const ReplacedBanner = ({
  title,
  readOnly,
  onRestore,
}: {
  /** Title of the custom section that replaces the part. */
  title: string;
  readOnly: boolean;
  onRestore: () => void;
}) => {
  const { t } = useTranslation('appraisal');
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
      <span>
        <Trans
          i18nKey="reportBook.system.replacedBy"
          ns="appraisal"
          values={{ title }}
          components={{ b: <strong /> }}
        />
      </span>
      {!readOnly && (
        <Button type="button" variant="outline" size="sm" onClick={onRestore}>
          <Icon name="rotate-left" style="solid" className="mr-1.5 size-3" />
          {t('reportBook.outline.restore')}
        </Button>
      )}
    </div>
  );
};

export default ReplacedBanner;

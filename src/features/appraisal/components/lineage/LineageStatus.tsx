import { useTranslation } from 'react-i18next';
import Badge from '@/shared/components/Badge';

/** A status as a dot and a plain label, like the appraisal list; the Legacy Book has none and says so. */
function LineageStatus({
  status,
  isLegacyBook,
  size = 'xs',
  dotOnly = false,
  className,
}: {
  status: string | null | undefined;
  isLegacyBook?: boolean;
  size?: 'xs' | 'sm';
  /** Just the coloured dot, for a tight row; the label stays for screen readers. */
  dotOnly?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('appraisal');
  if (isLegacyBook) {
    return (
      <Badge tone="gray" badgeStyle="tag" size={size} className={className}>
        {t('activityTracking.lineage.legacyStatus')}
      </Badge>
    );
  }
  if (!status) return null;
  const label = t(`list.status.${status}`, { defaultValue: status });
  return (
    <Badge type="status" value={status} badgeStyle="tag" size={size} className={className}>
      {dotOnly ? <span className="sr-only">{label}</span> : label}
    </Badge>
  );
}

export default LineageStatus;

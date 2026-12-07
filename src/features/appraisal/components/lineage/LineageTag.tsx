import { useTranslation } from 'react-i18next';
import { TAG_CLASS, type LineageTagKind } from './lineageStyles';

const LABEL_KEY = {
  this: 'activityTracking.lineage.tag.this',
  root: 'activityTracking.lineage.tag.root',
  latest: 'activityTracking.lineage.tag.latest',
} as const satisfies Record<LineageTagKind, string>;

/** A small pill: "this appraisal", "lineage root" or "latest". */
function LineageTag({ kind }: { kind: LineageTagKind }) {
  const { t } = useTranslation('appraisal');
  return (
    <span className={`rounded-full border px-1.5 text-xs whitespace-nowrap ${TAG_CLASS[kind]}`}>
      {t(LABEL_KEY[kind])}
    </span>
  );
}

export default LineageTag;

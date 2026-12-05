import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import Icon from '@shared/components/Icon';
import { useState } from 'react';
import { useAppraisalId, useBasePath } from '../../context/AppraisalContext';
import type { OutlineItem } from '../../api/reportBook';
import { LINK_BY_KEY, numberText, pageText } from './partMeta';
import PaneHeader from './PaneHeader';
import PartSheet from './PartSheet';
import PaneSkeleton from './PaneSkeleton';
import ReplacedBanner from './ReplacedBanner';
import ZoomControl from './ZoomControl';
import { useSheetZoom } from './sheetZoom';

interface SystemSectionPaneProps {
  item: OutlineItem;
  format: 'Full' | 'Short';
  readOnly: boolean;
  /** Title of the custom section that replaces this part. */
  replacedByTitle: string;
  onReplace: () => void;
  onRestore: () => void;
  /** Hide the part from the book (asks first); absent = not offered. */
  onHide?: () => void;
  /** "Write my own" is loading the system's text: its button spins and the body is a skeleton. */
  starting?: boolean;
}

/**
 * A system part, read-only: what it prints now (its own html, blanks highlighted), a link to where
 * its data is edited, and the "write my own" / "use system data" actions.
 */
const SystemSectionPane = ({
  item,
  format,
  readOnly,
  replacedByTitle,
  onReplace,
  onRestore,
  onHide,
  starting = false,
}: SystemSectionPaneProps) => {
  const { t } = useTranslation('appraisal');
  const zoom = useSheetZoom();
  const [fitScale, setFitScale] = useState(1);
  const basePath = useBasePath();
  const appraisalId = useAppraisalId();
  const replaced = item.status === 'replaced';
  const link = LINK_BY_KEY[item.key];
  const linkTo = link ? `${basePath}/${link}` : null;
  const linkLabel =
    link === 'summary' ? t('reportBook.system.goSummary') : t('reportBook.system.goProperty');

  const pages = pageText(item, t('reportBook.outline.pagePrefix')).replace(/^\S+\s/, '');
  const aside = replaced
    ? t('reportBook.system.notPrintedReplaced')
    : pages
      ? t('reportBook.pagesInPreview', { pages })
      : '';
  const number = numberText(item);
  const blanks = item.blanks?.length ?? 0;

  return (
    // focusable, so Ctrl/Cmd + = - 0 reach the zoom once the pane has been clicked into
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the pane's own shortcuts, bubbled from the controls inside it
    <div
      className="flex min-h-0 flex-1 flex-col outline-none"
      role="group"
      aria-label={item.title}
      tabIndex={-1}
      onKeyDown={zoom.onKeyDown(fitScale)}
    >
      <PaneHeader
        title={`${number && number !== '–' ? `${number}. ` : ''}${item.title}`}
        titleExtra={
          linkTo &&
          !replaced && (
            <Link
              to={linkTo}
              className="text-xs whitespace-nowrap text-(--palette-ink-2) hover:text-(--palette-accent-ink) hover:underline"
            >
              {linkLabel} →
            </Link>
          )
        }
        aside={aside}
        tools={!replaced ? <ZoomControl state={zoom} fitScale={fitScale} /> : undefined}
        actions={
          <>
            {item.replaceable && !readOnly && !replaced && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={starting}
                disabled={starting}
                onClick={onReplace}
              >
                {t('reportBook.outline.replace')}
              </Button>
            )}
            {onHide && !readOnly && item.replaceable && item.status === 'printed' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-[2.1429rem] px-0!"
                aria-label={t('reportBook.outline.hide')}
                title={t('reportBook.outline.hide')}
                onClick={onHide}
              >
                <Icon name="eye-slash" style="solid" className="text-[1.1429rem]" />
              </Button>
            )}
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        {replaced ? (
          <ReplacedBanner title={replacedByTitle} readOnly={readOnly} onRestore={onRestore} />
        ) : starting ? (
          <PaneSkeleton className="-m-5" />
        ) : (
          <>
            {blanks > 0 && (
              <p className="rounded-lg bg-(--palette-warn-wash) px-3 py-2 text-xs font-semibold text-(--palette-warn)">
                {t('reportBook.system.blanksLine', { count: blanks })}
              </p>
            )}
            <PartSheet
              appraisalId={appraisalId}
              partKey={item.key}
              format={format}
              zoom={zoom}
              onFitScale={setFitScale}
              pageLabel={item.pageLabel}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default SystemSectionPane;

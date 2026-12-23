import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import Icon from '@/shared/components/Icon';
import DataErrorState from '@/shared/components/DataErrorState';
import { formatDate, formatLocaleDate } from '@/shared/utils/dateUtils';
import { useGetAppraisalDocuments } from '@/features/appraisal/api/appraisalDocuments';
import type { PropertyGroupItemDtoType } from '@shared/schemas/v1';
import { useGetPropertyCorrections } from '../api/appraisalDataCorrection';
import { documentTypeName } from '@/features/appraisal/utils/valuationDocuments';
import { ChangeValues } from './LatestCorrectionCard';
import { isSameDayChange } from '../utils/formDiff';
import {
  historyFieldLabel,
  isActionField,
  SUMMARY_HISTORY_FIELD,
} from '../utils/documentCorrection';
import {
  DOCUMENTS_PANE,
  filterByKind,
  groupByDay,
  entryKind,
  isProjectPane,
  PROJECT_PANES,
  propertyFieldLabel,
  targetOf,
  VALUATION_PANE,
  valuationFieldOf,
  type HistoryEntryKind,
  type HistoryFilter,
} from '../utils/correctionHistory';

const FILTERS: HistoryFilter[] = ['all', 'property', 'project', 'valuation', 'documents'];

/**
 * Selected chip colour = the entry labels it filters to (property blue, project amber, valuation cyan,
 * documents violet).
 */
const FILTER_STYLE: Record<HistoryFilter, string> = {
  all: 'bg-primary/10 text-(--palette-primary-text) ring-primary/30',
  property:
    'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 ring-blue-200 dark:ring-blue-500/30',
  project:
    'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-200 dark:ring-amber-500/30',
  valuation:
    'bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 ring-cyan-200 dark:ring-cyan-500/30',
  documents:
    'bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 ring-violet-200 dark:ring-violet-500/30',
};

/** Timeline dot + label colours per kind of entry (same palette as the layout mock). */
const KIND_STYLE: Record<HistoryEntryKind, { dot: string; pill: string }> = {
  property: {
    dot: 'bg-blue-400',
    pill: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300',
  },
  project: {
    dot: 'bg-amber-400',
    pill: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  valuation: {
    dot: 'bg-cyan-500',
    pill: 'bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  },
  regenerate: {
    dot: 'bg-violet-400',
    pill: 'bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  notify: {
    dot: 'bg-sky-400',
    pill: 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  attach: {
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  replace: {
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  delete: {
    dot: 'bg-rose-500',
    pill: 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
};

/** Filter chips — rendered by the page in the drawer's header, under the title, so the state lives there. */
export const HistoryFilterChips = ({
  value,
  onChange,
}: {
  value: HistoryFilter;
  onChange: (next: HistoryFilter) => void;
}) => {
  const { t } = useTranslation('appraisalDataCorrection');
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('history.title')}>
      {FILTERS.map(f => (
        <button
          key={f}
          type="button"
          aria-pressed={value === f}
          onClick={() => onChange(f)}
          className={clsx(
            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
            value === f
              ? clsx('ring-1', FILTER_STYLE[f])
              : 'bg-(--palette-surface-3) text-(--palette-gray-500) hover:bg-(--palette-line)',
          )}
        >
          {t(`history.filter.${f}`)}
        </button>
      ))}
    </div>
  );
};

const UNIT_PRICE_PAGE = 100;

const UnitPriceChangeList = ({
  changes,
}: {
  changes: { field: string; from?: string | null; to?: string | null }[];
}) => {
  const { t } = useTranslation('appraisalDataCorrection');
  const [shown, setShown] = useState(UNIT_PRICE_PAGE);
  const visible = changes.slice(0, shown);
  const remaining = changes.length - visible.length;

  return (
    <div className="space-y-1">
      {changes.length > UNIT_PRICE_PAGE && (
        <p className="text-[11px] text-(--palette-gray-500)">
          {t('history.changeCount', { count: changes.length })}
        </p>
      )}
      <div className="max-h-72 overflow-auto rounded-md bg-(--palette-surface-2)">
        <dl className="grid w-max min-w-full grid-cols-[auto_auto] gap-x-3 gap-y-0.5 whitespace-nowrap px-3 py-2 text-xs">
          {visible.map((change, idx) => (
            <Fragment key={idx}>
              <dt className="text-(--palette-gray-500)">{propertyFieldLabel(change.field)}</dt>
              <dd className="text-(--palette-ink)">
                <ChangeValues field={change.field} from={change.from} to={change.to} />
              </dd>
            </Fragment>
          ))}
        </dl>
        {remaining > 0 && (
          <div className="sticky left-0 px-3 pb-2">
            <button
              type="button"
              onClick={() => setShown(n => n + UNIT_PRICE_PAGE)}
              className="rounded text-xs font-semibold text-(--palette-primary-text) hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {t('history.showMore', { count: Math.min(remaining, UNIT_PRICE_PAGE), remaining })}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface CorrectionHistoryPanelProps {
  appraisalId: string;
  /**
   * Every property on the appraisal, used to label each entry. The history is deliberately
   * NOT filtered to the selected property: corrections usually come in batches across
   * several properties of the same appraisal, and making the admin click through each one
   * to reconstruct what happened defeats the point of having an audit trail.
   */
  properties: PropertyGroupItemDtoType[];
  projectTabs: ReadonlyMap<string, string>;
  /** Receives a property id, a project pane or DOCUMENTS_PANE — the rail entry the clicked row belongs to. */
  onSelectTarget: (id: string) => void;
  filter: HistoryFilter;
}

const CorrectionHistoryPanel = ({
  appraisalId,
  properties,
  projectTabs,
  onSelectTarget,
  filter,
}: CorrectionHistoryPanelProps) => {
  const { t, i18n } = useTranslation('appraisalDataCorrection');
  const { data, isLoading, isError, refetch } = useGetPropertyCorrections(appraisalId);
  // Already cached by the documents pane; gives document rows a readable name for their type code.
  const { data: documents } = useGetAppraisalDocuments(appraisalId);

  const propertyNameById = useMemo(
    () => new Map(properties.map(p => [p.propertyId, p.propertyName])),
    [properties],
  );

  const documentTypeNames = useMemo(
    () =>
      new Map((documents?.types ?? []).map(ty => [ty.code, documentTypeName(ty, i18n.language)])),
    [documents, i18n.language],
  );

  const corrections = data?.corrections;
  const days = useMemo(
    () => groupByDay(filterByKind(corrections ?? [], filter)),
    [corrections, filter],
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Icon
          name="spinner"
          style="solid"
          className="size-5 text-(--palette-primary-text) animate-spin"
        />
      </div>
    );
  }

  // A failed load is not "never edited" — saying so would hide the audit trail behind a false empty.
  if (isError && !corrections) {
    return (
      <DataErrorState variant="inline" title={t('history.loadFailed')} onRetry={() => refetch()} />
    );
  }

  if (!corrections || corrections.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <Icon
          style="regular"
          name="clock-rotate-left"
          className="size-8 text-(--palette-gray-300)"
        />
        <p className="text-sm text-(--palette-gray-500)">{t('history.empty')}</p>
      </div>
    );
  }

  const fieldLabel = (field: string, isDocument: boolean) => {
    if (isDocument)
      return historyFieldLabel(field, documentTypeNames, {
        summary: t('history.appraisalSummary'),
        notified: t('history.notifiedSourceSystem'),
        notNotified: t('history.notNotifiedSourceSystem'),
      });
    // The valuation page's own labels, as the admin saw them when editing.
    const valuation = valuationFieldOf(field);
    return valuation ? t(`valuation.${valuation}`) : propertyFieldLabel(field);
  };

  return (
    <div>
      {days.length === 0 && (
        <p className="py-6 text-center text-sm text-(--palette-gray-500)">
          {t('history.noneInFilter')}
        </p>
      )}

      {days.map(({ day, items }) => (
        <section key={day} className="mb-6">
          <h3 className="mb-3 text-xs font-semibold text-(--palette-gray-500)">
            {formatLocaleDate(items[0].changedAt, i18n.language)}
          </h3>
          <ol className="space-y-5">
            {items.map(correction => {
              const propertyId = correction.appraisalPropertyId;
              // A same-day change of a date-only field reads "01/01/2025 → 01/01/2025": left out of the list;
              // the entry keeps its header, reason and time.
              const changes = correction.changes.filter(
                c => !isSameDayChange(c.field, c.from, c.to),
              );
              const kind = entryKind(correction);
              const target = targetOf(correction);
              const isProject = isProjectPane(target);
              const isDocument = target === DOCUMENTS_PANE;
              const isUnitPrice = target === PROJECT_PANES.unitPrice;
              const isValuation = target === VALUATION_PANE;
              const targetLabel = isDocument
                ? t('history.documents')
                : isValuation
                  ? t('history.valuation')
                  : isProject
                    ? (projectTabs.get(target) ?? t('history.project'))
                    : (propertyId && propertyNameById.get(propertyId)) ||
                      t('detail.unnamedProperty');
              // A property, model or tower that is no longer on the appraisal has no rail entry to jump to.
              const canSelect =
                isDocument ||
                isValuation ||
                propertyNameById.has(target) ||
                projectTabs.has(target);
              return (
                <li key={correction.id} className="grid grid-cols-[10px_minmax(0,1fr)] gap-3">
                  <span
                    aria-hidden="true"
                    className={clsx('mt-1.5 size-2.5 rounded-full', KIND_STYLE[kind].dot)}
                  />
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={clsx(
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          KIND_STYLE[kind].pill,
                        )}
                      >
                        {t(`history.kind.${kind}`)}
                      </span>
                      {canSelect ? (
                        <button
                          type="button"
                          onClick={() => onSelectTarget(target)}
                          className="truncate rounded text-xs font-semibold text-(--palette-primary-text) hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          {targetLabel}
                        </button>
                      ) : (
                        <span className="truncate text-xs font-semibold text-(--palette-ink)">
                          {targetLabel}
                        </span>
                      )}
                    </div>

                    {changes.length > 0 &&
                      (isUnitPrice ? (
                        <UnitPriceChangeList changes={changes} />
                      ) : (
                        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 rounded-md bg-(--palette-surface-2) px-3 py-2 text-xs">
                          {changes.map((change, idx) => (
                            <Fragment key={`${correction.id}-${idx}`}>
                              <dt className="text-(--palette-gray-500)">
                                {fieldLabel(change.field, isDocument)}
                              </dt>
                              <dd className="min-w-0 break-words text-(--palette-ink)">
                                {isDocument && isActionField(change.field) ? (
                                  // One-off actions, not a value that changed: no struck-through "from".
                                  // The backend writes an English literal for a regeneration; localize it.
                                  change.field === SUMMARY_HISTORY_FIELD ? (
                                    t('history.regenerationRequested')
                                  ) : (
                                    (change.to ?? '—')
                                  )
                                ) : (
                                  <ChangeValues
                                    field={change.field}
                                    from={change.from}
                                    to={change.to}
                                    empty={isDocument ? t('history.deleted') : '—'}
                                  />
                                )}
                              </dd>
                            </Fragment>
                          ))}
                        </dl>
                      ))}

                    {correction.reason && (
                      <p className="text-xs text-(--palette-gray-600)">
                        <span className="text-(--palette-gray-400)">
                          {t('history.reasonLabel')}
                        </span>{' '}
                        <span className="italic">{correction.reason}</span>
                      </p>
                    )}
                    <p className="text-[11px] text-(--palette-gray-400)">
                      {formatDate(correction.changedAt, 'HH:mm')} · {correction.changedBy}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
};

export default CorrectionHistoryPanel;

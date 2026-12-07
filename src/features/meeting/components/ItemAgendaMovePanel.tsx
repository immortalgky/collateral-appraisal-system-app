import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { useMoveMeetingItemAgenda } from '../api/meetings';
import type { AppraisalType, MeetingItemDto, MeetingStatus } from '../api/types';
import { AGENDA_ACCENT, DECISION_GROUP_ORDER } from '../constants';
import { isAgendaMoved } from '../utils/meetingStats';

interface ItemAgendaMovePanelProps {
  meetingId: string;
  meetingStatus: MeetingStatus;
  /** Any move in flight page-wide; survives this panel remounting when the row changes group. */
  busy: boolean;
  item: MeetingItemDto;
  onClose: () => void;
}

/** Inline "move to agenda" panel rendered as a table row's content. */
const ItemAgendaMovePanel = ({
  meetingId,
  meetingStatus,
  busy,
  item,
  onClose,
}: ItemAgendaMovePanelProps) => {
  const { t } = useTranslation('meeting');
  const move = useMoveMeetingItemAgenda();
  // Target awaiting confirmation; `undefined` = no dialog. `null` = restore the system default.
  const [pending, setPending] = useState<AppraisalType | null | undefined>(undefined);

  const systemType = item.appraisalType;
  const current = item.agendaOverride ?? systemType;
  const label = item.appraisalNumber ?? item.appraisalId.slice(0, 8);
  const groupLabel = (type: AppraisalType | null) =>
    t(type ? `decisionGroups.${type}` : 'decisionGroups.other');

  const submit = (agenda: AppraisalType | null) =>
    move.mutate(
      { meetingId, itemId: item.id, agenda },
      {
        onSuccess: () => {
          setPending(undefined);
          onClose();
        },
        onError: () => setPending(undefined),
      },
    );

  // `null` = restore the system default, so picking the item's own type is the same as a reset.
  const request = (target: AppraisalType | null) => {
    if (meetingStatus === 'New') submit(target);
    else setPending(target);
  };

  // `pending === null` is a reset, whose target is the system type (possibly unknown).
  const confirmType = pending ?? systemType;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="text-sm font-semibold text-(--palette-ink)">
          {t('agendaMove.title', { no: label })}
        </span>
        {systemType && (
          <span className="text-xs text-(--palette-gray-500)">
            {t('agendaMove.hint', { label: groupLabel(systemType) })}
          </span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-2">
        {DECISION_GROUP_ORDER.map(type => {
          const isCurrent = type === current;
          const tags = [
            type === systemType && t('agendaMove.tagSystem'),
            isCurrent && t('agendaMove.tagCurrent'),
          ].filter(Boolean);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={isCurrent}
              disabled={busy}
              onClick={() => !isCurrent && request(type === systemType ? null : type)}
              className={clsx(
                'flex min-h-11 flex-col items-start justify-end gap-0.5 rounded-lg border px-3 py-1.5 text-left text-sm transition-colors disabled:opacity-50',
                isCurrent
                  ? clsx(
                      AGENDA_ACCENT.border,
                      AGENDA_ACCENT.bg,
                      AGENDA_ACCENT.ring,
                      'text-(--palette-ink) ring-1',
                    )
                  : 'border-(--palette-line-strong) bg-(--palette-surface) text-(--palette-ink) hover:bg-(--palette-surface-2)',
              )}
            >
              {tags.length > 0 && (
                <span className="text-xs text-(--palette-gray-500)">{tags.join(' · ')}</span>
              )}
              <span>{groupLabel(type)}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        {isAgendaMoved(item) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => request(null)}
            className="inline-flex min-h-8 items-center rounded-lg border border-(--palette-line-strong) px-2.5 text-xs font-semibold text-(--palette-gray-600) hover:bg-(--palette-surface-3) disabled:opacity-50"
          >
            {t('agendaMove.reset')}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="inline-flex min-h-8 items-center rounded-lg border border-(--palette-line-strong) px-2.5 text-xs font-semibold text-(--palette-gray-600) hover:bg-(--palette-surface-3) disabled:opacity-50"
        >
          {t('agendaMove.close')}
        </button>
      </div>

      <ConfirmDialog
        isOpen={pending !== undefined}
        onClose={() => setPending(undefined)}
        onConfirm={() => pending !== undefined && submit(pending)}
        variant="warning"
        title={t('agendaMove.confirmTitle', {
          no: label,
          label: groupLabel(confirmType),
        })}
        message={t('agendaMove.confirmBody')}
        cancelText={t('buttons.cancel')}
        confirmText={t('agendaMove.confirmAction')}
        isLoading={busy}
      />
    </div>
  );
};

export default ItemAgendaMovePanel;

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import NativeSelect from '@/shared/components/inputs/NativeSelect';

import Button from '@/shared/components/Button';
import Icon from '@/shared/components/Icon';
import Modal from '@/shared/components/Modal';
import Pagination from '@/shared/components/Pagination';
import { useDisclosure } from '@/shared/hooks/useDisclosure';
import { useHasPermission } from '@/shared/hooks/useHasPermission';

import {
  useGetMeetingQueue,
  useAddMeetingItems,
  useCreateMeeting,
  useGetMeetings,
} from '../api/meetings';
import MeetingFormDialog from '../components/MeetingFormDialog';
import DecisionActionButton from '../components/detail/DecisionActionButton';
import RouteBackToAppraisalDialog from '../components/RouteBackToAppraisalDialog';
import TierOriginChip from '../components/TierOriginChip';
import { MEETING_PERMISSIONS } from '../constants';
import { useCanRouteBackToAppraisal } from '../hooks/useCanRouteBackToAppraisal';
import type { MeetingQueueItemDto } from '../api/types';

// ── Add to Existing Meeting picker (MVP: inline <select>) ─────────────────────

interface AddToExistingMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
  onConfirm: (meetingId: string) => void;
  isBusy: boolean;
}

const AddToExistingMeetingModal = ({
  isOpen,
  onClose,
  selectedCount,
  onConfirm,
  isBusy,
}: AddToExistingMeetingModalProps) => {
  const { t } = useTranslation('meeting');
  const [pickedId, setPickedId] = useState('');

  // Fetch New and InvitationSent meetings to allow selection.
  const { data: newData } = useGetMeetings({ status: 'New', pageSize: 100 });
  const { data: invitationSentData } = useGetMeetings({ status: 'InvitationSent', pageSize: 100 });

  const openMeetings = [...(newData?.items ?? []), ...(invitationSentData?.items ?? [])];

  const handleClose = () => {
    if (!isBusy) {
      setPickedId('');
      onClose();
    }
  };

  const handleConfirm = () => {
    if (!pickedId) {
      toast.error(t('queue.selectMeetingFirst'));
      return;
    }
    onConfirm(pickedId);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t('dialogs.addToExistingMeeting')}
      size="sm"
    >
      <div className="space-y-4">
        <p className="text-sm text-(--palette-gray-600)">
          {selectedCount === 1
            ? t('addToExisting.description', { count: selectedCount })
            : t('addToExisting.descriptionPlural', { count: selectedCount })}
        </p>

        {openMeetings.length === 0 ? (
          <p className="text-sm text-(--palette-gray-500) italic py-2">
            {t('empty.noOpenMeetings')}
          </p>
        ) : (
          // TODO: replace with a richer meeting picker when design spec is finalised
          <NativeSelect
            value={pickedId}
            onChange={e => setPickedId(e.target.value)}
            className="w-full"
          >
            <option value="">{t('addToExisting.selectMeeting')}</option>
            {openMeetings.map(m => (
              <option key={m.id} value={m.id}>
                {m.title} [{m.status}]
                {m.startAt
                  ? ` — ${new Date(m.startAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}`
                  : ''}
              </option>
            ))}
          </NativeSelect>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="ghost" type="button" onClick={handleClose} disabled={isBusy}>
            {t('buttons.cancel')}
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!pickedId || isBusy || openMeetings.length === 0}
          >
            {isBusy ? t('addToExisting.adding') : t('addToExisting.addToMeeting')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);

// ── Page ──────────────────────────────────────────────────────────────────────

const MeetingQueuePage = () => {
  const { t } = useTranslation('meeting');
  const navigate = useNavigate();
  const hasAdmin = useHasPermission(MEETING_PERMISSIONS.ADMIN);
  const canRouteBack = useCanRouteBackToAppraisal();
  // The item stays set after the dialog closes, so its text does not blank during the close
  // transition; only `routeBackDialog` says whether it is open.
  const [routeBackItem, setRouteBackItem] = useState<MeetingQueueItemDto | null>(null);
  const routeBackDialog = useDisclosure();
  const [pageNumber, setPageNumber] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const newMeetingDialog = useDisclosure();
  const existingMeetingDialog = useDisclosure();

  const { data, isLoading } = useGetMeetingQueue({
    status: 'Queued',
    pageNumber,
    pageSize,
  });

  const createMeeting = useCreateMeeting();
  const addItems = useAddMeetingItems();

  const items = data?.items ?? [];
  const totalCount = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(prev => {
      if (prev.size === items.length) return new Set();
      return new Set(items.map(item => item.id));
    });
  };

  /**
   * "Add to new meeting" flow:
   * 1. Open dialog → user fills in title/notes.
   * 2. On submit, dialog calls onSuccess(meetingId).
   * 3. We immediately add the selected queue items to that meeting and navigate.
   */
  const handleNewMeetingCreated = (meetingId: string) => {
    if (selected.size === 0) {
      navigate(`/meetings/${meetingId}`);
      return;
    }
    addItems.mutate(
      { id: meetingId, body: { queueItemIds: Array.from(selected) } },
      {
        onSuccess: () => {
          const key = selected.size === 1 ? 'toasts.itemsAdded' : 'toasts.itemsAddedPlural';
          toast.success(t(key, { count: selected.size }));
          setSelected(new Set());
          navigate(`/meetings/${meetingId}`);
        },
        onError: (error: unknown) => {
          const detail = (error as { apiError?: { detail?: string } })?.apiError?.detail;
          toast.error(detail || t('toasts.meetingCreatedButItemsFailed'));
          navigate(`/meetings/${meetingId}`);
        },
      },
    );
  };

  /**
   * "Add to existing meeting" flow:
   * User picks an open meeting → we add the selected queue items directly.
   */
  const handleAddToExisting = (meetingId: string) => {
    if (selected.size === 0) return;
    addItems.mutate(
      { id: meetingId, body: { queueItemIds: Array.from(selected) } },
      {
        onSuccess: () => {
          const key = selected.size === 1 ? 'toasts.itemsAdded' : 'toasts.itemsAddedPlural';
          toast.success(t(key, { count: selected.size }));
          setSelected(new Set());
          existingMeetingDialog.onClose();
          navigate(`/meetings/${meetingId}`);
        },
        onError: (error: unknown) => {
          const detail = (error as { apiError?: { detail?: string } })?.apiError?.detail;
          toast.error(detail || t('toasts.itemsAddToExistingFailed'));
        },
      },
    );
  };

  const isBusy = createMeeting.isPending || addItems.isPending;
  // checkbox, appraisal no, customer, value, tier origin, enqueued (+ actions)
  const columnCount = canRouteBack ? 7 : 6;

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="text-base font-semibold text-(--palette-ink)">
              {t('page.queue.title')}
            </h3>
            <span className="px-2 py-0.5 text-xs font-medium bg-amber-100 dark:bg-amber-500/20 text-(--palette-warn) rounded-full">
              {totalCount}
            </span>
          </div>
          <p className="text-xs text-(--palette-gray-500) mt-0.5">{t('page.queue.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => navigate('/meetings')}>
            <Icon name="list" style="solid" className="size-3.5 mr-1.5" />
            {t('buttons.allMeetings')}
          </Button>
          {hasAdmin && (
            <Button
              size="sm"
              variant="ghost"
              disabled={selected.size === 0 || isBusy}
              onClick={existingMeetingDialog.onOpen}
            >
              <Icon name="arrow-right-to-bracket" style="solid" className="size-3.5 mr-1.5" />
              {selected.size > 0
                ? t('buttons.addToExistingCount', { n: selected.size })
                : t('buttons.addToExisting')}
            </Button>
          )}
          {hasAdmin && (
            <Button
              size="sm"
              disabled={selected.size === 0 || isBusy}
              onClick={newMeetingDialog.onOpen}
            >
              <Icon name="plus" style="solid" className="size-3.5 mr-1.5" />
              {selected.size > 0
                ? t('buttons.addToNewMeetingCount', { n: selected.size })
                : t('buttons.addToNewMeeting')}
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 bg-(--palette-surface) rounded-lg border border-(--palette-line) overflow-hidden flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-(--palette-surface-2) sticky top-0 z-10">
              <tr className="border-b border-(--palette-line)">
                <th className="text-xs px-3 py-2.5 text-left font-semibold">
                  <input
                    type="checkbox"
                    checked={selected.size === items.length && items.length > 0}
                    onChange={toggleAll}
                    aria-label={t('aria.selectAll')}
                  />
                </th>
                <th className="text-xs text-left font-semibold text-(--palette-gray-600) px-4 py-2.5">
                  {t('columns.appraisalNo')}
                </th>
                <th className="text-xs text-left font-semibold text-(--palette-gray-600) px-4 py-2.5">
                  {t('columns.customerName')}
                </th>
                <th className="text-xs text-right font-semibold text-(--palette-gray-600) px-4 py-2.5">
                  {t('columns.appraisalValue')}
                </th>
                <th className="text-xs text-left font-semibold text-(--palette-gray-600) px-4 py-2.5">
                  {t('columns.tierOrigin')}
                </th>
                <th className="text-xs text-left font-semibold text-(--palette-gray-600) px-4 py-2.5">
                  {t('columns.enqueued')}
                </th>
                {canRouteBack && (
                  <th className="w-24 text-xs text-right font-semibold text-(--palette-gray-600) px-4 py-2.5">
                    {t('columns.actions')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-4 py-8 text-center text-(--palette-gray-400)"
                  >
                    <Icon
                      name="spinner"
                      style="solid"
                      className="w-5 h-5 animate-spin inline-block"
                    />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-4 py-12 text-center text-(--palette-gray-500)"
                  >
                    {t('empty.noQueue')}
                  </td>
                </tr>
              ) : (
                items.map(item => {
                  const label = item.appraisalNo ?? item.appraisalId.slice(0, 8);
                  return (
                    <tr
                      key={item.id}
                      className={`border-b border-(--palette-line-soft) ${
                        selected.has(item.id)
                          ? 'bg-blue-50 dark:bg-blue-500/10'
                          : 'hover:bg-(--palette-surface-2)'
                      }`}
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(item.id)}
                          onChange={() => toggle(item.id)}
                          aria-label={t('aria.selectItem', { label })}
                        />
                      </td>
                      <td className="px-4 py-3 text-(--palette-ink) font-medium">
                        <Link
                          to={`/appraisals/${item.appraisalId}/summary`}
                          className="text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {label}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-(--palette-ink) font-medium">
                        {item.customerName ?? <span className="text-(--palette-ink-3)">—</span>}
                      </td>
                      <td className="px-4 py-3 text-(--palette-ink) text-right">
                        {formatCurrency(item.appraisalValue)}
                      </td>
                      <td className="px-4 py-3">
                        <TierOriginChip item={item} />
                      </td>
                      <td className="px-4 py-3 text-(--palette-gray-500)">
                        {new Date(item.enqueuedAt).toLocaleString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      {canRouteBack && (
                        <td className="px-4 py-3 text-right">
                          <DecisionActionButton
                            tone="amber"
                            icon="arrow-rotate-left"
                            label={t('buttons.routeBack')}
                            onClick={() => {
                              setRouteBackItem(item);
                              routeBackDialog.onOpen();
                            }}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {totalCount > 0 && (
          <div className="shrink-0 border-t border-(--palette-line)">
            <Pagination
              currentPage={pageNumber}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPageNumber}
              onPageSizeChange={size => {
                setPageSize(size);
                setPageNumber(0);
              }}
            />
          </div>
        )}
      </div>

      {/* Dialogs */}
      <MeetingFormDialog
        isOpen={newMeetingDialog.isOpen}
        onClose={newMeetingDialog.onClose}
        onSuccess={handleNewMeetingCreated}
      />

      {canRouteBack && (
        <RouteBackToAppraisalDialog
          isOpen={routeBackDialog.isOpen}
          onClose={routeBackDialog.onClose}
          appraisalId={routeBackItem?.appraisalId ?? ''}
          appraisalNo={routeBackItem?.appraisalNo ?? null}
          workflowInstanceId={routeBackItem?.workflowInstanceId ?? null}
          routeBackTarget={routeBackItem?.routeBackTarget ?? null}
          onRoutedBack={() => {
            // The row leaves the queue: drop it from the selection too.
            const gone = routeBackItem?.id;
            if (gone) {
              setSelected(prev => {
                const next = new Set(prev);
                next.delete(gone);
                return next;
              });
            }
          }}
        />
      )}

      <AddToExistingMeetingModal
        isOpen={existingMeetingDialog.isOpen}
        onClose={existingMeetingDialog.onClose}
        selectedCount={selected.size}
        onConfirm={handleAddToExisting}
        isBusy={addItems.isPending}
      />
    </div>
  );
};

export default MeetingQueuePage;

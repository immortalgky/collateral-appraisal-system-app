import { useState, useMemo, useRef, useEffect } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Icon from '@/shared/components/Icon';
import Badge from '@/shared/components/Badge';
import { SidebarLabel, InfoRow, PersonRow } from '@/shared/components/rightmenu';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { useAppraisalContext } from '../context/AppraisalContext';
import { usePageReadOnly } from '@/shared/contexts/PageReadOnlyContext';
import { MapPreview } from './MapPreview';
import { useAuthStore } from '@/features/auth/store';
import { useAddressStore, useUIStore } from '@/shared/store';
import {
  useAddComment,
  useUpdateComment,
  useDeleteComment,
  useGetComments,
  useGetRequestById,
  type GetRequestCommentsByRequestIdResponseType,
} from '@/features/request/api';
import { useGetAppointment } from '../api/appointment';
import { useGetAppraisalFees } from '../api/fee';
import { useGetWorkflowProgress } from '../api/workflow';
import { currentActivityLabel } from '../utils/currentActivity';
import { getRelativeTimeString } from '@/shared/utils/dateUtils';
import ParameterDisplay from '@/shared/components/ParameterDisplay';
import Avatar from '@/shared/components/Avatar';
import { getFeePaymentStatusDisplay } from '../utils/feePaymentStatus';

interface AppraisalRightMenuProps {
  onClose?: () => void;
  initialTab?: RightMenuTab;
}

type RightMenuTab = 'overview' | 'comments';

const AppraisalRightMenu = ({ onClose, initialTab = 'overview' }: AppraisalRightMenuProps) => {
  const [activeTab, setActiveTab] = useState<RightMenuTab>(initialTab);
  const [newComment, setNewComment] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const { appraisal, isLoading } = useAppraisalContext();
  const commentsReadOnly = usePageReadOnly();
  const requestId = appraisal?.requestId;
  const currentUser = useAuthStore(state => state.user);

  // API queries and mutations for comments
  const { data: commentsData, isLoading: isCommentsLoading } = useGetComments(requestId);
  const comments = commentsData?.comments ?? [];
  const addCommentMutation = useAddComment();
  const updateCommentMutation = useUpdateComment();
  const deleteCommentMutation = useDeleteComment();

  const handleAddComment = () => {
    if (!newComment.trim() || !requestId || !currentUser) return;

    addCommentMutation.mutate(
      {
        requestId,
        data: {
          comment: newComment.trim(),
          commentedBy: currentUser.username,
          commentedByName:
            `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`.trim() ||
            currentUser.username ||
            'Anonymous',
        },
      },
      {
        onSuccess: () => {
          setNewComment('');
          queryClient.invalidateQueries({ queryKey: ['comments', requestId] });
        },
        onError: (error: any) => {
          toast.error(error.apiError?.detail || 'Failed to add comment');
        },
      },
    );
  };

  const handleEditClick = (commentId: string, commentText: string) => {
    setEditingId(commentId);
    setEditText(commentText);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };

  const handleSaveEdit = () => {
    if (!editText.trim() || !requestId || !editingId) return;

    updateCommentMutation.mutate(
      {
        requestId,
        commentId: editingId,
        comment: editText.trim(),
      },
      {
        onSuccess: () => {
          handleCancelEdit();
          queryClient.invalidateQueries({ queryKey: ['comments', requestId] });
        },
        onError: (error: any) => {
          toast.error(error.apiError?.detail || 'Failed to update comment');
        },
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteConfirmId || !requestId) return;

    deleteCommentMutation.mutate(
      {
        requestId,
        commentId: deleteConfirmId,
      },
      {
        onSuccess: () => {
          setDeleteConfirmId(null);
          queryClient.invalidateQueries({ queryKey: ['comments', requestId] });
        },
        onError: (error: any) => {
          toast.error(error.apiError?.detail || 'Failed to delete comment');
        },
      },
    );
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAddComment();
    }
  };

  if (isLoading || !appraisal) {
    return (
      <div className="flex flex-col h-full p-4">
        <div className="animate-pulse space-y-4">
          <div className="h-10 bg-(--palette-surface-3) rounded-lg" />
          <div className="space-y-3">
            <div className="h-4 bg-(--palette-surface-3) rounded w-20" />
            <div className="h-8 bg-(--palette-surface-3) rounded" />
          </div>
          <div className="space-y-3">
            <div className="h-4 bg-(--palette-surface-3) rounded w-20" />
            <div className="h-6 bg-(--palette-surface-3) rounded" />
            <div className="h-6 bg-(--palette-surface-3) rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between p-4 border-b border-(--palette-line-soft)">
        <h3 className="text-sm font-semibold text-(--palette-ink)">Application Details</h3>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-(--palette-gray-400) hover:text-(--palette-gray-600) hover:bg-(--palette-surface-3) transition-colors"
          >
            <Icon style="solid" name="xmark" className="size-4" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="shrink-0 px-4 pt-4">
        <div className="flex gap-1 p-1 bg-(--palette-surface-3) rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={clsx(
              'flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-all',
              activeTab === 'overview'
                ? 'bg-(--palette-surface) text-(--palette-ink) shadow-sm'
                : 'text-(--palette-gray-500) hover:text-(--palette-ink)',
            )}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('comments')}
            className={clsx(
              'flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-all relative',
              activeTab === 'comments'
                ? 'bg-(--palette-surface) text-(--palette-ink) shadow-sm'
                : 'text-(--palette-gray-500) hover:text-(--palette-ink)',
            )}
          >
            Comments
            {comments.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center px-1 text-[10px] font-semibold bg-red-600 text-white rounded-full">
                {comments.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Content */}
      <div
        className={clsx(
          'flex-1 min-h-0',
          activeTab === 'overview' ? 'overflow-y-auto p-4' : 'flex flex-col',
        )}
      >
        {activeTab === 'overview' ? (
          <AppraisalOverview />
        ) : (
          <>
            {/* Comments list - scrollable */}
            <div className="flex-1 overflow-y-auto min-h-0 p-4">
              {isCommentsLoading ? (
                // Skeleton loading - alternating left/right bubbles
                <div className="space-y-3">
                  {[1, 2, 3].map(i => (
                    <div
                      key={i}
                      className={clsx('flex', i % 2 === 0 ? 'justify-end' : 'justify-start')}
                    >
                      {i % 2 !== 0 && (
                        <div className="flex items-start gap-2 max-w-[80%]">
                          <div className="w-6 h-6 rounded-full bg-(--palette-line) shrink-0 animate-pulse" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <div className="h-3 w-16 bg-(--palette-line) rounded animate-pulse" />
                              <div className="h-3 w-10 bg-(--palette-line) rounded animate-pulse" />
                            </div>
                            <div className="bg-(--palette-surface-3) rounded-2xl rounded-tl-sm px-3 py-2 animate-pulse">
                              <div className="h-3 w-full bg-(--palette-line) rounded" />
                              <div className="h-3 w-2/3 bg-(--palette-line) rounded mt-1" />
                            </div>
                          </div>
                        </div>
                      )}
                      {i % 2 === 0 && (
                        <div className="max-w-[80%]">
                          <div className="bg-primary/20 rounded-2xl rounded-tr-sm px-3 py-2 animate-pulse">
                            <div className="h-3 w-full bg-primary/30 rounded" />
                            <div className="h-3 w-1/2 bg-primary/30 rounded mt-1" />
                          </div>
                          <div className="h-3 w-10 bg-(--palette-line) rounded mt-1 ml-auto animate-pulse" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-8">
                  <div className="w-10 h-10 rounded-full bg-(--palette-surface-3) flex items-center justify-center mb-3">
                    <Icon
                      style="regular"
                      name="comments"
                      className="size-5 text-(--palette-gray-400)"
                    />
                  </div>
                  <p className="text-sm text-(--palette-gray-500)">No comments yet</p>
                  <p className="text-xs text-(--palette-gray-400) mt-1">Add a comment below</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {comments.map(comment => {
                    const isOwnComment = comment.commentedBy === currentUser?.username;
                    const isEditing = editingId === comment.id;
                    const timeDisplay = getRelativeTimeString(comment.commentedAt);

                    return (
                      <div
                        key={comment.id}
                        className={clsx('flex', isOwnComment ? 'justify-end' : 'justify-start')}
                      >
                        {isOwnComment ? (
                          // Own comment - right-aligned, primary bubble
                          <div className="max-w-[80%] group">
                            {isEditing ? (
                              <div className="flex flex-col gap-2">
                                <textarea
                                  value={editText}
                                  onChange={e => setEditText(e.target.value)}
                                  className="w-full px-3 py-2 text-xs bg-(--form-input-bg) text-(--palette-ink) border border-primary/30 rounded-2xl rounded-tr-sm focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                                  rows={2}
                                />
                                <div className="flex gap-1.5 justify-end">
                                  <button
                                    type="button"
                                    onClick={handleCancelEdit}
                                    className="px-2 py-1 text-xs text-(--palette-gray-600) hover:bg-(--palette-surface-3) rounded transition-colors"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleSaveEdit}
                                    disabled={!editText.trim() || updateCommentMutation.isPending}
                                    className="px-2 py-1 text-xs bg-primary text-white rounded hover:bg-primary/80 transition-colors disabled:opacity-50"
                                  >
                                    {updateCommentMutation.isPending ? 'Saving...' : 'Save'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-row-reverse items-start gap-1">
                                <div className="bg-primary text-white rounded-2xl rounded-tr-sm px-3 py-2 min-w-0 overflow-hidden">
                                  <p className="text-xs break-words break-all">{comment.comment}</p>
                                  {comment.lastModifiedAt && (
                                    <span className="text-[10px] text-white/70 italic">
                                      (edited)
                                    </span>
                                  )}
                                </div>
                                {/* Hover actions - appear to the left of bubble */}
                                {!commentsReadOnly && (
                                  <div className="opacity-0 group-hover:opacity-100 flex gap-0.5 shrink-0 transition-opacity pt-1">
                                    <button
                                      type="button"
                                      onClick={() => handleEditClick(comment.id, comment.comment)}
                                      className="w-5 h-5 flex items-center justify-center rounded text-(--palette-gray-400) hover:text-(--palette-primary-text) hover:bg-(--palette-accent-wash) transition-all"
                                      title="Edit"
                                    >
                                      <Icon style="regular" name="pen" className="size-2.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmId(comment.id)}
                                      className="w-5 h-5 flex items-center justify-center rounded text-(--palette-gray-400) hover:text-danger-500 hover:bg-danger-50 transition-all"
                                      title="Delete"
                                    >
                                      <Icon style="solid" name="xmark" className="size-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                            <p className="text-[10px] text-(--palette-gray-400) mt-0.5 text-right">
                              {timeDisplay}
                            </p>
                          </div>
                        ) : (
                          // Others' comment - left-aligned, gray bubble with avatar
                          <div className="flex items-start gap-2 max-w-[80%]">
                            <div className="mt-4">
                              <Avatar name={comment.commentedByName} size="xs" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="text-xs font-medium text-(--palette-ink)">
                                  {comment.commentedByName}
                                </span>
                                <span className="text-[10px] text-(--palette-gray-400)">
                                  {timeDisplay}
                                </span>
                              </div>
                              <div className="bg-(--palette-surface-3) text-(--palette-ink) rounded-2xl rounded-tl-sm px-3 py-2 min-w-0 overflow-hidden">
                                <p className="text-xs break-words break-all">{comment.comment}</p>
                                {comment.lastModifiedAt && (
                                  <span className="text-[10px] text-(--palette-gray-400) italic">
                                    (edited)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Comment input - fixed at bottom */}
            {!commentsReadOnly && (
              <div className="shrink-0 p-4 border-t border-(--palette-line-soft)">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newComment}
                    onChange={e => setNewComment(e.target.value)}
                    onKeyDown={handleKeyPress}
                    placeholder="Add a comment..."
                    disabled={!requestId || addCommentMutation.isPending}
                    className="flex-1 px-3 py-2 text-xs bg-(--form-input-bg) text-(--palette-ink) placeholder:text-(--palette-ink-2) border border-(--palette-line) rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary disabled:bg-(--palette-surface-2) disabled:cursor-not-allowed"
                  />
                  <button
                    type="button"
                    onClick={handleAddComment}
                    disabled={!newComment.trim() || !requestId || addCommentMutation.isPending}
                    className="px-2.5 py-2 bg-primary text-white rounded-lg hover:bg-primary/80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Icon style="solid" name="paper-plane" className="size-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!deleteConfirmId}
        onClose={() => setDeleteConfirmId(null)}
        onConfirm={confirmDelete}
        title="Delete Comment"
        message="Are you sure you want to delete this comment? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
};

/**
 * The Overview tab's content. Also shown in the collapsed strip's hover card, where the
 * map is left out so the card stays short and Leaflet is not remounted on every hover.
 */
const AppraisalOverview = ({ showMap = true }: { showMap?: boolean }) => {
  const { appraisal } = useAppraisalContext();
  const appraisalId = appraisal?.appraisalId;
  const requestId = appraisal?.requestId;
  const currentUser = useAuthStore(state => state.user);
  const { t } = useTranslation('appraisal');

  // Fetch related data
  const { data: requestData } = useGetRequestById(requestId);
  const { data: appointment = null } = useGetAppointment(appraisalId ?? '');
  const { data: fees = [] } = useGetAppraisalFees(appraisalId ?? '');
  const { data: workflowProgress } = useGetWorkflowProgress(appraisalId);

  // Current activity: the workflow's own status once it has ended, else the pending log entry
  const currentActivityName = useMemo(
    () => currentActivityLabel(workflowProgress, t),
    [workflowProgress, t],
  );

  // Derive fee summary (first fee record)
  const feeSummary = useMemo(() => {
    if (fees.length === 0) return null;
    return fees[0];
  }, [fees]);

  // Resolve province code to name via address store
  const titleAddresses = useAddressStore(state => state.titleAddresses);
  const provinceName = useMemo(() => {
    const code = (requestData as any)?.detail?.address?.province;
    if (!code) return null;
    const match = titleAddresses.find(a => a.provinceCode === code);
    return match?.provinceName ?? null;
  }, [requestData, titleAddresses]);

  // Format currency
  const formatCurrency = (amount: number | null | undefined): string => {
    if (amount === null || amount === undefined) return 'Not set';
    return new Intl.NumberFormat('th-TH', {
      style: 'currency',
      currency: 'THB',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  // Format date/time
  const formatDateTime = (dateTime: string | null | undefined): string => {
    if (!dateTime) return 'Not set';
    try {
      const date = new Date(dateTime);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch {
      return dateTime;
    }
  };

  if (!appraisal) return null;

  return (
    <div className="flex flex-col gap-5">
      {/* Appraisal Info */}
      <div>
        <SidebarLabel>Appraisal Info</SidebarLabel>
        <div className="mt-2 space-y-2">
          <InfoRow
            icon="hashtag"
            label="Appraisal No."
            value={appraisal.appraisalReportNo || 'Not set'}
            muted={!appraisal.appraisalReportNo}
          />
          <InfoRow
            icon="user"
            label="Customer"
            value={(requestData as any)?.customers?.[0]?.name || 'Not set'}
            muted={!(requestData as any)?.customers?.[0]?.name}
          />
          <InfoRow
            icon="bullseye"
            label="Purpose"
            value={
              requestData?.purpose ? (
                <ParameterDisplay group="AppraisalPurpose" code={requestData?.purpose} />
              ) : (
                'Not set'
              )
            }
            muted={!requestData?.purpose}
          />
          <InfoRow
            icon="circle-check"
            label="Status"
            value={
              <Badge
                type="status"
                value={appraisal.appraisalReportNo ? appraisal.status : requestData?.status}
              />
            }
          />
          <InfoRow
            icon="money-bill-wave"
            label="Facility Limit"
            value={formatCurrency(appraisal.facilityLimit)}
            muted={appraisal.facilityLimit == null}
          />
          <InfoRow
            icon="baht-sign"
            label="Selling Price"
            value={formatCurrency((requestData as any)?.detail?.loanDetail?.totalSellingPrice)}
            muted={(requestData as any)?.detail?.loanDetail?.totalSellingPrice == null}
          />
          <InfoRow
            icon="book"
            label="Customer's Own Book"
            value={
              (requestData as any)?.detail?.hasAppraisalBook != null
                ? (requestData as any)?.detail?.hasAppraisalBook
                  ? 'Yes'
                  : 'No'
                : 'Not set'
            }
            muted={(requestData as any)?.detail?.hasAppraisalBook == null}
          />
          <InfoRow
            icon="location-dot"
            label="Province"
            value={provinceName || 'Not set'}
            muted={!provinceName}
          />
          <InfoRow
            icon="flag"
            label="Priority"
            value={
              <Badge
                type="priority"
                value={appraisal.priority || requestData?.priority || 'normal'}
              />
            }
          />
        </div>
      </div>

      {/* Workflow Progress */}
      <div>
        <SidebarLabel>Workflow Progress</SidebarLabel>
        <div className="mt-2">
          <InfoRow
            icon="diagram-project"
            label="Current Activity"
            value={currentActivityName || 'Not set'}
            muted={!currentActivityName}
          />
        </div>
      </div>

      {/* Requestor (from request) */}
      <div>
        <SidebarLabel>Requestor</SidebarLabel>
        <div className="mt-2">
          <PersonRow
            label={
              requestData?.requestedAt
                ? `Requested · ${formatDateTime(requestData.requestedAt)}`
                : 'Requested'
            }
            name={requestData?.requestor?.name || requestData?.requestor?.employeeId || 'Not set'}
            avatar={null}
            isMe={requestData?.requestor?.employeeId === currentUser?.username}
          />
        </div>
      </div>

      {/* Appointment (from appointments API) */}
      <div>
        <SidebarLabel>Appointment</SidebarLabel>
        <div className="mt-2 space-y-2">
          <InfoRow
            icon="calendar"
            label="Date/Time"
            value={formatDateTime(appointment?.appointmentDateTime)}
            muted={!appointment?.appointmentDateTime}
          />
          <InfoRow
            icon="location-dot"
            label="Location"
            value={appointment?.locationDetail || 'Not set'}
            muted={!appointment?.locationDetail}
          />
          <InfoRow
            icon="circle-check"
            label="Status"
            value={appointment?.status || 'Not set'}
            muted={!appointment?.status}
          />
          <InfoRow
            icon="user"
            label="Contact"
            value={appointment?.contactPerson || 'Not set'}
            muted={!appointment?.contactPerson}
          />
        </div>
      </div>

      {/* Fee Information (from fees API) */}
      <div>
        <SidebarLabel>Fee Information</SidebarLabel>
        <div className="mt-2 space-y-2">
          <InfoRow
            icon="circle-check"
            label="Payment Status"
            value={
              feeSummary?.paymentStatus
                ? (() => {
                    const { label, color } = getFeePaymentStatusDisplay(feeSummary.paymentStatus);
                    const colorClass =
                      color === 'success'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : color === 'warning'
                          ? 'text-(--palette-warn)'
                          : color === 'danger'
                            ? 'text-(--palette-danger)'
                            : color === 'info'
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-(--palette-gray-500)';
                    return <span className={`text-sm font-medium ${colorClass}`}>{label}</span>;
                  })()
                : 'Not set'
            }
            muted={!feeSummary?.paymentStatus}
          />
          <InfoRow
            icon="baht-sign"
            label="Total Fee"
            value={formatCurrency(feeSummary?.totalFeeAfterVAT)}
            muted={feeSummary?.totalFeeAfterVAT == null}
          />
          <InfoRow
            icon="baht-sign"
            label="Customer Payable"
            value={formatCurrency(feeSummary?.customerPayableAmount)}
            muted={feeSummary?.customerPayableAmount == null}
          />
          <InfoRow
            icon="baht-sign"
            label="Outstanding"
            value={formatCurrency(feeSummary?.outstandingAmount)}
            muted={feeSummary?.outstandingAmount == null}
          />
        </div>
      </div>

      {/* Property Location Map (from latest appointment coordinates) */}
      {showMap && (
        <div>
          <SidebarLabel>Property Location</SidebarLabel>
          <div className="mt-2">
            <MapPreview
              latitude={appointment?.latitude ?? null}
              longitude={appointment?.longitude ?? null}
              address={appointment?.locationDetail ?? null}
            />
          </div>
        </div>
      )}
    </div>
  );
};

const stripButton =
  'w-8 h-8 flex items-center justify-center rounded-lg text-(--palette-gray-400) hover:text-(--palette-gray-600) hover:bg-(--palette-surface-3) transition-colors';

interface StripPeekProps {
  label: string;
  title: string;
  onOpen: () => void;
  icon: React.ReactNode;
  /** Chat-style body: starts scrolled to the bottom so the newest message is in view. */
  chat?: boolean;
  children: React.ReactNode;
}

/**
 * A collapsed-strip button that shows a card on hover/focus and opens the panel on click.
 * The card mounts only while shown, so its queries don't run until someone hovers.
 */
const StripPeek = ({ label, title, onOpen, icon, chat, children }: StripPeekProps) => {
  const [show, setShow] = useState(false);
  // A short grace period lets the pointer cross from the icon into the card.
  const timer = useRef<number | undefined>(undefined);
  const showCard = () => {
    window.clearTimeout(timer.current);
    setShow(true);
  };
  const hideCard = () => {
    timer.current = window.setTimeout(() => setShow(false), 150);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="relative" onMouseEnter={showCard} onMouseLeave={hideCard}>
      <button
        type="button"
        onClick={onOpen}
        onFocus={showCard}
        onBlur={hideCard}
        className={clsx(
          stripButton,
          'relative',
          show && 'text-(--palette-gray-600) bg-(--palette-surface-3)',
        )}
        aria-label={label}
        aria-expanded={show}
      >
        {icon}
      </button>
      {show && (
        <div className="absolute right-full top-0 mr-1 z-40 w-72 max-h-[calc(100vh-12rem-var(--app-footer-h))] flex flex-col overflow-hidden rounded-xl border border-(--palette-line) bg-(--palette-surface) shadow-xl">
          <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-(--palette-line-soft)">
            <h3 className="text-sm font-semibold text-(--palette-ink)">{title}</h3>
            <button
              type="button"
              onClick={onOpen}
              className="text-xs font-medium text-(--palette-primary-text) hover:underline"
            >
              Open panel
            </button>
          </div>
          {/* column-reverse anchors the scroll at the bottom without measuring anything */}
          <div
            className={clsx('flex-1 min-h-0 overflow-y-auto p-4', chat && 'flex flex-col-reverse')}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
};

/** Read-only comment thread for the strip's hover card, laid out like the panel's chat. */
const CommentsPeek = ({
  comments,
}: {
  comments: GetRequestCommentsByRequestIdResponseType['comments'];
}) => {
  const currentUser = useAuthStore(state => state.user);

  if (comments.length === 0) {
    return <p className="text-xs text-(--palette-gray-400) text-center py-4">No comments yet</p>;
  }
  return (
    <div className="space-y-3">
      {comments.map(c => {
        const timeDisplay = getRelativeTimeString(c.commentedAt);
        return c.commentedBy === currentUser?.username ? (
          <div key={c.id} className="flex justify-end">
            <div className="max-w-[80%]">
              <div className="bg-primary text-white rounded-2xl rounded-tr-sm px-3 py-2 min-w-0 overflow-hidden">
                <p className="text-xs break-words break-all">{c.comment}</p>
                {c.lastModifiedAt && (
                  <span className="text-[10px] text-white/70 italic">(edited)</span>
                )}
              </div>
              <p className="text-[10px] text-(--palette-gray-400) mt-0.5 text-right">
                {timeDisplay}
              </p>
            </div>
          </div>
        ) : (
          <div key={c.id} className="flex items-start gap-2 max-w-[80%]">
            <div className="mt-4">
              <Avatar name={c.commentedByName} size="xs" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-xs font-medium text-(--palette-ink)">
                  {c.commentedByName}
                </span>
                <span className="text-[10px] text-(--palette-gray-400)">{timeDisplay}</span>
              </div>
              <div className="bg-(--palette-surface-3) text-(--palette-ink) rounded-2xl rounded-tl-sm px-3 py-2 min-w-0 overflow-hidden">
                <p className="text-xs break-words break-all">{c.comment}</p>
                {c.lastModifiedAt && (
                  <span className="text-[10px] text-(--palette-gray-400) italic">(edited)</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * The right-hand panel as the layouts place it: open, or a narrow strip whose icons show
 * the details and comments on hover. Open/closed is remembered per browser.
 */
export const AppraisalRightPanel = () => {
  const isOpen = useUIStore(s => s.appraisalDetailsOpen);
  const setOpen = useUIStore(s => s.setAppraisalDetailsOpen);
  const [initialTab, setInitialTab] = useState<RightMenuTab>('overview');
  const { appraisal } = useAppraisalContext();
  const { data: commentsData } = useGetComments(appraisal?.requestId);
  const comments = commentsData?.comments ?? [];
  const commentCount = comments.length;

  const open = (tab: RightMenuTab) => {
    setInitialTab(tab);
    setOpen(true);
  };

  if (isOpen) {
    return (
      <aside className="hidden lg:flex w-72 h-full shrink-0 border-l border-(--palette-line-soft) bg-(--palette-surface) flex-col overflow-hidden">
        <AppraisalRightMenu initialTab={initialTab} onClose={() => setOpen(false)} />
      </aside>
    );
  }

  return (
    <div className="hidden lg:flex w-10 shrink-0 flex-col items-center gap-3 pt-3 border-l border-(--palette-line-soft) bg-(--palette-surface)">
      <button
        type="button"
        onClick={() => open('overview')}
        className={stripButton}
        title="Show application details"
      >
        <Icon style="solid" name="chevron-left" className="size-4" />
      </button>
      <StripPeek
        label="Application details"
        title="Application Details"
        onOpen={() => open('overview')}
        icon={<Icon style="regular" name="circle-info" className="size-4" />}
      >
        <AppraisalOverview showMap={false} />
      </StripPeek>
      <StripPeek
        label={commentCount > 0 ? `Comments, ${commentCount}` : 'Comments'}
        title={commentCount > 0 ? `Comments (${commentCount})` : 'Comments'}
        onOpen={() => open('comments')}
        chat
        icon={
          <>
            <Icon style="regular" name="comment" className="size-4" />
            {commentCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] flex items-center justify-center px-1 text-[10px] font-semibold bg-red-600 text-white rounded-full">
                {commentCount > 99 ? '99+' : commentCount}
              </span>
            )}
          </>
        }
      >
        <CommentsPeek comments={comments} />
      </StripPeek>
    </div>
  );
};

export default AppraisalRightMenu;

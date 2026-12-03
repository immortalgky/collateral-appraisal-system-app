import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

import Modal from '@/shared/components/Modal';
import Button from '@/shared/components/Button';
import Icon from '@/shared/components/Icon';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { type RouteBackFormValues, useRouteBackSchema } from '../schemas/meeting';
import { useRouteBackToAppraisal } from '../api/meetings';
import type { RouteBackTarget } from '../api/types';

interface RouteBackToAppraisalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  appraisalId: string;
  appraisalNo: string | null;
  workflowInstanceId: string | null;
  /** Called once the case has been sent back (the caller drops it from its own selection). */
  onRoutedBack?: () => void;
  /** Which step the case returns to; null = unknown, so the step is named generically. */
  routeBackTarget: RouteBackTarget | null;
}

/** IntAdmin sends a tier-3 case (in the queue, or on a New meeting's agenda) back to the appraisal
 *  team. Same form as RouteBackItemDialog (the secretary's), but a different action: the case
 *  leaves the meeting flow and returns to the step before verification. */
const RouteBackToAppraisalDialog = ({
  isOpen,
  onClose,
  appraisalId,
  appraisalNo,
  workflowInstanceId,
  onRoutedBack,
  routeBackTarget,
}: RouteBackToAppraisalDialogProps) => {
  const { t } = useTranslation('meeting');
  const routeBack = useRouteBackToAppraisal();
  const schema = useRouteBackSchema();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RouteBackFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  });

  useEffect(() => {
    if (isOpen) reset({ reason: '' });
  }, [isOpen, reset]);

  const handleClose = () => {
    if (!routeBack.isPending) onClose();
  };

  const onSubmit = (values: RouteBackFormValues) => {
    routeBack.mutate(
      { appraisalId, workflowInstanceId, body: { reason: values.reason.trim() } },
      {
        onSuccess: () => {
          toast.success(t('toasts.itemRoutedBack'));
          onRoutedBack?.();
          onClose();
        },
        onError: (error: unknown) => {
          const detail = (error as { apiError?: { detail?: string } })?.apiError?.detail;
          toast.error(detail || t('toasts.itemRouteBackFailed'));
        },
      },
    );
  };

  const label = appraisalNo ?? appraisalId.slice(0, 8);

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={t('dialogs.routeBackAppraisal')} size="sm">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <p className="text-sm text-(--palette-gray-600)">
          {t('routeBackToAppraisal.description', { label })}
        </p>

        {/* Internal / external / offline each return to a different step; an unknown target is
            named generically rather than guessed. */}
        <div className="flex items-center gap-2 rounded-lg bg-(--palette-warn-wash) px-3 py-2.5 text-sm text-(--palette-ink-2)">
          <Icon
            name="rotate-left"
            style="solid"
            className="size-3.5 shrink-0 text-(--palette-warn)"
          />
          <span>
            {routeBackTarget
              ? t('routeBackToAppraisal.destinationStep', {
                  step: t(`routeBackToAppraisal.targets.${routeBackTarget}.step`),
                  kind: t(`routeBackToAppraisal.targets.${routeBackTarget}.kind`),
                })
              : t('routeBackToAppraisal.destination')}
          </span>
        </div>

        <div>
          <label
            htmlFor="routeback-appraisal-reason"
            className="block text-sm font-medium text-(--palette-ink) mb-1"
          >
            {t('fields.reasonRequired')} <span className="text-(--palette-req)">*</span>
          </label>
          <textarea
            id="routeback-appraisal-reason"
            rows={3}
            {...register('reason')}
            className="w-full rounded-lg border border-(--palette-line-strong) px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            placeholder={t('fields.routeBackReasonPlaceholder')}
          />
          {errors.reason && (
            <p className="mt-1 text-xs text-(--palette-danger)">
              <ValidationText message={errors.reason.message} />
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button
            variant="ghost"
            type="button"
            onClick={handleClose}
            disabled={routeBack.isPending}
          >
            {t('buttons.cancel')}
          </Button>
          <Button variant="danger" type="submit" disabled={routeBack.isPending}>
            {routeBack.isPending ? t('routeBackDialog.routingBack') : t('buttons.routeBack')}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default RouteBackToAppraisalDialog;

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import Icon from '@/shared/components/Icon';
import { useDeleteDefinition, useGetDefinitions, useUpdateDefinition } from '../api';
import type { WorkflowDefinitionSummary } from '../types';
import { bodyErrorMessage } from '../utils/saveFailure';

type Pending = { kind: 'activate' | 'deactivate' | 'delete'; def: WorkflowDefinitionSummary };

export default function WorkflowListPage() {
  const { t } = useTranslation('workflowBuilder');
  const navigate = useNavigate();
  const { data: definitions, isLoading, error } = useGetDefinitions();
  const update = useUpdateDefinition();
  const remove = useDeleteDefinition();
  const [showInactive, setShowInactive] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <span className="loading loading-spinner loading-lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="alert alert-error">{t('errors.failedToLoadDefinitions')}</div>
      </div>
    );
  }

  const visible = (definitions ?? []).filter(d => showInactive || d.isActive);
  // An inactive system workflow must stay re-activatable; only deactivating it is blocked.
  const locked = (d: WorkflowDefinitionSummary) => d.isSystem && d.isActive;

  const confirm = () => {
    if (!pending) return;
    const { kind, def } = pending;
    const opts = {
      onSuccess: () => setPending(null),
      onError: (err: unknown) => {
        setPending(null);
        toast.error(
          bodyErrorMessage(err) ??
            t(
              kind === 'delete'
                ? 'errors.failedToDeleteDefinition'
                : 'errors.failedToUpdateDefinition',
            ),
        );
      },
    };
    if (kind === 'delete') remove.mutate(def.id, opts);
    else
      update.mutate(
        {
          definitionId: def.id,
          description: def.description,
          category: def.category,
          isActive: kind === 'activate',
        },
        opts,
      );
  };

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('page.listTitle')}</h1>
        <div className="flex items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="checkbox checkbox-sm"
              checked={showInactive}
              onChange={e => setShowInactive(e.target.checked)}
            />
            {t('list.manage.showInactive')}
          </label>
          <button className="btn btn-primary" onClick={() => navigate('/workflow-builder/new')}>
            {t('page.createNew')}
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-base-300 p-12 text-center">
          <p className="text-base-content/60">
            {definitions?.length ? t('list.manage.allHidden') : t('page.empty')}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table text-table">
            <thead>
              <tr>
                <th>{t('list.columns.name')}</th>
                <th>{t('list.columns.category')}</th>
                <th>{t('list.columns.version')}</th>
                <th>{t('list.columns.status')}</th>
                <th>{t('list.columns.created')}</th>
                <th>{t('list.columns.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((def: WorkflowDefinitionSummary) => (
                <tr key={def.id} className="hover">
                  <td className="font-medium">{def.name}</td>
                  <td>
                    <span className="badge badge-ghost badge-sm">{def.category}</span>
                  </td>
                  <td>v{def.version}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="toggle toggle-success toggle-xs"
                        aria-label={t('list.manage.toggleLabel', { name: def.name })}
                        checked={def.isActive}
                        disabled={locked(def)}
                        onChange={() =>
                          setPending({ kind: def.isActive ? 'deactivate' : 'activate', def })
                        }
                      />
                      <span
                        className={`badge badge-sm ${def.isActive ? 'badge-success' : 'badge-ghost'}`}
                      >
                        {def.isActive ? t('list.status.active') : t('list.status.inactive')}
                      </span>
                      {locked(def) && (
                        <span title={t('list.manage.systemLocked')}>
                          <Icon name="lock" style="solid" className="size-3 text-base-content/50" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="text-table text-base-content/60">
                    {new Date(def.createdOn).toLocaleDateString()}
                  </td>
                  <td>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() => navigate(`/workflow-builder/${def.id}`)}
                    >
                      {t('list.actions.edit')}
                    </button>
                    {!def.hasPublishedVersion && !def.isSystem && (
                      <button
                        className="btn btn-ghost btn-xs text-error"
                        onClick={() => setPending({ kind: 'delete', def })}
                      >
                        {t('list.actions.delete')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        isOpen={!!pending}
        onClose={() => setPending(null)}
        onConfirm={confirm}
        isLoading={update.isPending || remove.isPending}
        variant={
          pending?.kind === 'activate'
            ? 'primary'
            : pending?.kind === 'delete'
              ? 'danger'
              : 'warning'
        }
        title={pending ? t(`list.manage.${pending.kind}Title`, { name: pending.def.name }) : ''}
        message={
          pending
            ? t(
                pending.kind === 'deactivate' && pending.def.inFlightCount === 0
                  ? 'list.manage.deactivateMessageIdle'
                  : `list.manage.${pending.kind}Message`,
                { inFlight: pending.def.inFlightCount },
              )
            : ''
        }
        confirmText={pending ? t(`list.manage.${pending.kind}Confirm`) : ''}
      />
    </div>
  );
}

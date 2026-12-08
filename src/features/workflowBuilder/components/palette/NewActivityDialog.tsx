import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import {
  ACTIVITY_ID_MAX,
  checkNewActivity,
  decisionVariable,
  freshActivityId,
  slugFromName,
} from '../../utils/activityIds';

/**
 * Asks for the name and ID of a new activity BEFORE the node exists: the ID cannot change later
 * and expressions refer to it (`<id>_decisionTaken`). Cancel / Esc adds nothing.
 */
export function NewActivityDialog() {
  const pending = useWorkflowStore(s => s.pendingActivity);
  return pending ? <NewActivityForm type={pending.type} position={pending.position} /> : null;
}

function NewActivityForm({ type, position }: { type: string; position: { x: number; y: number } }) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const locked = useWorkflowStore(s => s.lockedActivityNames);
  const addActivity = useWorkflowStore(s => s.addActivity);
  const cancel = useWorkflowStore(s => s.cancelPendingActivity);

  // what the ID is pre-filled with when the name gives no usable slug (a Thai name, say)
  const [fallbackId] = useState(() => freshActivityId(type, nodes, locked));
  const [name, setName] = useState('');
  const [id, setId] = useState(fallbackId);
  // once the ID was typed by hand it no longer follows the name
  const [idEdited, setIdEdited] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cancel]);

  const error = checkNewActivity(type, id, name, nodes, locked);
  // an empty name / id just keeps Create disabled; the rest get a message
  const idError =
    error === 'idFormat' || error === 'idTooLong' || error === 'idTaken' ? error : null;
  const variable = id ? decisionVariable(type, id) : null;
  const typeLabel = t(`activityTypes.${type}.name`, { defaultValue: type });

  return (
    <dialog open className="modal modal-open" aria-labelledby="new-activity-title">
      <form
        className="modal-box"
        onSubmit={e => {
          e.preventDefault();
          if (!error) addActivity(type, position, { id, name: name.trim() });
        }}
      >
        <h3 id="new-activity-title" className="text-lg font-bold">
          {t('newActivity.title', { type: typeLabel })}
        </h3>

        <div className="mt-4 flex flex-col gap-4">
          <div className="form-control">
            <label className="label" htmlFor="new-activity-name">
              <span className="label-text text-sm font-medium">{t('newActivity.name')}</span>
            </label>
            <input
              id="new-activity-name"
              ref={nameRef}
              className="input input-bordered input-sm w-full"
              value={name}
              onChange={e => {
                setName(e.target.value);
                if (!idEdited) setId(slugFromName(e.target.value) || fallbackId);
              }}
            />
            {error === 'nameTaken' && (
              <p className="mt-1 text-xs text-error">{t('newActivity.errors.nameTaken')}</p>
            )}
          </div>

          <div className="form-control">
            <label className="label" htmlFor="new-activity-id">
              <span className="label-text text-sm font-medium">{t('newActivity.id')}</span>
            </label>
            <input
              id="new-activity-id"
              className="input input-bordered input-sm w-full font-mono"
              value={id}
              onChange={e => {
                setId(e.target.value);
                setIdEdited(true);
              }}
            />
            {idError ? (
              <p className="mt-1 text-xs text-error">
                {t(`newActivity.errors.${idError}`, { max: ACTIVITY_ID_MAX })}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-base-content/60">
                {t('newActivity.idHint', { max: ACTIVITY_ID_MAX })}
              </p>
            )}
            <p className="mt-1 text-[11px] font-medium text-warning">
              {t('newActivity.idPermanent')}
            </p>
            {variable && (
              <p className="mt-1 text-[11px] text-base-content/60">
                {t('newActivity.decisionVariable')}{' '}
                <code className="font-mono text-base-content">{variable}</code>
              </p>
            )}
          </div>
        </div>

        <div className="modal-action">
          <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}>
            {t('newActivity.cancel')}
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!!error}>
            {t('newActivity.create')}
          </button>
        </div>
      </form>
    </dialog>
  );
}

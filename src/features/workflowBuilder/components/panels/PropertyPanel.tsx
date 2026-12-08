import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { protectedStarts, type ActivityNodeData } from '../../adapters/toReactFlow';
import { getActivityVisual, ACCENT_CLASSES } from '../../utils/activityIcons';
import Icon from '@shared/components/Icon';
import { copyToClipboard } from '@shared/utils/clipboard';
import toast from 'react-hot-toast';
import { decisionVariable } from '../../utils/activityIds';
import { StartForm } from './StartForm';
import { TaskForm } from './TaskForm';
import { RoutingForm } from './RoutingForm';
import { EndForm } from './EndForm';
import { CompanySelectionForm } from './CompanySelectionForm';
import { IfElseForm } from './IfElseForm';
import { SwitchForm } from './SwitchForm';
import { ForkForm } from './ForkForm';
import { JoinForm } from './JoinForm';
import { DynamicPropertyForm } from './DynamicPropertyForm';
import { TransitionForm } from './TransitionForm';
import { ApprovalForm } from './ApprovalForm';
import { MeetingForm } from './MeetingForm';
import { AwaitSignalForm } from './AwaitSignalForm';
import { InternalFollowupSelectionForm } from './InternalFollowupSelectionForm';
import { FanOutTaskForm } from './FanOutTaskForm';
import { VariableHints } from './VariableHints';
import { WorkflowVariablesEditor } from './WorkflowVariablesEditor';
import { TransitionsTab } from './TransitionsTab';

type Tab = 'properties' | 'transitions';

/** Always mounted (empty state when nothing is selected) so the canvas never reflows. */
export function PropertyPanel({ readOnly = false }: { readOnly?: boolean }) {
  const { t } = useTranslation('workflowBuilder');
  const selectedNodeId = useWorkflowStore(s => s.selectedNodeId);
  const selectedEdgeId = useWorkflowStore(s => s.selectedEdgeId);
  const nodes = useWorkflowStore(s => s.nodes);
  const edges = useWorkflowStore(s => s.edges);
  const clearSelection = useWorkflowStore(s => s.clearSelection);
  const removeActivity = useWorkflowStore(s => s.removeActivity);
  const removeTransition = useWorkflowStore(s => s.removeTransition);
  const revision = useWorkflowStore(s => s.revision);
  const [tab, setTab] = useState<Tab>('properties');

  const selectedNode = selectedNodeId ? nodes.find(n => n.id === selectedNodeId) : null;
  const selectedEdge = selectedEdgeId ? edges.find(e => e.id === selectedEdgeId) : null;
  const nodeData = selectedNode?.data as ActivityNodeData | undefined;

  // Transitions tab only makes sense for an activity
  useEffect(() => {
    if (!selectedNode && tab === 'transitions') setTab('properties');
  }, [selectedNode, tab]);

  const visual = nodeData ? getActivityVisual(nodeData.type as string) : null;

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-base-300 bg-base-100">
      <div className="flex h-11 items-center border-b border-base-300 px-2">
        <div role="tablist" className="tabs tabs-sm tabs-border flex-1">
          <button
            role="tab"
            type="button"
            className={`tab ${tab === 'properties' ? 'tab-active' : ''}`}
            onClick={() => setTab('properties')}
          >
            {t('panelV2.properties')}
          </button>
          <button
            role="tab"
            type="button"
            className={`tab ${tab === 'transitions' ? 'tab-active' : ''}`}
            onClick={() => setTab('transitions')}
            disabled={!selectedNode}
          >
            {t('panelV2.transitions')}
          </button>
        </div>
        {(selectedNode || selectedEdge) && (
          <button onClick={clearSelection} className="btn btn-ghost btn-xs" aria-label="close">
            ✕
          </button>
        )}
      </div>

      {/* suggestions for every variable-name / expression input in the forms below */}
      <VariableHints />

      {!selectedNode && !selectedEdge ? (
        <fieldset disabled={readOnly} className="min-w-0 flex-1 overflow-y-auto p-4">
          <p className="mb-4 text-center text-sm text-base-content/50">{t('panelV2.empty')}</p>
          {/* remount when the document changes from outside (undo/redo/load) */}
          <WorkflowVariablesEditor key={revision} />
        </fieldset>
      ) : (
        <fieldset disabled={readOnly} className="min-w-0 flex-1 overflow-y-auto p-4">
          {selectedNode && nodeData && visual && (
            <div className="mb-4 flex items-center gap-2 border-b border-base-200 pb-3">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${ACCENT_CLASSES[visual.accentColor].tint} ${ACCENT_CLASSES[visual.accentColor].text}`}
              >
                <Icon
                  name={visual.iconName}
                  style={visual.iconStyle}
                  className="h-4 w-4 fill-current"
                />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{nodeData.name}</div>
                <div className="truncate text-[11px] text-base-content/60">{visual.label}</div>
                <CopyLine label={t('panelV2.id')} value={nodeData.id} />
                {decisionVariable(nodeData.type, nodeData.id) && (
                  <CopyLine
                    label={t('panelV2.decisionVariable')}
                    value={decisionVariable(nodeData.type, nodeData.id)!}
                  />
                )}
              </div>
            </div>
          )}

          {selectedNode && nodeData && tab === 'transitions' && (
            <TransitionsTab nodeId={nodeData.id} />
          )}

          {selectedNode && nodeData && tab === 'properties' && (
            <>
              {renderFormForType(nodeData)}
              {!protectedStarts(nodes).has(nodeData.id) && !readOnly && (
                <div className="mt-6 border-t border-base-300 pt-4">
                  <button
                    onClick={() => {
                      removeActivity(selectedNode.id);
                      clearSelection();
                    }}
                    className="btn btn-error btn-outline btn-sm w-full"
                  >
                    {t('panel.deleteActivity')}
                  </button>
                </div>
              )}
            </>
          )}

          {selectedEdge && (
            <>
              <TransitionForm edgeId={selectedEdge.id} />
              {!readOnly && (
                <div className="mt-6 border-t border-base-300 pt-4">
                  <button
                    onClick={() => {
                      removeTransition(selectedEdge.id);
                      clearSelection();
                    }}
                    className="btn btn-error btn-outline btn-sm w-full"
                  >
                    {t('panel.deleteTransition')}
                  </button>
                </div>
              )}
            </>
          )}
        </fieldset>
      )}
    </aside>
  );
}

/** A read-only value (the ID cannot change after creation) with a copy button. */
function CopyLine({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation('workflowBuilder');
  return (
    <div className="flex items-center gap-1 text-[11px] text-base-content/60">
      <span className="shrink-0">{label}</span>
      <code className="truncate font-mono text-base-content">{value}</code>
      <button
        type="button"
        className="btn btn-ghost btn-xs h-5 min-h-0 px-1"
        aria-label={t('panelV2.copy', { value })}
        title={t('panelV2.copy', { value })}
        onClick={() =>
          copyToClipboard(
            value,
            () => toast.success(t('panelV2.copied', { value })),
            () => toast.error(t('panelV2.copyFailed')),
          )
        }
      >
        <Icon name="copy" style="regular" className="h-3 w-3 fill-current" />
      </button>
    </div>
  );
}

function renderFormForType(data: ActivityNodeData) {
  switch (data.type) {
    case 'StartActivity':
      return <StartForm key={data.id} nodeId={data.id} />;
    case 'TaskActivity':
      return <TaskForm key={data.id} nodeId={data.id} />;
    case 'RoutingActivity':
      return <RoutingForm key={data.id} nodeId={data.id} />;
    case 'EndActivity':
      return <EndForm key={data.id} nodeId={data.id} />;
    case 'CompanySelectionActivity':
      return <CompanySelectionForm key={data.id} nodeId={data.id} />;
    case 'IfElseActivity':
      return <IfElseForm key={data.id} nodeId={data.id} />;
    case 'SwitchActivity':
      return <SwitchForm key={data.id} nodeId={data.id} />;
    case 'ForkActivity':
      return <ForkForm key={data.id} nodeId={data.id} />;
    case 'JoinActivity':
      return <JoinForm key={data.id} nodeId={data.id} />;
    case 'ApprovalActivity':
      return <ApprovalForm key={data.id} nodeId={data.id} />;
    case 'MeetingActivity':
      return <MeetingForm key={data.id} nodeId={data.id} />;
    case 'AwaitSignalActivity':
      return <AwaitSignalForm key={data.id} nodeId={data.id} />;
    case 'InternalFollowupSelectionActivity':
      return <InternalFollowupSelectionForm key={data.id} nodeId={data.id} />;
    case 'FanOutTaskActivity':
      return <FanOutTaskForm key={data.id} nodeId={data.id} />;
    default:
      return <DynamicPropertyForm key={data.id} nodeId={data.id} />;
  }
}

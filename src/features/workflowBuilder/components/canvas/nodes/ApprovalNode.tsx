import type { NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { ApprovalProperties } from '../../../types';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';
import { formatDuration } from '../../../utils/activityHandles';

const visual = getActivityVisual('ApprovalActivity');

export function ApprovalNode({ id, data, selected }: NodeProps) {
  const { t } = useTranslation('workflowBuilder');
  const nodeData = data as unknown as ActivityNodeData;
  const props = nodeData.properties as Partial<ApprovalProperties> | undefined;
  const chips = [
    props?.memberSource?.type ? t('node.committee', { type: props.memberSource.type }) : undefined,
    formatDuration(props?.timeoutDuration) || undefined,
  ].filter((c): c is string => !!c);

  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      subtitle={props?.activityName || visual.label}
      chips={chips}
      selected={!!selected}
    />
  );
}

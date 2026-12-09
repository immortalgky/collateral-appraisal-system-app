import type { NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { AwaitSignalProperties } from '../../../types';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';

const visual = getActivityVisual('AwaitSignalActivity');

export function AwaitSignalNode({ id, data, selected }: NodeProps) {
  const { t } = useTranslation('workflowBuilder');
  const nodeData = data as unknown as ActivityNodeData;
  const props = nodeData.properties as Partial<AwaitSignalProperties> | undefined;
  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      subtitle={visual.label}
      chips={props?.signalName ? [props.signalName] : []}
      selected={!!selected}
      outputLabel={t('node.signalReceived')}
    />
  );
}

import type { NodeProps } from '@xyflow/react';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { EndProperties } from '../../../types';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';

const visual = getActivityVisual('EndActivity');

export function EndNode({ id, data, selected }: NodeProps) {
  const nodeData = data as unknown as ActivityNodeData;
  const props = nodeData.properties as Partial<EndProperties> | undefined;
  // Green "completed" unless the name or message says otherwise.
  const negative = /reject|cancel|fail/i.test(`${nodeData.name} ${props?.completionMessage ?? ''}`);
  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      selected={!!selected}
      hasOutput={false}
      variant="pill"
      tone={negative ? 'error' : 'success'}
    />
  );
}

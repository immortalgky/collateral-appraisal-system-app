import type { NodeProps } from '@xyflow/react';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';

import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';

const visual = getActivityVisual('InternalFollowupSelectionActivity');

export function InternalFollowupSelectionNode({ id, data, selected }: NodeProps) {
  const nodeData = data as unknown as ActivityNodeData;

  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      selected={!!selected}
      subtitle={visual.label}
    />
  );
}

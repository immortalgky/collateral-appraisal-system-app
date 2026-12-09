import type { NodeProps } from '@xyflow/react';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { SwitchProperties } from '../../../types';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';

const visual = getActivityVisual('SwitchActivity');

export function SwitchNode({ id, data, selected }: NodeProps) {
  const nodeData = data as unknown as ActivityNodeData;
  const props = nodeData.properties as Partial<SwitchProperties> | undefined;
  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      selected={!!selected}
      subtitle={visual.label}
      chips={props?.expression ? [props.expression] : []}
    />
  );
}

import type { NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { ForkProperties } from '../../../types';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';
import { normalizeForkType } from '../../../mappers/fork';

const visual = getActivityVisual('ForkActivity');

export function ForkNode({ id, data, selected }: NodeProps) {
  const { t } = useTranslation('workflowBuilder');
  const nodeData = data as unknown as ActivityNodeData;
  const props = nodeData.properties as Partial<ForkProperties> | undefined;
  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      subtitle={visual.label}
      chips={[normalizeForkType(props?.forkType)]}
      selected={!!selected}
      outputLabel={t('node.branches')}
    />
  );
}

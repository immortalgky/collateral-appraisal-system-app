import type { NodeProps } from '@xyflow/react';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import { useTranslation } from 'react-i18next';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';

const visual = getActivityVisual('StartActivity');

export function StartNode({ id, data, selected }: NodeProps) {
  const nodeData = data as unknown as ActivityNodeData;
  const { t } = useTranslation('workflowBuilder');
  return (
    <BaseNode
      nodeId={id}
      data={nodeData}
      iconName={visual.iconName}
      iconStyle={visual.iconStyle}
      accentColor={visual.accentColor}
      selected={!!selected}
      hasInput={false}
      variant="pill"
      tone="success"
      outputLabel={t('node.start')}
    />
  );
}

import type { NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { TaskProperties } from '../../../types';
import { BaseNode } from './BaseNode';
import { getActivityVisual } from '../../../utils/activityIcons';
import { formatDuration, strategyCount } from '../../../utils/activityHandles';

const visual = getActivityVisual('TaskActivity');

export function TaskNode({ id, data, selected }: NodeProps) {
  const { t } = useTranslation('workflowBuilder');
  const nodeData = data as unknown as ActivityNodeData;
  const props = nodeData.properties as Partial<TaskProperties> | undefined;
  const strategies = strategyCount(props);
  const chips = [
    props?.assigneeGroup,
    strategies ? t('node.strategies', { count: strategies }) : undefined,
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
      outputLabel={t('node.onCompletion')}
    />
  );
}

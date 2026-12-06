import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { CHIP_SIZE } from './layoutTree';
import { CHIP_LOOK } from './lineageStyles';
import type { ExpandChipFlowNode } from './flowElements';

const HANDLE = 'opacity-0! pointer-events-none!';

/** The "+N" chip of a node: its children not shown. Clicking it shows them all. */
function ExpandChipNode({ data }: NodeProps<ExpandChipFlowNode>) {
  const { t } = useTranslation('appraisal');
  const { item, parentNumber, onOpen } = data;
  const count = item.hiddenCount;
  const label = t('activityTracking.lineage.moreLabel', { count, number: parentNumber });

  return (
    <>
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        isConnectable={false}
        className={HANDLE}
      />
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={HANDLE}
      />
      <button
        type="button"
        onClick={() => onOpen(item)}
        style={{ width: CHIP_SIZE.width, height: CHIP_SIZE.height }}
        aria-label={label}
        title={label}
        className={`nodrag flex cursor-pointer items-center justify-center hover:border-(--palette-input-edge-hover) ${CHIP_LOOK}`}
      >
        {t('activityTracking.lineage.more', { count })}
      </button>
    </>
  );
}

export default ExpandChipNode;

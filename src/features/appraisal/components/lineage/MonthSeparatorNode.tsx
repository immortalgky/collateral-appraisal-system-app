import type { NodeProps } from '@xyflow/react';
import type { MonthSeparatorFlowNode } from './flowElements';

/**
 * The dashed line down the left edge of a month column on the timeline. Its label lives in the
 * pinned axis bar, which stays in view; the line stays on the canvas so it runs past every row. Not interactive;
 * drawn behind the cards.
 */
function MonthSeparatorNode({ data }: NodeProps<MonthSeparatorFlowNode>) {
  // The first column has nothing before it to separate from.
  if (data.first) return null;
  return (
    <div className="pointer-events-none h-full w-full border-l border-dashed border-(--palette-line-strong)" />
  );
}

export default MonthSeparatorNode;

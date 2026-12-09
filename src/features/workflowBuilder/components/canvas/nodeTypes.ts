import type { NodeTypes } from '@xyflow/react';
import { StartNode } from './nodes/StartNode';
import { TaskNode } from './nodes/TaskNode';
import { RoutingNode } from './nodes/RoutingNode';
import { EndNode } from './nodes/EndNode';
import { CompanySelectionNode } from './nodes/CompanySelectionNode';
import { IfElseNode } from './nodes/IfElseNode';
import { SwitchNode } from './nodes/SwitchNode';
import { ForkNode } from './nodes/ForkNode';
import { JoinNode } from './nodes/JoinNode';
import { GenericNode } from './nodes/GenericNode';
import { ApprovalNode } from './nodes/ApprovalNode';
import { MeetingNode } from './nodes/MeetingNode';
import { AwaitSignalNode } from './nodes/AwaitSignalNode';
import { InternalFollowupSelectionNode } from './nodes/InternalFollowupSelectionNode';

/** Activity type → node component. Shared by the canvas and the palette (BE catalog ∩ this). */
export const nodeTypes: NodeTypes = {
  StartActivity: StartNode,
  EndActivity: EndNode,
  TaskActivity: TaskNode,
  RoutingActivity: RoutingNode,
  CompanySelectionActivity: CompanySelectionNode,
  IfElseActivity: IfElseNode,
  SwitchActivity: SwitchNode,
  ForkActivity: ForkNode,
  JoinActivity: JoinNode,
  ApprovalActivity: ApprovalNode,
  MeetingActivity: MeetingNode,
  AwaitSignalActivity: AwaitSignalNode,
  InternalFollowupSelectionActivity: InternalFollowupSelectionNode,
  FanOutTaskActivity: GenericNode,
  // Legacy type strings — keep so existing saved workflows still render
  RequestSubmission: GenericNode,
  AdminReview: GenericNode,
  // Anything the backend adds before the FE has a dedicated node
  default: GenericNode,
};

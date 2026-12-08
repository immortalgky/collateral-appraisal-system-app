import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ReactFlow, ReactFlowProvider, type Edge, type Node } from '@xyflow/react';
import { TaskNode } from './TaskNode';
import { EndNode } from './EndNode';

const taskData = (keys: string[]) => ({
  id: 't',
  name: 'Task',
  type: 'TaskActivity',
  description: '',
  requiredRoles: [],
  isStartActivity: false,
  isEndActivity: false,
  position: { x: 0, y: 0 },
  properties: {
    activityName: 'T',
    decisionConditions: Object.fromEntries(keys.map(k => [k, `decision == '${k}'`])),
  },
});

describe('BaseNode port state', () => {
  it('keeps each port’s connected/open state for keys that contain , | =', () => {
    const keys = ['1,000', 'a|b', 'x=y', 'plain'];
    const nodes: Node[] = [
      { id: 't', type: 'TaskActivity', position: { x: 0, y: 0 }, data: taskData(keys) },
      {
        id: 'e',
        type: 'EndActivity',
        position: { x: 400, y: 0 },
        data: { ...taskData([]), id: 'e', type: 'EndActivity' },
      },
    ];
    // only '1,000' and 'a|b' are routed
    const edges: Edge[] = ['1,000', 'a|b'].map((k, i) => ({
      id: `e${i}`,
      source: 't',
      target: 'e',
      sourceHandle: k,
    }));
    const { container } = render(
      <ReactFlowProvider>
        <div style={{ width: 800, height: 400 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={{ TaskActivity: TaskNode, EndActivity: EndNode }}
          />
        </div>
      </ReactFlowProvider>,
    );
    const rows = [...container.querySelectorAll('[title]')].filter(el =>
      keys.includes(el.getAttribute('title')!),
    );
    const open = (key: string) =>
      /noTransition/.test(rows.find(r => r.getAttribute('title') === key)?.textContent ?? '');
    expect(rows).toHaveLength(4);
    expect(open('1,000')).toBe(false);
    expect(open('a|b')).toBe(false);
    expect(open('x=y')).toBe(true);
    expect(open('plain')).toBe(true);
  });
});

describe('BaseNode measuring', () => {
  it('looks its element up with an escaped id', () => {
    const id = 'a\\b'; // a backslash would turn into an escape inside the quoted selector
    const nodes: Node[] = [
      { id, type: 'TaskActivity', position: { x: 0, y: 0 }, data: { ...taskData(['go']), id } },
    ];
    const asked: string[] = [];
    const original = Element.prototype.querySelector;
    Element.prototype.querySelector = function (selector: string) {
      asked.push(selector);
      return original.call(this, selector);
    };
    try {
      render(
        <ReactFlowProvider>
          <div style={{ width: 800, height: 400 }}>
            <ReactFlow nodes={nodes} edges={[]} nodeTypes={{ TaskActivity: TaskNode }} />
          </div>
        </ReactFlowProvider>,
      );
    } finally {
      Element.prototype.querySelector = original;
    }
    expect(asked).toContain(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
  });
});

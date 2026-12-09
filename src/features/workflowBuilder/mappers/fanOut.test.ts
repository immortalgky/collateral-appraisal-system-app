import { describe, it, expect } from 'vitest';
import quotation from '../__fixtures__/live-quotation-v1.json';
import { normalizeSchema } from '../utils/normalizeSchema';
import { validateGraph } from '../utils/validateGraph';
import { fanOutToForm, formToFanOut, newStageKey } from './fanOut';
import type { FanOutTaskProperties } from '../types';

const schema = normalizeSchema(quotation as Record<string, unknown>);
const fanOut = schema.activities.find(a => a.type === 'FanOutTaskActivity')!;
const props = fanOut.properties as FanOutTaskProperties; // stages: maker, checker; initialStage: maker

const out = (edit: (form: ReturnType<typeof fanOutToForm>) => void) => {
  const form = fanOutToForm(fanOut, props);
  edit(form);
  return formToFanOut(form, props).properties;
};

describe('Fan-out stage references follow a stage through rename, reorder and removal', () => {
  it('renaming a stage rewrites initialStage and every action that moves to it', () => {
    const p = out(f => {
      f.stages[0].name = 'author';
    });
    expect(p.stages![0].name).toBe('author');
    expect(p.initialStage).toBe('author');
    // checker's "Return to maker" action
    expect(p.stages![1].actions!.find(a => a.value === 'ReturnToMaker')!.to).toBe('author');
    // and the rest of the first stage survived the rename (unknown keys carried by identity, not name)
    expect(p.stages![0].initialAssignmentStrategies).toEqual(['pool']);
  });

  it('renaming does not depend on committing every keystroke in order', () => {
    // two renames of the same stage in a row, each computed from the stored props
    const first = out(f => {
      f.stages[0].name = 'au';
    });
    const form = fanOutToForm(fanOut, first as FanOutTaskProperties);
    form.stages[0].name = 'author';
    const second = formToFanOut(form, first as FanOutTaskProperties).properties;
    expect(second.initialStage).toBe('author');
    expect(second.stages![1].actions!.find(a => a.value === 'ReturnToMaker')!.to).toBe('author');
  });

  it('reordering or removing stages keeps references and each stage’s unknown keys', () => {
    const p = out(f => {
      f.stages.reverse(); // checker, maker
    });
    expect(p.stages!.map(s => s.name)).toEqual(['checker', 'maker']);
    expect(p.initialStage).toBe('maker');
    expect(p.stages![0].assignmentRules).toEqual(props.stages![1].assignmentRules);
  });

  it('a stage added in the form gets its own key and can be referenced', () => {
    const p = out(f => {
      const key = newStageKey(f.stages);
      f.stages.push({
        key,
        name: 'qa',
        assigneeGroup: 'ExtQa',
        initialAssignmentStrategies: [],
        revisitAssignmentStrategies: [],
        teamConstrained: false,
        excludeAssigneesFromText: '',
        actions: [],
      });
      f.stages[0].actions[0].to = key; // maker -> qa
    });
    expect(p.stages![0].actions![0].to).toBe('qa');
  });

  it('a reference to a stage that does not exist is kept, and the lint flags it', () => {
    const broken = {
      ...fanOut,
      properties: { ...props, initialStage: 'ghost' },
    };
    const form = fanOutToForm(broken, broken.properties as FanOutTaskProperties);
    expect(form.initialStage).toBe('missing:ghost');
    expect(
      formToFanOut(form, broken.properties as FanOutTaskProperties).properties.initialStage,
    ).toBe('ghost');
    const { errors } = validateGraph({ activities: [broken], transitions: [] });
    expect(errors.filter(e => e.code === 'FANOUT_STAGE_REF').map(e => e.i18n?.key)).toEqual([
      'fanOutInitialStage',
    ]);
  });

  it('the live fan-out has no dangling stage reference', () => {
    expect(validateGraph(schema).errors.filter(e => e.code === 'FANOUT_STAGE_REF')).toEqual([]);
  });

  it('after a stage is removed, later edits still copy each stage’s own hidden keys', () => {
    const stage = (name: string) => ({
      name,
      assigneeGroup: `G${name}`,
      initialAssignmentStrategies: ['pool'],
      customKey: `own-${name}`, // a key the form does not edit
    });
    const original = {
      fanOutVariable: 'v',
      stages: [stage('A'), stage('B'), stage('C')],
    } as never as FanOutTaskProperties;
    const form = fanOutToForm(undefined, original);
    form.stages.shift(); // remove A: keys s2, s3 stay on B and C
    const afterRemove = formToFanOut(form, original).properties; // stages now [B, C]
    expect(afterRemove.stages!.map(s => (s as never as { customKey: string }).customKey)).toEqual([
      'own-B',
      'own-C',
    ]);

    // the next commit sees the store's NEW props, but the keys still index the original array
    form.stages[0].name = 'B2';
    const next = formToFanOut(form, afterRemove, original.stages).properties;
    expect(next.stages!.map(s => (s as never as { customKey: string }).customKey)).toEqual([
      'own-B',
      'own-C',
    ]);
    expect(next.stages!.map(s => s.name)).toEqual(['B2', 'C']);
    // without the snapshot the same edit would read the wrong stage (the bug)
    const wrong = formToFanOut(form, afterRemove).properties;
    expect((wrong.stages![0] as never as { customKey: string }).customKey).toBe('own-C');
  });
});

import { describe, expect, it } from 'vitest';
import collateral from '../__fixtures__/live-collateral-v5.json';
import quotation from '../__fixtures__/live-quotation-v1.json';
import feeAppointment from '../__fixtures__/live-fee-appointment-v1.json';
import documentFollowup from '../__fixtures__/live-document-followup-v1.json';
import { normalizeSchema } from './normalizeSchema';
import {
  buildCondition,
  isBuilderRepresentable,
  looksLikeText,
  parseCondition,
  parseTaskDecision,
  taskDecisionExpression,
} from './conditionBuilder';

describe('buildCondition', () => {
  it('quotes strings, leaves numbers and true/false/null bare', () => {
    expect(buildCondition('decision', '==', 'approve')).toBe("decision == 'approve'");
    expect(buildCondition('amount', '>=', '100')).toBe('amount >= 100');
    expect(buildCondition('result', '==', 'true')).toBe('result == true');
    expect(buildCondition('result', '!=', 'false')).toBe('result != false');
    expect(buildCondition('note', '==', 'null')).toBe('note == null');
  });

  it('is empty until both parts are set', () => {
    expect(buildCondition('decision', '==', '')).toBe('');
    expect(buildCondition('', '==', 'x')).toBe('');
  });
});

describe('parseCondition', () => {
  it('round-trips what buildCondition writes', () => {
    for (const [v, o, x, quoted] of [
      ['decision', '==', 'approve', true],
      ['amount', '>=', '100', false],
      ['result', '==', 'true', false],
    ] as const) {
      expect(parseCondition(buildCondition(v, o, x))).toEqual({
        variable: v,
        operator: o,
        value: x,
        quoted,
      });
    }
  });

  it('returns empty parts for an unparseable string', () => {
    expect(parseCondition('')).toEqual({ variable: '', operator: '==', value: '', quoted: null });
  });
});

describe('the text toggle', () => {
  const build = (p: ReturnType<typeof parseCondition>) =>
    buildCondition(p.variable, p.operator, p.value, p.quoted);

  it("fixing a typo in the variable keeps '001' quoted", () => {
    const p = { ...parseCondition("branchCode == '001'"), variable: 'branchCod' };
    expect(build(p)).toBe("branchCod == '001'");
  });

  it('operator and value edits keep the parsed quoting', () => {
    const p = { ...parseCondition("branchCode == '001'"), operator: '!=', value: '002' };
    expect(build(p)).toBe("branchCode != '002'");
  });

  it('switching the toggle off and typing 500 gives a bare number', () => {
    const p = {
      ...parseCondition("branchCode == '001'"),
      variable: 'amount',
      operator: '>=',
      quoted: false,
      value: '500',
    };
    expect(build(p)).toBe('amount >= 500');
  });

  it('a new condition follows the heuristic until the toggle is used', () => {
    const fresh = parseCondition('');
    expect(fresh.quoted).toBeNull();
    expect(build({ ...fresh, variable: 'amount', value: '500' })).toBe('amount == 500');
    expect(build({ ...fresh, variable: 'status', value: 'open' })).toBe("status == 'open'");
    expect(build({ ...fresh, variable: 'ok', value: 'true' })).toBe('ok == true');
    // toggled on explicitly: stays text whatever the value looks like
    expect(build({ ...fresh, variable: 'amount', value: '500', quoted: true })).toBe(
      "amount == '500'",
    );
  });

  it('a parsed bare value stays bare when edited', () => {
    const p = { ...parseCondition('amount == 5'), value: 'abc' };
    expect(p.quoted).toBe(false);
    expect(build(p)).toBe('amount == abc');
  });
});

describe('looksLikeText', () => {
  it('numbers and true/false/null are not text', () => {
    for (const v of ['5', '-1.5', 'true', 'false', 'null']) expect(looksLikeText(v)).toBe(false);
    for (const v of ['001x', 'open', '']) expect(looksLikeText(v)).toBe(true);
  });

  it('leading zeros, hex, exponents and Infinity are text', () => {
    for (const v of ['001', '0x1F', '1e3', 'Infinity', '+5', '5.', '.5', '1_000'])
      expect(looksLikeText(v)).toBe(true);
    for (const v of ['0', '-0', '10', '-12.50', '0.5']) expect(looksLikeText(v)).toBe(false);
  });
});

describe('parseCondition trimming', () => {
  it('ignores leading and trailing whitespace and newlines from raw mode', () => {
    expect(parseCondition("  branchCode == '001'  \n")).toMatchObject({
      variable: 'branchCode',
      value: '001',
      quoted: true,
    });
  });

  it('trims the value before the quote check', () => {
    expect(parseCondition("x == 'a' ")).toMatchObject({ value: 'a', quoted: true });
    expect(parseCondition('x ==   5 \n')).toMatchObject({ value: '5', quoted: false });
  });
});

describe('quotes inside the value', () => {
  it("uses double quotes for a value holding ' and round-trips it", () => {
    const c = buildCondition('name', '==', "O'Brien");
    expect(c).toBe(`name == "O'Brien"`);
    expect(parseCondition(c)).toMatchObject({ value: "O'Brien", quoted: true });
  });

  it('escapes when the value holds both quote kinds, and backslashes', () => {
    const v = `a'b"c\\d`;
    expect(parseCondition(buildCondition('n', '==', v)).value).toBe(v);
  });

  it('reads an existing double-quoted value as quoted', () => {
    expect(parseCondition('n == "x y"')).toMatchObject({ value: 'x y', quoted: true });
  });
});

describe('empty quoted value', () => {
  it("remark == '' survives a parse and rebuild", () => {
    const p = parseCondition("remark == ''");
    expect(p).toMatchObject({ variable: 'remark', value: '', quoted: true });
    expect(buildCondition(p.variable, p.operator, p.value, p.quoted)).toBe("remark == ''");
  });

  it('an empty value is still no condition unless it is explicitly text', () => {
    expect(buildCondition('remark', '==', '')).toBe('');
    expect(buildCondition('remark', '==', '', false)).toBe('');
    expect(buildCondition('', '==', '', true)).toBe('');
  });
});

describe('isBuilderRepresentable', () => {
  it('is false for anything the builder would rewrite', () => {
    for (const c of ['!isUrgent', 'isVip', "name.Contains('x')", 'a == 1 && b == 2', 'a  ==  1'])
      expect(isBuilderRepresentable(c)).toBe(false);
  });

  it('is true for empty and for clauses it reproduces exactly (after trimming)', () => {
    for (const c of ['', '  ', "decision == 'a'", 'amount >= 500', "remark == ''", " x == 'y'\n"])
      expect(isBuilderRepresentable(c)).toBe(true);
  });
});

describe('task decision picker expression', () => {
  it('writes <id with _>_decisionTaken == single-quoted action', () => {
    expect(taskDecisionExpression('task-1', 'P')).toBe("task_1_decisionTaken == 'P'");
  });

  it('reads back what it writes, give or take surrounding whitespace', () => {
    expect(parseTaskDecision("task_1_decisionTaken == 'R'", 'task-1')).toBe('R');
    expect(parseTaskDecision("  task_1_decisionTaken == 'R'\n", 'task-1')).toBe('R');
  });

  it('anything else is not a pick', () => {
    for (const c of [
      "maker_decisionTaken == 'P'", // another id's variable
      "other_decisionTaken == 'P'",
      'task_1_decisionTaken == "P"', // double quotes
      "task_1_decisionTaken=='P'", // would be rewritten
      "task_1_decisionTaken != 'P'",
      "task_1_decisionTaken == 'P' && x == 1",
      'task_1_decisionTaken == P',
      '',
    ])
      expect(parseTaskDecision(c, 'task-1'), c).toBeNull();
  });

  it('on the live definitions every Task decision condition is a pick of one of its own actions', () => {
    const count = (json: unknown) => {
      let picker = 0;
      let raw = 0;
      for (const a of normalizeSchema(json as Record<string, unknown>).activities) {
        if (a.type !== 'TaskActivity') continue;
        const p = a.properties as {
          actions?: { value: string }[];
          decisionConditions?: Record<string, string>;
        };
        for (const v of Object.values(p.decisionConditions ?? {})) {
          const pick = parseTaskDecision(v, a.id);
          if (pick !== null && p.actions?.some(x => x.value === pick)) picker++;
          else raw++;
        }
      }
      return { picker, raw };
    };
    expect(count(collateral)).toEqual({ picker: 30, raw: 0 });
    expect(count(quotation)).toEqual({ picker: 12, raw: 0 });
    expect(count(feeAppointment)).toEqual({ picker: 0, raw: 0 });
    expect(count(documentFollowup)).toEqual({ picker: 0, raw: 0 });
  });
});

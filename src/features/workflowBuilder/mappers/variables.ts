import { toNumber } from './shared';

export type VariableType = 'string' | 'number' | 'boolean' | 'json';

export interface VariableRow {
  name: string;
  type: VariableType;
  /** Editable text of the value (`true`/`false` for a boolean, JSON for arrays/objects/null). */
  text: string;
}

export const VARIABLE_TYPES: VariableType[] = ['string', 'number', 'boolean', 'json'];

function typeOf(value: unknown): VariableType {
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'json'; // null, arrays, objects
}

export function rowsFromVariables(variables: Record<string, unknown>): VariableRow[] {
  return Object.entries(variables).map(([name, value]) => {
    const type = typeOf(value);
    return { name, type, text: type === 'string' ? (value as string) : JSON.stringify(value) };
  });
}

/** `undefined` = the text is not a valid value of that type. */
export function parseVariable(type: VariableType, text: string): { value: unknown } | undefined {
  switch (type) {
    case 'string':
      return { value: text };
    case 'number': {
      const n = toNumber(text);
      return n === undefined ? undefined : { value: n };
    }
    case 'boolean':
      return text === 'true' || text === 'false' ? { value: text === 'true' } : undefined;
    case 'json':
      try {
        return { value: JSON.parse(text === '' ? 'null' : text) };
      } catch {
        return undefined;
      }
  }
}

export interface RowIssue {
  index: number;
  kind: 'duplicate' | 'invalid' | 'name';
}

/**
 * Rows -> the variables object the schema stores (typed values, original order).
 * An empty row without a name is ignored (a row being filled in); `issues` lists what blocks a commit.
 */
export function variablesFromRows(rows: VariableRow[]): {
  variables: Record<string, unknown>;
  issues: RowIssue[];
} {
  const variables: Record<string, unknown> = {};
  const seen = new Set<string>();
  const issues: RowIssue[] = [];
  rows.forEach((row, index) => {
    const name = row.name.trim();
    // an empty row being filled in is ignored; one that already holds a value needs its name
    if (!name) {
      if (row.text !== '') issues.push({ index, kind: 'name' });
      return;
    }
    // assigning `__proto__` would not make a variable
    if (name === '__proto__') {
      issues.push({ index, kind: 'name' });
      return;
    }
    if (seen.has(name)) {
      issues.push({ index, kind: 'duplicate' });
      return;
    }
    seen.add(name);
    const parsed = parseVariable(row.type, row.text);
    if (!parsed) {
      issues.push({ index, kind: 'invalid' });
      return;
    }
    variables[name] = parsed.value;
  });
  return { variables, issues };
}

/** Do these editor rows hold anything that cannot be written as a variable yet? */
export const rowsHaveIssues = (rows: VariableRow[] | null | undefined) =>
  !!rows && variablesFromRows(rows).issues.length > 0;

/** Text a freshly chosen type starts from, keeping the old value when it still reads in the new type. */
export function convertText(from: VariableType, to: VariableType, text: string): string {
  if (parseVariable(to, text)) return text;
  switch (to) {
    case 'number':
      return '0';
    case 'boolean':
      return 'false';
    case 'json':
      return from === 'string' ? JSON.stringify(text) : 'null';
    case 'string':
      return from === 'json' ? '' : text;
  }
}

export interface ConditionParts {
  variable: string;
  operator: string;
  value: string;
  /**
   * Is the value a text literal. Set by parsing (quoted = true, bare = false) or by the user's
   * toggle, and never changed by editing the three fields. null = a new condition nobody has
   * decided yet: it follows `looksLikeText(value)` until the toggle is used.
   */
  quoted: boolean | null;
}

export function parseCondition(condition: string): ConditionParts {
  // trailing whitespace / newlines from raw mode must not become part of the value
  const match = condition.trim().match(/^(\S+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if (!match) return { variable: '', operator: '==', value: '', quoted: null };
  const raw = match[3].trim();
  // the engine's lexer reads '…' and "…" with backslash escapes
  const str = raw.match(/^(['"])([\s\S]*)\1$/);
  return {
    variable: match[1],
    operator: match[2],
    value: str ? str[2].replace(/\\(['"\\])/g, '$1') : raw,
    quoted: !!str,
  };
}

/** Literals the expression engine reads as values, not strings: `result == true` must not become `'true'`. */
const BARE_LITERALS = new Set(['true', 'false', 'null']);

/** A plain decimal. Leading zeros (`001`), hex, exponents and `Infinity` are identifiers or codes: text. */
const DECIMAL = /^-?(0|[1-9]\d*)(\.\d+)?$/;

/** The default for a value nobody has classified: a number or true/false/null is bare, the rest is text. */
export function looksLikeText(value: string): boolean {
  return !DECIMAL.test(value) && !BARE_LITERALS.has(value);
}

/** `'…'`, or `"…"` for a value holding a `'` (O'Brien); backslash and the chosen quote escaped. */
function quote(value: string): string {
  const q = value.includes("'") && !value.includes('"') ? '"' : "'";
  return (
    q +
    value
      .replace(/\\/g, '\\\\')
      .split(q)
      .join('\\' + q) +
    q
  );
}

/**
 * '' until both the variable and the value are set (an incomplete clause is no condition).
 * `quoted` is the user's choice (see ConditionParts); null falls back to `looksLikeText`.
 */
export function buildCondition(
  variable: string,
  operator: string,
  value: string,
  quoted: boolean | null = null,
): string {
  // an empty value is a condition only as an explicit empty string: remark == ''
  if (!variable || (!value && quoted !== true)) return '';
  return `${variable} ${operator} ${(quoted ?? looksLikeText(value)) ? quote(value) : value}`;
}

/**
 * Can the single-clause builder show this condition without changing it? Anything it would
 * rewrite (`!isUrgent`, `name.Contains('x')`, `a == 1 && b == 2`) must open as raw text.
 */
export function isBuilderRepresentable(condition: string | null | undefined): boolean {
  const c = (condition ?? '').trim();
  if (!c) return true;
  if (/&&|\|\|/.test(c)) return false; // a bare value would otherwise swallow `1 && b == 2`
  const p = parseCondition(c);
  return buildCondition(p.variable, p.operator, p.value, p.quoted) === c;
}

/** What a Task's decision picker writes: `<id with - as _>_decisionTaken == '<action>'`. */
export function taskDecisionExpression(taskId: string, action: string): string {
  return buildCondition(`${taskId.replace(/-/g, '_')}_decisionTaken`, '==', action, true);
}

/**
 * The action a Task's decision condition picks, or null when it is anything else (another
 * variable, double quotes, extra spaces, `&&` …): exactly what `taskDecisionExpression` writes,
 * give or take surrounding whitespace, so showing it as a picker never changes it.
 */
export function parseTaskDecision(condition: string, taskId: string): string | null {
  const c = condition.trim();
  const p = parseCondition(c);
  if (!p.quoted || p.operator !== '==') return null;
  return taskDecisionExpression(taskId, p.value) === c ? p.value : null;
}

/**
 * The engine reads a Switch case as a comparison only when it starts with `>= <= != == > <`;
 * anything else is plain text. A lone `=` (`= 100`, `=> 5`, `=< 5`) is a typo that can never match:
 * the operator it should have been, or null when the case is fine.
 */
export function switchCaseOperatorFix(switchCase: string): string | null {
  const c = switchCase.trimStart();
  if (c.startsWith('=>')) return '>=';
  if (c.startsWith('=<')) return '<=';
  return /^=(?!=)/.test(c) ? '==' : null;
}

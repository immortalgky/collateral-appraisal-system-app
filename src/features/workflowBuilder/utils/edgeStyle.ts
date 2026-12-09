/** One place for edge colours so the path stroke and the arrow marker always match. */
export const EDGE_COLORS = {
  forward: '#0D9488', // teal, the app primary
  back: '#94A3B8', // slate — route-backs recede
  exception: '#DC2626',
  timeout: '#D97706',
  issue: '#EF4444',
} as const;

export function edgeColor(type: string | undefined, back: boolean, hasIssues: boolean): string {
  if (hasIssues) return EDGE_COLORS.issue;
  if (back) return EDGE_COLORS.back;
  if (type === 'Exception') return EDGE_COLORS.exception;
  if (type === 'Timeout') return EDGE_COLORS.timeout;
  return EDGE_COLORS.forward;
}

export function edgeDash(type: string | undefined, back: boolean): string | undefined {
  if (back) return '4 4';
  if (type === 'Exception' || type === 'Timeout') return '6 3';
  return undefined;
}

// FontAwesome sprite icon names. Rendered via @shared/components/Icon, which
// resolves to /icons/{style}.svg#{name}.

// Literal class strings — Tailwind JIT needs them verbatim.
export const ACCENT_CLASSES: Record<
  string,
  {
    bg: string;
    gradient: string;
    ring: string;
    border: string;
    text: string;
    dot: string;
    glow: string;
    softRing: string;
    /** Soft background for the type icon chip on a node card. */
    tint: string;
    /** Flat colour for SVG consumers (MiniMap) that cannot read CSS classes. */
    hex: string;
  }
> = {
  primary: {
    bg: 'bg-primary',
    gradient: 'bg-gradient-to-br from-primary to-primary/70',
    ring: 'ring-primary',
    border: 'border-primary',
    text: 'text-(--palette-primary-text)',
    dot: 'bg-primary',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--p)/0.45)]',
    softRing: 'ring-primary/20',
    tint: 'bg-primary/10',
    hex: '#0D9488',
  },
  secondary: {
    bg: 'bg-secondary',
    gradient: 'bg-gradient-to-br from-secondary to-secondary/70',
    ring: 'ring-secondary',
    border: 'border-secondary',
    text: 'text-secondary',
    dot: 'bg-secondary',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--s)/0.45)]',
    softRing: 'ring-secondary/20',
    tint: 'bg-secondary/10',
    hex: '#7C3AED',
  },
  success: {
    bg: 'bg-success',
    gradient: 'bg-gradient-to-br from-success to-success/70',
    ring: 'ring-success',
    border: 'border-success',
    text: 'text-success',
    dot: 'bg-success',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--su)/0.45)]',
    softRing: 'ring-success/20',
    tint: 'bg-success/10',
    hex: '#22C55E',
  },
  warning: {
    bg: 'bg-warning',
    gradient: 'bg-gradient-to-br from-warning to-warning/70',
    ring: 'ring-warning',
    border: 'border-warning',
    text: 'text-warning',
    dot: 'bg-warning',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--wa)/0.45)]',
    softRing: 'ring-warning/20',
    tint: 'bg-warning/10',
    hex: '#F59E0B',
  },
  error: {
    bg: 'bg-error',
    gradient: 'bg-gradient-to-br from-error to-error/70',
    ring: 'ring-error',
    border: 'border-error',
    text: 'text-error',
    dot: 'bg-error',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--er)/0.45)]',
    softRing: 'ring-error/20',
    tint: 'bg-error/10',
    hex: '#EF4444',
  },
  info: {
    bg: 'bg-info',
    gradient: 'bg-gradient-to-br from-info to-info/70',
    ring: 'ring-info',
    border: 'border-info',
    text: 'text-info',
    dot: 'bg-info',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--in)/0.45)]',
    softRing: 'ring-info/20',
    tint: 'bg-info/10',
    hex: '#0284C7',
  },
  neutral: {
    bg: 'bg-neutral',
    gradient: 'bg-gradient-to-br from-neutral to-neutral/70',
    ring: 'ring-neutral',
    border: 'border-neutral',
    text: 'text-neutral',
    dot: 'bg-neutral',
    glow: 'shadow-[0_8px_24px_-6px_hsl(var(--n)/0.45)]',
    softRing: 'ring-neutral/20',
    tint: 'bg-neutral/10',
    hex: '#64748B',
  },
};

export type AccentColor = keyof typeof ACCENT_CLASSES;

export type IconStyle = 'solid' | 'regular' | 'light' | 'duotone' | 'thin' | 'brands';

export interface ActivityVisual {
  iconName: string;
  iconStyle: IconStyle;
  accentColor: AccentColor;
  label: string;
}

const ACTIVITY_VISUALS: Record<string, ActivityVisual> = {
  StartActivity: { iconName: 'play', iconStyle: 'solid', accentColor: 'success', label: 'Start' },
  EndActivity: { iconName: 'circle-stop', iconStyle: 'solid', accentColor: 'error', label: 'End' },
  TaskActivity: { iconName: 'user', iconStyle: 'solid', accentColor: 'primary', label: 'Task' },
  RoutingActivity: {
    iconName: 'code-branch',
    iconStyle: 'solid',
    accentColor: 'info',
    label: 'Routing',
  },
  CompanySelectionActivity: {
    iconName: 'building',
    iconStyle: 'solid',
    accentColor: 'info',
    label: 'Company Selection',
  },
  IfElseActivity: {
    iconName: 'code-fork',
    iconStyle: 'solid',
    accentColor: 'warning',
    label: 'If / Else',
  },
  SwitchActivity: {
    iconName: 'list-check',
    iconStyle: 'solid',
    accentColor: 'warning',
    label: 'Switch',
  },
  ForkActivity: {
    iconName: 'arrows-split-up-and-left',
    iconStyle: 'solid',
    accentColor: 'secondary',
    label: 'Fork',
  },
  JoinActivity: {
    iconName: 'code-merge',
    iconStyle: 'solid',
    accentColor: 'secondary',
    label: 'Join',
  },

  ApprovalActivity: {
    iconName: 'circle-check',
    iconStyle: 'solid',
    accentColor: 'secondary',
    label: 'Approval',
  },
  MeetingActivity: {
    iconName: 'users',
    iconStyle: 'solid',
    accentColor: 'warning',
    label: 'Meeting',
  },
  AwaitSignalActivity: {
    iconName: 'signal-stream',
    iconStyle: 'solid',
    accentColor: 'neutral',
    label: 'Await Signal',
  },
  InternalFollowupSelectionActivity: {
    iconName: 'user-check',
    iconStyle: 'solid',
    accentColor: 'info',
    label: 'Internal Followup',
  },
};

const FALLBACK_VISUAL: ActivityVisual = {
  iconName: 'diagram-project',
  iconStyle: 'solid',
  accentColor: 'neutral',
  label: 'Activity',
};

/** Palette grouping (mock): Control flow / Human task / Routing / Integration. */
export const ACTIVITY_GROUP: Record<
  string,
  'controlFlow' | 'humanTask' | 'routing' | 'integration'
> = {
  StartActivity: 'controlFlow',
  EndActivity: 'controlFlow',
  IfElseActivity: 'controlFlow',
  SwitchActivity: 'controlFlow',
  ForkActivity: 'controlFlow',
  JoinActivity: 'controlFlow',
  TaskActivity: 'humanTask',
  ApprovalActivity: 'humanTask',
  MeetingActivity: 'humanTask',
  RoutingActivity: 'routing',
  CompanySelectionActivity: 'routing',
  InternalFollowupSelectionActivity: 'routing',
  AwaitSignalActivity: 'integration',
  FanOutTaskActivity: 'integration',
};

export function getActivityVisual(type: string): ActivityVisual {
  return ACTIVITY_VISUALS[type] ?? FALLBACK_VISUAL;
}

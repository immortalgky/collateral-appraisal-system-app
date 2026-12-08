import { type DragEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReactFlow } from '@xyflow/react';
import Icon from '@shared/components/Icon';
import { useGetActivityTypes } from '../../api';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { nodeTypes } from '../canvas/nodeTypes';
import { ACCENT_CLASSES, ACTIVITY_GROUP, getActivityVisual } from '../../utils/activityIcons';
import type { ActivityTypeDefinition } from '../../types';

const GROUP_ORDER = ['controlFlow', 'humanTask', 'routing', 'integration'] as const;
// Not real activities a user should add from the palette
const EXCLUDED = new Set(['default', 'RequestSubmission', 'AdminReview']);

function onDragStart(event: DragEvent, type: string) {
  event.dataTransfer.setData('application/workflow-activity-type', type);
  event.dataTransfer.effectAllowed = 'move';
}

/** Backend catalog ∩ node types the canvas can render, grouped as the mock, searchable, click-to-add. */
export function ActivityPalette({ disabled = false }: { disabled?: boolean }) {
  const { t } = useTranslation('workflowBuilder');
  const { data: activityTypes, isLoading } = useGetActivityTypes();
  const [query, setQuery] = useState('');
  const requestActivity = useWorkflowStore(s => s.requestActivity);
  const { screenToFlowPosition } = useReactFlow();

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    // The backend catalog is English only; the locale overrides label + description per type.
    const items = (activityTypes ?? [])
      .filter(at => at.type in nodeTypes && !EXCLUDED.has(at.type))
      .map(at => ({
        ...at,
        name: t(`activityTypes.${at.type}.name`, { defaultValue: at.name }),
        description: t(`activityTypes.${at.type}.description`, { defaultValue: at.description }),
      }))
      .filter(at => !q || `${at.name} ${at.type} ${at.description}`.toLowerCase().includes(q));
    const byGroup = new Map<(typeof GROUP_ORDER)[number], ActivityTypeDefinition[]>();
    for (const at of items) {
      const g = ACTIVITY_GROUP[at.type] ?? 'integration';
      byGroup.set(g, [...(byGroup.get(g) ?? []), at]);
    }
    return GROUP_ORDER.filter(g => byGroup.has(g)).map(g => [g, byGroup.get(g)!] as const);
  }, [activityTypes, query, t]);

  const addAtCentre = (type: string) => {
    if (disabled) return;
    const pane = document.querySelector('.react-flow__pane');
    const rect = pane?.getBoundingClientRect();
    const centre = rect
      ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      : { x: 0, y: 0 };
    // offset so repeated clicks do not stack exactly
    requestActivity(type, {
      x: centre.x - 120 + Math.random() * 40,
      y: centre.y - 60 + Math.random() * 40,
    });
  };

  return (
    <aside
      aria-label={t('palette.title')}
      className="flex h-full w-[220px] shrink-0 flex-col border-r border-base-300 bg-base-100"
    >
      <div className="border-b border-base-300 p-2">
        <input
          type="search"
          className="input input-bordered input-sm w-full"
          placeholder={t('paletteV2.search')}
          aria-label={t('paletteV2.search')}
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        {disabled && (
          <p className="mt-1.5 text-[11px] text-base-content/60">{t('paletteV2.readOnly')}</p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {isLoading ? (
          <div className="flex justify-center p-4">
            <span className="loading loading-spinner loading-sm" />
          </div>
        ) : groups.length === 0 ? (
          <p className="p-2 text-xs text-base-content/60">{t('paletteV2.noMatch')}</p>
        ) : (
          groups.map(([group, items]) => (
            <div key={group} className="mb-3">
              <div className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-base-content/50">
                {t(`paletteV2.groups.${group}`)}
              </div>
              <div className="flex flex-col gap-1">
                {items.map(item => {
                  const visual = getActivityVisual(item.type);
                  const accent = ACCENT_CLASSES[visual.accentColor];
                  return (
                    <button
                      key={item.type}
                      type="button"
                      draggable={!disabled}
                      disabled={disabled}
                      onDragStart={e => onDragStart(e, item.type)}
                      onClick={() => addAtCentre(item.type)}
                      title={item.description}
                      className={`flex items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-2 py-1.5 text-left text-sm ${
                        disabled
                          ? 'cursor-not-allowed opacity-50'
                          : 'cursor-grab hover:border-primary hover:bg-base-200/60 active:cursor-grabbing'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${accent.tint} ${accent.text}`}
                      >
                        <Icon
                          name={visual.iconName}
                          style={visual.iconStyle}
                          className="h-3.5 w-3.5 fill-current"
                        />
                      </span>
                      <span className="truncate">{item.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

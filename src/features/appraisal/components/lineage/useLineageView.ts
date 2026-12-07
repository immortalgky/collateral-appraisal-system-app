import { useCallback, useMemo, useState } from 'react';
import type { LineageModel, TimelineDate } from './lineageModel';
import { visibleNodes, type LineageChipItem, type VisibleLineage } from './visibleNodes';

/** Up to this many children, opening a chip fits the parent with all of them; above it, the parent only. */
const FIT_CHILDREN_UP_TO = 20;

export type LineageMode = 'path' | 'timeline';

/**
 * Where the user asked the camera to go. `seq` makes each request new, so asking for the same node twice
 * moves the camera back to it; anything else that re-renders the canvas leaves the camera where it is.
 */
export interface CameraRequest {
  key: string;
  /** Fit the node together with its children (after a "+N" chip opens) instead of centring on it. */
  withChildren: boolean;
  seq: number;
}

export interface LineageView {
  mode: LineageMode;
  /** The date the timeline orders by; starts at the appraisal date. */
  timelineDate: TimelineDate;
  fullTree: boolean;
  /** The node whose details the panel shows and whose path is the focus path; null shows the selected one. */
  viewingKey: string | null;
  /** Parents whose "+N" chip was clicked. */
  openedKeys: ReadonlySet<string>;
  camera: CameraRequest;
  visible: VisibleLineage;
}

export interface LineageViewActions {
  pick: (key: string) => void;
  openChip: (chip: LineageChipItem) => void;
  reset: () => void;
  setMode: (mode: LineageMode) => void;
  setTimelineDate: (by: TimelineDate) => void;
  setFullTree: (on: boolean) => void;
}

/**
 * Every piece of lineage view state and the actions that change it. Components only render what this returns;
 * the rules themselves live in the pure `visibleNodes`. State starts fresh each time the canvas mounts, so the
 * toggles are not remembered.
 */
export function useLineageView(
  model: LineageModel,
  selectedKey: string,
): [LineageView, LineageViewActions] {
  const [mode, setModeState] = useState<LineageMode>('path');
  const [timelineDate, setTimelineDateState] = useState<TimelineDate>('appraisal');
  const [fullTree, setFullTreeState] = useState(false);
  const [viewingKey, setViewingKey] = useState<string | null>(null);
  const [openedKeys, setOpenedKeys] = useState<ReadonlySet<string>>(new Set());
  // Null until the user moves it, so the first view centres on the selected key as it is when drawn: that key
  // comes from the API once loaded, not from the first render.
  const [moved, setCamera] = useState<CameraRequest | null>(null);
  const camera = useMemo(
    () => moved ?? { key: selectedKey, withChildren: false, seq: 0 },
    [moved, selectedKey],
  );

  const moveCamera = useCallback(
    (key: string, withChildren = false) =>
      setCamera(prev => ({ key, withChildren, seq: (prev?.seq ?? 0) + 1 })),
    [],
  );

  const visible = useMemo(
    () => visibleNodes(model, { selectedKey, viewingKey, openedKeys, fullTree }),
    [model, selectedKey, viewingKey, openedKeys, fullTree],
  );

  // After a change of view the camera returns to what the user is looking at.
  const anchor = viewingKey ?? selectedKey;

  const actions = useMemo<LineageViewActions>(
    () => ({
      // A hidden node picked in the panel or the search opens its own branch: it is on the focus path.
      pick: key => {
        setViewingKey(key);
        moveCamera(key);
      },
      // Shows every child and makes the parent the viewing node, so the panel lists them all.
      openChip: chip => {
        setOpenedKeys(prev => new Set(prev).add(chip.parentKey));
        setViewingKey(chip.parentKey);
        const childCount = model.childrenOf.get(chip.parentKey)?.length ?? 0;
        moveCamera(chip.parentKey, childCount <= FIT_CHILDREN_UP_TO);
      },
      // Folds what the user opened with chips; branches on a path stay, because the rule shows them.
      reset: () => {
        setOpenedKeys(new Set());
        moveCamera(anchor);
      },
      setMode: next => {
        setModeState(next);
        moveCamera(anchor);
      },
      setTimelineDate: by => {
        setTimelineDateState(by);
        moveCamera(anchor);
      },
      setFullTree: on => {
        setFullTreeState(on);
        moveCamera(anchor);
      },
    }),
    [moveCamera, model, anchor],
  );

  return [{ mode, timelineDate, fullTree, viewingKey, openedKeys, camera, visible }, actions];
}

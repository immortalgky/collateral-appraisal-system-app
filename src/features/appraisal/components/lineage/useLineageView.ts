import { useCallback, useMemo, useState } from 'react';
import type { LineageModel, TableSort } from './lineageModel';
import { visibleNodes, type LineageChipItem, type VisibleLineage } from './visibleNodes';

/** Up to this many children, opening a chip brings the parent with all of them into view; above it, fits everything. */
const FIT_CHILDREN_UP_TO = 20;

export type LineageDisplay = 'tree' | 'table';

/**
 * Where the camera should be.
 * - `home`: the first view, top left at a readable zoom, panned only as far as needed to show `reveal`.
 * - `fit`: everything drawn in view.
 * - a node: bring it into view when it is off-screen, with its children if asked; nothing moves otherwise.
 */
export type CameraTarget =
  | { kind: 'home'; reveal: string | null }
  | { kind: 'fit' }
  | { kind: 'node'; key: string; withChildren: boolean };

/**
 * A request for the camera. `seq` makes each request new, so asking for the same node twice moves the camera
 * back to it; anything else that re-renders the canvas leaves the camera where it is.
 */
export interface CameraRequest {
  target: CameraTarget;
  seq: number;
}

export interface LineageView {
  display: LineageDisplay;
  tableSort: TableSort;
  /** What the search box holds: dims the cards that do not match, filters the table rows. */
  query: string;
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
  setDisplay: (display: LineageDisplay) => void;
  setTableSort: (sort: TableSort) => void;
  setQuery: (query: string) => void;
  setFullTree: (on: boolean) => void;
  /** Back to the home view, keeping what the user is looking at in sight. */
  goHome: () => void;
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
  const [display, setDisplayState] = useState<LineageDisplay>('tree');
  const [tableSort, setTableSort] = useState<TableSort>('lineage');
  const [query, setQuery] = useState('');
  const [fullTree, setFullTreeState] = useState(false);
  const [viewingKey, setViewingKey] = useState<string | null>(null);
  const [openedKeys, setOpenedKeys] = useState<ReadonlySet<string>>(new Set());
  // Null until the user moves it: the first view is home, showing the selected appraisal.
  const [moved, setCamera] = useState<CameraRequest | null>(null);
  const camera = useMemo<CameraRequest>(
    () => moved ?? { target: { kind: 'home', reveal: selectedKey }, seq: 0 },
    [moved, selectedKey],
  );

  const moveCamera = useCallback(
    (target: CameraTarget) => setCamera(prev => ({ target, seq: (prev?.seq ?? 0) + 1 })),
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
      // A hidden node picked in the panel or the table opens its own branch: it is on the focus path.
      pick: key => {
        // The selected appraisal is what the panel shows by default, so picking it clears the viewing mark.
        setViewingKey(key === selectedKey ? null : key);
        moveCamera({ kind: 'node', key, withChildren: false });
      },
      // Shows every child and makes the parent the viewing node, so the panel lists them all.
      openChip: chip => {
        setOpenedKeys(prev => new Set(prev).add(chip.parentKey));
        // Like `pick`: the selected appraisal is the panel's default, so it carries no viewing mark.
        setViewingKey(chip.parentKey === selectedKey ? null : chip.parentKey);
        const childCount = model.childrenOf.get(chip.parentKey)?.length ?? 0;
        moveCamera(
          childCount <= FIT_CHILDREN_UP_TO
            ? { kind: 'node', key: chip.parentKey, withChildren: true }
            : { kind: 'fit' },
        );
      },
      // Back from the table the canvas mounts anew: home again, with what the user was looking at in view.
      setDisplay: next => {
        setDisplayState(next);
        moveCamera({ kind: 'home', reveal: anchor });
      },
      setTableSort,
      setQuery,
      goHome: () => moveCamera({ kind: 'home', reveal: anchor }),
      // Many more cards appear: fit them all. Turning it off goes home, with what the user was viewing in sight.
      setFullTree: on => {
        setFullTreeState(on);
        // "Hide appraisals off the path" also folds the chips the user opened.
        if (!on) setOpenedKeys(new Set());
        moveCamera(on ? { kind: 'fit' } : { kind: 'home', reveal: anchor });
      },
    }),
    [moveCamera, model, anchor, selectedKey],
  );

  return [
    { display, tableSort, query, fullTree, viewingKey, openedKeys, camera, visible },
    actions,
  ];
}

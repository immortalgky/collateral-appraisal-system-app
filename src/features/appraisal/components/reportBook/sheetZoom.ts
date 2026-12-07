// The zoom of a page sheet (the system-section preview, the editor's A4 sheet): the steps, the
// remembered choice and the keyboard shortcuts. `ZoomControl` draws the buttons for it.
import { type KeyboardEvent, useCallback, useState } from 'react';

/** The zoom levels, in percent. */
export const ZOOM_STEPS = [50, 67, 75, 90, 100, 110, 125, 150, 175, 200] as const;

/** `'fit'` follows the width of the pane (the sheet is never drawn larger than itself then); a number is a percent. */
export type Zoom = 'fit' | number;

const STORAGE_KEY = 'cas.sheetZoom';

const read = (): Zoom => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const n = Number(raw);
    return raw && (ZOOM_STEPS as readonly number[]).includes(n) ? n : 'fit';
  } catch {
    return 'fit'; // storage blocked: the zoom is just not remembered
  }
};

const write = (zoom: Zoom) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(zoom));
  } catch {
    // not remembered
  }
};

/** The next step above or below `percent` (an exact step steps from itself; fit steps from the fit percent). */
export const stepZoom = (percent: number, direction: 1 | -1): number => {
  const steps = ZOOM_STEPS as readonly number[];
  const next =
    direction === 1
      ? steps.find(s => s > percent + 0.5)
      : [...steps].reverse().find(s => s < percent - 0.5);
  return next ?? (direction === 1 ? steps[steps.length - 1] : steps[0]);
};

export interface SheetZoom {
  zoom: Zoom;
  /** The scale to draw the sheet at, given the scale that makes it fit the pane's width. */
  scaleOf: (fitScale: number) => number;
  /** The percent to show: the zoom, or what "fit" comes to. */
  percentOf: (fitScale: number) => number;
  zoomIn: (fitScale: number) => void;
  zoomOut: (fitScale: number) => void;
  fit: () => void;
  /** Ctrl/Cmd + `=` `-` `0` on the pane: attach to the element that holds the sheet. */
  onKeyDown: (fitScale: number) => (event: KeyboardEvent) => void;
}

/**
 * The zoom of a page sheet: remembered in this browser (localStorage, if it lets us), "fit" by
 * default. Share one between the control and the sheet it zooms.
 */
export const useSheetZoom = (): SheetZoom => {
  const [zoom, setZoomState] = useState<Zoom>(read);
  const set = useCallback((next: Zoom) => {
    setZoomState(next);
    write(next);
  }, []);
  const percentOf = (fitScale: number) => (zoom === 'fit' ? Math.round(fitScale * 100) : zoom);
  const zoomIn = (fitScale: number) => set(stepZoom(percentOf(fitScale), 1));
  const zoomOut = (fitScale: number) => set(stepZoom(percentOf(fitScale), -1));
  return {
    zoom,
    scaleOf: fitScale => (zoom === 'fit' ? fitScale : zoom / 100),
    percentOf,
    zoomIn,
    zoomOut,
    fit: () => set('fit'),
    onKeyDown: fitScale => event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.key === '=' || event.key === '+') zoomIn(fitScale);
      else if (event.key === '-' || event.key === '_') zoomOut(fitScale);
      else if (event.key === '0') set('fit');
      else return;
      event.preventDefault(); // not the browser's own page zoom
    },
  };
};

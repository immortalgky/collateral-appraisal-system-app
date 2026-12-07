import { useLayoutEffect, useState } from 'react';

/**
 * The width of an element, kept current. Returns a callback ref to attach and the width, which is
 * `undefined` until something is measured (also in a layout-less test), so callers treat it as "wide".
 * It is the element's own width, not the viewport's: the app's side panel changes what is left.
 */
export const useElementWidth = (): [(el: HTMLElement | null) => void, number | undefined] => {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => setWidth(el.clientWidth || undefined);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, width];
};

/**
 * A boolean that follows `auto` until the user flips it; the flip holds until `auto` changes
 * (the container crossed a threshold), then the automatic value takes over again.
 */
export const useAutoToggle = (auto: boolean): [boolean, () => void] => {
  const [choice, setChoice] = useState<{ auto: boolean; value: boolean } | null>(null);
  // Crossed the threshold: forget the flip (adjusting state while rendering is React's own pattern for this).
  if (choice && choice.auto !== auto) setChoice(null);
  const current = choice && choice.auto === auto ? choice.value : auto;
  return [current, () => setChoice({ auto, value: !current })];
};

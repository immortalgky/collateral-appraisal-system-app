import { useSyncExternalStore } from 'react';

const read = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 14;

// The root size moves with the viewport step (a media query, so a resize) and with the user's density, which
// ThemeProvider writes to the root element's style.
function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style', 'class'],
  });
  return () => {
    window.removeEventListener('resize', onChange);
    observer.disconnect();
  };
}

/** The root font size in px, read from the computed style and re-read when the step or density changes. */
export function useRootFontSize(): number {
  return useSyncExternalStore(subscribe, read, () => 14);
}

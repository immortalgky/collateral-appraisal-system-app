import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCardIsWide } from './usePaneLayout';

describe('useCardIsWide hysteresis', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps its layout inside the deadband so a scrollbar appearing cannot flip it', () => {
    let fire: (width: number) => void = () => {};
    class FakeObserver {
      constructor(cb: (e: unknown[]) => void) {
        fire = w => cb([{ contentRect: { width: w } }]);
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);

    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 900 });
    const { result } = renderHook(() => {
      const hook = useCardIsWide();
      (hook[0] as { current: HTMLDivElement | null }).current = el;
      return hook;
    });

    const at = (w: number) => act(() => fire(w));
    // the ref is assigned during render, before the effect runs, so the observer is attached
    expect(result.current[1]).toBe(true);
    at(880);
    expect(result.current[1]).toBe(true);
    at(860);
    expect(result.current[1]).toBe(false);
    at(890);
    expect(result.current[1]).toBe(false);
    at(900);
    expect(result.current[1]).toBe(true);
  });

  it('opens narrow when it first measures inside the deadband', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 880 });
    const { result } = renderHook(() => {
      const hook = useCardIsWide();
      (hook[0] as { current: HTMLDivElement | null }).current = el;
      return hook;
    });
    expect(result.current[1]).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { act, fireEvent, render, renderHook, screen } from '@/test/test-utils';
import ZoomControl from './ZoomControl';
import { ZOOM_STEPS, stepZoom, useSheetZoom } from './sheetZoom';

beforeEach(() => localStorage.clear());

const Harness = ({ fitScale = 0.8 }: { fitScale?: number }) => {
  const zoom = useSheetZoom();
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a stand-in for the pane
    <div
      role="group"
      aria-label="pane"
      tabIndex={-1}
      data-testid="pane"
      onKeyDown={zoom.onKeyDown(fitScale)}
    >
      <ZoomControl state={zoom} fitScale={fitScale} />
      <span data-testid="scale">{zoom.scaleOf(fitScale)}</span>
    </div>
  );
};

describe('stepZoom', () => {
  it('goes to the next step up or down, and stops at the ends', () => {
    expect(ZOOM_STEPS).toEqual([50, 67, 75, 90, 100, 110, 125, 150, 175, 200]);
    expect(stepZoom(100, 1)).toBe(110);
    expect(stepZoom(100, -1)).toBe(90);
    expect(stepZoom(200, 1)).toBe(200);
    expect(stepZoom(50, -1)).toBe(50);
  });

  it('steps from a fit that is between two steps: up to the next one above, down to the next below', () => {
    expect(stepZoom(82, 1)).toBe(90);
    expect(stepZoom(82, -1)).toBe(75);
  });
});

describe('ZoomControl', () => {
  it('starts on "fit width" and shows what that comes to', () => {
    render(<Harness fitScale={0.8} />);
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fit width' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('scale')).toHaveTextContent('0.8');
  });

  it('zooms in and out by the steps, from the fit percent first', async () => {
    const { user } = render(<Harness fitScale={0.8} />);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('90%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fit width' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('scale')).toHaveTextContent('0.9');
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(screen.getByText('67%')).toBeInTheDocument();
  });

  it('"Fit width" goes back to following the pane', async () => {
    const { user } = render(<Harness fitScale={0.8} />);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(screen.getByRole('button', { name: 'Fit width' }));
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fit width' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('disables the ends: no zooming out of 50% or into 200%', async () => {
    const { unmount } = render(<Harness fitScale={0.5} />);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    unmount();
    localStorage.setItem('cas.sheetZoom', '200');
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
  });

  it('remembers the choice for next time, and a fit is remembered as fit', async () => {
    const { user, unmount } = render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(localStorage.getItem('cas.sheetZoom')).toBe('90');
    unmount();
    const again = render(<Harness />);
    expect(screen.getByText('90%')).toBeInTheDocument();
    await again.user.click(screen.getByRole('button', { name: 'Fit width' }));
    expect(localStorage.getItem('cas.sheetZoom')).toBe('fit');
  });

  it('ignores a stored value that is not a step, and a storage that throws', () => {
    localStorage.setItem('cas.sheetZoom', '123');
    const { unmount } = render(<Harness />);
    expect(screen.getByText('80%')).toBeInTheDocument(); // fit
    unmount();
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useSheetZoom());
    expect(result.current.zoom).toBe('fit');
    expect(() => act(() => result.current.zoomIn(0.8))).not.toThrow();
    expect(result.current.zoom).toBe(90); // it still works for this visit
    getItem.mockRestore();
    setItem.mockRestore();
  });

  it('Ctrl/Cmd + = and - step, Ctrl/Cmd + 0 fits; a plain key does nothing, and the browser’s zoom is stopped', () => {
    render(<Harness fitScale={0.8} />);
    const pane = screen.getByTestId('pane');
    expect(fireEvent.keyDown(pane, { key: '=', ctrlKey: true })).toBe(false); // preventDefault
    expect(screen.getByText('90%')).toBeInTheDocument();
    fireEvent.keyDown(pane, { key: '+', metaKey: true });
    expect(screen.getByText('100%')).toBeInTheDocument();
    fireEvent.keyDown(pane, { key: '-', ctrlKey: true });
    expect(screen.getByText('90%')).toBeInTheDocument();
    fireEvent.keyDown(pane, { key: '0', ctrlKey: true });
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fit width' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(fireEvent.keyDown(pane, { key: '=' })).toBe(true); // no modifier: left alone
    expect(screen.getByText('80%')).toBeInTheDocument();
  });
});

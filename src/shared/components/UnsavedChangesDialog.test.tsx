import { describe, expect, it } from 'vitest';
import '@/i18n';
import { createMemoryRouter, RouterProvider, useNavigate, useSearchParams } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UnsavedChangesDialog from './UnsavedChangesDialog';

function Page({ pathnameOnly }: { pathnameOnly: boolean }) {
  const [, setParams] = useSearchParams();
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => setParams({ tab: 'x' })}>same page</button>
      <button onClick={() => navigate('/other')}>leave</button>
      <UnsavedChangesDialog blocker={{ when: true, skipRef: { current: false }, pathnameOnly }} />
    </>
  );
}

const renderPage = (pathnameOnly: boolean) => {
  const router = createMemoryRouter([
    { path: '/', element: <Page pathnameOnly={pathnameOnly} /> },
    { path: '/other', element: <div>other page</div> },
  ]);
  return { router, user: userEvent.setup(), ...render(<RouterProvider router={router} />) };
};

describe('UnsavedChangesDialog', () => {
  it('pathnameOnly: a search-param change goes through, a page leave is blocked', async () => {
    const { router, user } = renderPage(true);
    await user.click(screen.getByText('same page'));
    expect(router.state.location.search).toBe('?tab=x');
    expect(screen.queryByText('Unsaved Changes')).toBeNull();

    await user.click(screen.getByText('leave'));
    expect(await screen.findByText('Unsaved Changes')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    await user.click(screen.getByText('Leave', { selector: 'button' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/other'));
  });

  it('by default every navigation is blocked, as on the other pages', async () => {
    const { router, user } = renderPage(false);
    await user.click(screen.getByText('same page'));
    expect(await screen.findByText('Unsaved Changes')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });
});

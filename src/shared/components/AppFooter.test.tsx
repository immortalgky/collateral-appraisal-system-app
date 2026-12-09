import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import AppFooter from './AppFooter';

const SHA = 'cd9e5df0123456789012345678901234567890ab';

const stubWeb = () => {
  vi.stubEnv('VITE_APP_VERSION', 'v6.3.0');
  vi.stubEnv('VITE_GIT_SHA', SHA);
};
const answerWith = (releaseId: string) =>
  server.use(http.get('*/api/version', () => HttpResponse.json({ version: '1', releaseId })));

afterEach(() => vi.unstubAllEnvs());

describe('AppFooter', () => {
  it('shows the web label and sha, then the api sha when the labels match', async () => {
    stubWeb();
    answerWith('v6.3.0+5d38beb7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    render(<AppFooter />);
    expect(screen.getByText('v6.3.0 · web cd9e5df')).toBeTruthy();
    const line = await screen.findByText('v6.3.0 · web cd9e5df · api 5d38beb');
    // the version never gives way to the copyright when the row is tight
    expect(line.className).toContain('shrink-0');
    expect(line.className).not.toContain('truncate');
  });

  it('names the api label when it differs from the web label', async () => {
    stubWeb();
    answerWith('v6.2.0+5d38beb7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    render(<AppFooter />);
    expect(await screen.findByText('v6.3.0 · web cd9e5df · api v6.2.0 5d38beb')).toBeTruthy();
  });

  it('omits the api part when the request fails', async () => {
    stubWeb();
    let asked = false;
    server.use(
      http.get('*/api/version', () => {
        asked = true;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    render(<AppFooter />);
    await vi.waitFor(() => expect(asked).toBe(true));
    expect(screen.getByText('v6.3.0 · web cd9e5df')).toBeTruthy();
  });

  it('shows the copyright with the current year', () => {
    stubWeb();
    answerWith('unknown');
    render(<AppFooter />);
    expect(
      screen.getByText(`© ${new Date().getFullYear()} Land and Houses Bank Public Company Limited`),
    ).toBeTruthy();
  });

  it('falls back to dev with no web sha in local dev', () => {
    vi.stubEnv('VITE_APP_VERSION', '');
    vi.stubEnv('VITE_GIT_SHA', '');
    answerWith('unknown');
    render(<AppFooter />);
    expect(screen.getByText('dev')).toBeTruthy();
  });
});

/**
 * Unit tests for the History Search (Pin) feature.
 *
 * Scenarios:
 * 1. Renders search panel and map view in standalone mode
 * 2. Green pin checkbox shown for internal users
 * 3. Green pin checkbox hidden for external users (isExternal = true)
 * 4. Embedded mode fires search on mount
 * 5. Clicking a pin in the results list opens PinDetailDrawer
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import type { HistorySearchResult } from './types';

// ─── Module mocks ─────────────────────────────────────────────────────────────

// Hoist mock factory so we can control role/company inside each test.
// External users are detected by companyId (mirrors ICurrentUserService.IsExternal).
let mockRoles: string[] = ['IntAppraisalStaff'];
let mockCompanyId: string | undefined = undefined;

vi.mock('@features/auth/store', () => ({
  useAuthStore: (
    selector: (s: {
      user: { roles: string[]; permissions: string[]; companyId?: string };
    }) => unknown,
  ) => selector({ user: { roles: mockRoles, permissions: [], companyId: mockCompanyId } }),
}));

// MapView — Google Maps unavailable in happy-dom
vi.mock('./components/MapView', () => ({
  MapView: () => <div data-testid="map-view" />,
}));

// i18next — return the key itself so assertions on text work without real translations
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, _opts?: Record<string, unknown>) => key,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
  initReactI18next: { type: '3rdParty', init: vi.fn() },
}));

// ─── Mock data ────────────────────────────────────────────────────────────────

const mockMcPin = {
  marketComparableId: 'mc-001',
  lat: 13.76,
  lon: 100.51,
  propertyType: 'Land',
  surveyName: 'Survey Alpha',
  infoDateTime: '2024-03-01T00:00:00Z',
  offerPrice: 3000000,
  salePrice: 2800000,
  distanceKm: 1.2,
  appraisalNumber: 'RPT-2024-009',
  customerName: 'Mube Yamashita',
  appraisalDate: '2024-04-20T00:00:00Z',
};

const mockResult: HistorySearchResult = {
  appraisals: {
    items: [
      {
        appraisalId: 'ap-001',
        appraisalNumber: 'RPT-2024-001',
        lat: 13.75,
        lon: 100.5,
        propertyType: 'LB',
        buildingType: 'Single House',
        appraisedValue: 5000000,
        appraisedDate: '2024-01-15T00:00:00Z',
        distanceKm: 0.5,
        province: 'Bangkok',
        district: 'Pathum Wan',
        subDistrict: 'Lumphini',
        customerName: 'John Doe',
      },
    ],
    count: 1,
    pageNumber: 0,
    pageSize: 50,
  },
  marketComparables: {
    items: [mockMcPin],
    count: 1,
    pageNumber: 0,
    pageSize: 50,
  },
};

const API_URL = '*/api';

function setupHistorySearchHandler(result: HistorySearchResult = mockResult) {
  server.use(http.post(`${API_URL}/history-search`, async () => HttpResponse.json(result)));
}

// ─── Lazy import to defer until after vi.mock hoisting ────────────────────────

// We import the component lazily in tests so the vi.mock is in place first
async function getComponent() {
  const { HistorySearchMap } = await import('./HistorySearchMap');
  return HistorySearchMap;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('HistorySearchMap', () => {
  beforeEach(() => {
    mockRoles = ['IntAppraisalStaff']; // reset to internal user
    mockCompanyId = undefined; // internal (no company)
    setupHistorySearchHandler();
  });

  it('renders search panel and map view in standalone mode', async () => {
    const HistorySearchMap = await getComponent();
    render(<HistorySearchMap mode="standalone" />);

    expect(screen.getByTestId('search-panel')).toBeInTheDocument();
    expect(screen.getByTestId('map-view')).toBeInTheDocument();
  });

  it('shows green pin checkbox for internal users', async () => {
    mockRoles = ['IntAppraisalStaff'];
    const user = userEvent.setup();
    const HistorySearchMap = await getComponent();
    render(<HistorySearchMap mode="standalone" />);

    // Pin-layer filters live in a popover toggled from the map overlay.
    await user.click(screen.getByTitle('pinFilter.title'));
    expect(screen.getByTestId('filter-collateral')).toBeInTheDocument();
  });

  it('hides green pin checkbox for external users', async () => {
    mockRoles = ['ExtAdmin'];
    mockCompanyId = 'company-1'; // external user → has a companyId
    const user = userEvent.setup();
    const HistorySearchMap = await getComponent();
    render(<HistorySearchMap mode="standalone" />);

    await user.click(screen.getByTitle('pinFilter.title'));
    expect(screen.queryByTestId('filter-collateral')).not.toBeInTheDocument();
    // Market comparable filter always shown
    expect(screen.getByTestId('filter-mc')).toBeInTheDocument();
  });

  it('fires search when the panel is opened in embedded mode', async () => {
    // Embedded mode prefills the criteria but the panel auto-fires (autoSearch)
    // when it mounts — i.e. when the user opens the search popover.
    let searchFired = false;
    server.use(
      http.post(`${API_URL}/history-search`, async () => {
        searchFired = true;
        return HttpResponse.json(mockResult);
      }),
    );

    const user = userEvent.setup();
    const HistorySearchMap = await getComponent();
    render(
      <HistorySearchMap
        mode="embedded"
        initialCenter={{ lat: 13.7563, lon: 100.5018 }}
        initialRadiusKm={1}
        initialPeriod="Past3y"
      />,
    );

    await user.click(screen.getByTitle('searchPanel.title'));
    await waitFor(() => {
      expect(searchFired).toBe(true);
    });
  });

  it('closes the search panel and shows results on an explicit submit in embedded mode', async () => {
    let searches = 0;
    server.use(
      http.post(`${API_URL}/history-search`, async () => {
        searches += 1;
        return HttpResponse.json(mockResult);
      }),
    );
    const user = userEvent.setup();
    const HistorySearchMap = await getComponent();
    render(<HistorySearchMap mode="embedded" initialCenter={{ lat: 13.7563, lon: 100.5018 }} />);

    // Opening the panel auto-searches once and keeps the panel open.
    await user.click(screen.getByTitle('searchPanel.title'));
    await waitFor(() => expect(searches).toBe(1));
    // Let the auto-search settle (the submit button stops loading) before asserting.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'searchPanel.search' })).toBeEnabled(),
    );
    expect(screen.getByTestId('search-panel')).toBeInTheDocument();
    expect(screen.queryByText('RPT-2024-009')).not.toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'searchPanel.search' }));
    await waitFor(() => expect(searches).toBe(2));

    // No manual switch to the results list: the submit itself shows them.
    expect(await screen.findByText('RPT-2024-009')).toBeInTheDocument();
    expect(screen.queryByTestId('search-panel')).not.toBeInTheDocument();
  });

  it('opens PinDetailDrawer when a result list item is clicked', async () => {
    const user = userEvent.setup();
    const HistorySearchMap = await getComponent();

    render(<HistorySearchMap mode="embedded" initialCenter={{ lat: 13.7563, lon: 100.5018 }} />);

    // Open the search panel so the embedded auto-search fires and results load.
    await user.click(screen.getByTitle('searchPanel.title'));

    // Search and the results list are exclusive: embedded mode keeps the search
    // panel open after its auto-search, so switch to the results list.
    await user.click(await screen.findByTitle('resultsList.title'));

    // Wait for the MC result row to appear (report-no column shows its
    // appraisalNumber; the survey name surfaces in the detail drawer).
    await waitFor(() => {
      expect(screen.getByText('RPT-2024-009')).toBeInTheDocument();
    });

    // Click the MC result row
    await user.click(screen.getByText('RPT-2024-009'));

    // Drawer should appear with the correct content
    await waitFor(() => {
      expect(screen.getByTestId('pin-detail-drawer')).toBeInTheDocument();
    });

    expect(screen.getByTestId('pin-detail-drawer')).toHaveTextContent('Survey Alpha');
  });
});

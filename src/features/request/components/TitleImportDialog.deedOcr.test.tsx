import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { http, HttpResponse } from 'msw';
import toast from 'react-hot-toast';
import { act, render, screen, waitFor, within } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import axios from '@shared/api/axiosInstance';
import { TransferStalledError } from '@shared/api/blobTransfer';
import { useParameterStore } from '@/shared/store';
import type { DeedOcrPreview } from '../api/titleImport';
import { TitleImportDialog } from './TitleImportDialog';

// Fabricated values only — nothing here is read from a real deed.
const CROP = 'data:image/jpeg;base64,AAAA';

const response: DeedOcrPreview = {
  deeds: [
    {
      source: { fileName: 'deed-a.pdf', pageNumber: 1 },
      fields: {
        titleNumber: { value: '100001', status: 'CrossChecked', crop: CROP },
        bookNumber: { value: '12', status: 'Read', crop: CROP },
        pageNumber: { value: '34', status: 'Read', crop: CROP },
        rawang: { value: '5136 II 1234', status: 'Read', crop: CROP },
        landParcelNumber: { value: '77', status: 'Read', crop: CROP },
        surveyNumber: { value: null, status: 'NotFound', crop: null },
        areaRai: { value: '1', status: 'Read', crop: CROP },
        areaNgan: { value: '2', status: 'Read', crop: CROP },
        areaSquareWa: { value: '30.5', status: 'Uncertain', crop: CROP },
        ownerName: { value: 'Somchai Testcase', status: 'Uncertain', crop: CROP },
      },
      titleAddress: {
        subDistrict: '100101',
        district: '1001',
        province: '10',
        postcode: '10000',
        subDistrictName: 'Testsub',
        districtName: 'Testdistrict',
        provinceName: 'Testprovince',
        status: 'Resolved',
      },
    },
    {
      source: { fileName: 'deed-b.pdf', pageNumber: 3 },
      fields: {
        // The places that carry the deed number disagree: no value, two candidates to pick from.
        titleNumber: {
          value: null,
          status: 'Uncertain',
          crop: null,
          candidates: [
            { value: '100002', crop: CROP, source: 'Margin' },
            { value: '100003', crop: null, source: 'Box' },
          ],
        },
      },
      titleAddress: null,
    },
  ],
  skippedPages: [
    { fileName: 'deed-a.pdf', pageNumber: 2, reason: 'DeedBack' },
    { fileName: 'deed-b.pdf', pageNumber: 4, reason: 'DeedBackUsed' },
  ],
};

const param = (code: string, description: string) => ({
  parId: Number(code),
  group: 'CollateralType',
  country: 'TH',
  language: 'en',
  code,
  description,
  isActive: true,
  seqNo: Number(code),
});

const open = (allowed?: ReadonlySet<string> | null) => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <TitleImportDialog
      mode="deed"
      isOpen
      onClose={onClose}
      onConfirm={onConfirm}
      allowed={allowed}
    />,
  );
  return { ...view, onConfirm, onClose };
};

describe('TitleImportDialog: read from deed images', () => {
  beforeEach(() => {
    useParameterStore
      .getState()
      .setParameters([
        param('01', 'Land'),
        param('02', 'Land and building'),
        param('08', 'Condominium'),
      ] as never);
  });
  afterEach(() => {
    useParameterStore.getState().setParameters([]);
    vi.restoreAllMocks();
  });

  it('words a skipped duplicate deed, not the raw reason key', async () => {
    server.use(
      http.post('*/requests/titles/ocr-preview', () =>
        HttpResponse.json({
          deeds: [response.deeds[0]],
          skippedPages: [{ fileName: 'deed-a.pdf', pageNumber: 2, reason: 'DuplicateDeed' }],
        }),
      ),
    );
    const { user } = open();
    await user.upload(
      screen.getByTestId('deed-file-input'),
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    );

    expect(
      await screen.findByText(/deed-a\.pdf · page 2 — Duplicate of a deed already read/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/DuplicateDeed/)).not.toBeInTheDocument();
  });

  it('opens straight into the reader in deed mode, and has no OCR tab in the Excel dialog', () => {
    const first = open();
    expect(screen.getByText('Read documents with OCR')).toBeInTheDocument();
    expect(screen.getByTestId('deed-file-input')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upload Excel file' })).not.toBeInTheDocument();
    first.unmount();

    render(<TitleImportDialog isOpen onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Upload Excel file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paste from Excel' })).toBeInTheDocument();
    expect(screen.queryByTestId('deed-file-input')).not.toBeInTheDocument();
    expect(screen.queryByText('Read documents with OCR')).not.toBeInTheDocument();
  });

  it('uploads, shows a card per deed, keeps edits and the chosen type, and leaves DOPA empty', async () => {
    let sentNames: string[] = [];
    server.use(
      http.post('*/requests/titles/ocr-preview', async ({ request }) => {
        const form = await request.formData();
        sentNames = form.getAll('files').map(f => (f as File).name);
        return HttpResponse.json(response);
      }),
    );
    const { user, onConfirm, onClose } = open();

    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
      new File(['y'], 'deed-b.pdf', { type: 'application/pdf' }),
    ]);

    // One card per deed, labelled with its source; the skipped back page is listed with its reason.
    expect(await screen.findByText('deed-a.pdf · page 1')).toBeInTheDocument();
    expect(screen.getByText('deed-b.pdf · page 3')).toBeInTheDocument();
    expect(sentNames).toEqual(['deed-a.pdf', 'deed-b.pdf']);
    expect(screen.getByText(/deed-a\.pdf · page 2 — Back of a deed/)).toBeInTheDocument();
    // One hint for the whole result; no field carries its own warning, whatever its status.
    expect(screen.getByRole('note')).toHaveTextContent(/read by OCR and may be wrong/);
    expect(screen.queryByText('Check / fill in')).not.toBeInTheDocument();
    expect(screen.queryByText(/A suggestion only/)).not.toBeInTheDocument();
    // The cross-checked title number keeps its tick.
    expect(screen.getAllByText('Two places on the deed agree').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0);

    // A back page that confirmed a deed number is listed apart from the real skips.
    expect(screen.getByText('Back pages used (1)')).toBeInTheDocument();
    expect(screen.getByText('Skipped pages (1)')).toBeInTheDocument();
    expect(
      screen.getByText(/deed-b\.pdf · page 4 — Back of deed — used to confirm the title number/),
    ).toBeInTheDocument();

    // The second deed's number is disputed: pick a candidate.
    const secondCard = screen.getByText('deed-b.pdf · page 3').closest('section')!;
    expect(within(secondCard).getByText('Right margin')).toBeInTheDocument();
    await user.click(within(secondCard).getByRole('button', { name: '100003 (Top-right box)' }));
    expect(within(secondCard).getByLabelText('Title Number')).toHaveValue('100003');

    // Uncertain (sq.wa, owner) and NotFound (survey number) fields look like any other: no warning.
    const firstCard = screen.getByText('deed-a.pdf · page 1').closest('section')!;
    expect(within(firstCard).queryByText('Check / fill in')).not.toBeInTheDocument();
    expect(within(firstCard).getByLabelText('Owner')).toHaveValue('Somchai Testcase');
    expect(within(firstCard).getByLabelText('Survey Number')).toHaveValue('');

    // Edit a field on the first card.
    const [firstTitleNumber] = screen.getAllByLabelText('Title Number');
    await user.clear(firstTitleNumber);
    await user.type(firstTitleNumber, '100009');

    // Land is preselected; switch to Land and building for every deed.
    await user.click(screen.getByRole('button', { name: /01 - Land/ }));
    await user.click(await screen.findByRole('option', { name: /02 - Land and building/ }));

    await user.click(screen.getByRole('button', { name: 'Add 2 deeds' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    const rows = onConfirm.mock.calls[0][0];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      sheet: 'deed-a.pdf',
      rowNumber: 1,
      incomplete: true,
      subDistrictName: 'Testsub',
      dopaSubDistrictName: null,
      dopaDistrictName: null,
      dopaProvinceName: null,
      title: {
        collateralType: '02',
        titleType: 'DEED',
        titleNumber: '100009',
        bookNumber: '12',
        rawang: '5136 II 1234',
        surveyNumber: '',
        areaRai: 1,
        areaNgan: 2,
        areaSquareWa: 30.5,
        ownerName: 'Somchai Testcase',
        titleAddress: { subDistrict: '100101', district: '1001', province: '10' },
      },
    });
    expect(rows[0].title.dopaAddress).toBeUndefined();
    // The second deed had no address and mostly no fields: everything stays blank, type still applied.
    expect(rows[1].title).toMatchObject({
      collateralType: '02',
      titleNumber: '100003',
      areaRai: null,
      titleAddress: {},
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('enlarges a field crop under its row on click and collapses it on a second click', async () => {
    server.use(http.post('*/requests/titles/ocr-preview', () => HttpResponse.json(response)));
    const { user } = open();

    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    ]);
    const card = (await screen.findByText('deed-a.pdf · page 1')).closest('section')!;
    const alt = 'Title Number as printed on the deed';
    const enlarge = within(card).getByRole('button', {
      name: /Click to enlarge image \(Title Number\)/,
    });
    expect(enlarge).toHaveAttribute('aria-expanded', 'false');
    expect(within(card).getAllByAltText(alt)).toHaveLength(1);

    await user.click(enlarge);
    expect(enlarge).toHaveAttribute('aria-expanded', 'true');
    expect(within(card).getAllByAltText(alt)).toHaveLength(2);
    // The input stays editable while the large view is open.
    expect(within(card).getByLabelText('Title Number')).toBeEnabled();

    await user.click(enlarge);
    expect(enlarge).toHaveAttribute('aria-expanded', 'false');
    expect(within(card).getAllByAltText(alt)).toHaveLength(1);
  });

  it('shows one OCR hint above the cards, with no per-field warning, and a tick only for cross-checked fields', async () => {
    server.use(http.post('*/requests/titles/ocr-preview', () => HttpResponse.json(response)));
    const { user } = open();

    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    ]);
    const card = (await screen.findByText('deed-a.pdf · page 1')).closest('section')!;

    expect(screen.getAllByRole('note')).toHaveLength(1);
    expect(within(card).queryByText('Check / fill in')).not.toBeInTheDocument();
    // Only the title number is cross-checked; the Uncertain owner and sq.wa carry nothing.
    expect(within(card).getAllByText('Two places on the deed agree')).toHaveLength(1);
    expect(within(card).getByLabelText('Owner')).toHaveValue('Somchai Testcase');

    // With no card left there is nothing to caution about.
    await user.click(
      screen.getByRole('button', { name: /Remove this deed \(deed-a\.pdf · page 1\)/ }),
    );
    expect(screen.getByRole('note')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Remove this deed \(deed-b\.pdf · page 3\)/ }),
    );
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('carries each deed’s source file and pages into its row, for attaching to the title', async () => {
    server.use(
      http.post('*/requests/titles/ocr-preview', () =>
        HttpResponse.json({
          deeds: [
            { ...response.deeds[0], pages: [3, 4] },
            // No pages from the reader: nothing to attach
            { ...response.deeds[1], source: { fileName: 'deed-a.pdf', pageNumber: 9 } },
          ],
          skippedPages: [],
        }),
      ),
    );
    const { user, onConfirm } = open();
    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    ]);
    await screen.findByText('deed-a.pdf · page 1');
    await user.click(screen.getByRole('button', { name: 'Add 2 deeds' }));

    const [withPages, withoutPages] = onConfirm.mock.calls[0][0];
    expect(withPages.attachment.pages).toEqual([3, 4]);
    expect(withPages.attachment.file.name).toBe('deed-a.pdf');
    expect(withoutPages.attachment).toBeUndefined();
  });

  it('attaches nothing when two uploaded files share the deed’s file name', async () => {
    server.use(
      http.post('*/requests/titles/ocr-preview', () =>
        HttpResponse.json({
          deeds: [{ ...response.deeds[0], pages: [1] }],
          skippedPages: [],
        }),
      ),
    );
    const { user, onConfirm } = open();
    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
      new File(['y'], 'deed-a.pdf', { type: 'application/pdf' }),
    ]);
    await screen.findByText('deed-a.pdf · page 1');
    await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));

    expect(onConfirm.mock.calls[0][0][0].attachment).toBeUndefined();
  });

  it('adds only the deeds that were not removed', async () => {
    server.use(http.post('*/requests/titles/ocr-preview', () => HttpResponse.json(response)));
    const { user, onConfirm } = open();

    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    ]);
    await screen.findByText('deed-a.pdf · page 1');

    await user.click(
      screen.getByRole('button', { name: /Remove this deed \(deed-a\.pdf · page 1\)/ }),
    );
    expect(screen.queryByText('deed-a.pdf · page 1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));
    const rows = onConfirm.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    // Nothing was picked for the disputed number, so it is left blank rather than guessed.
    expect(rows[0].title.titleNumber).toBeNull();
  });

  it('says so, and leaves the address empty, when the deed address was not matched', async () => {
    server.use(
      http.post('*/requests/titles/ocr-preview', () =>
        HttpResponse.json({
          deeds: [
            {
              ...response.deeds[0],
              titleAddress: { ...response.deeds[0].titleAddress, status: 'Ambiguous' },
            },
          ],
          skippedPages: [],
        }),
      ),
    );
    const { user, onConfirm } = open();

    await user.upload(screen.getByTestId('deed-file-input'), [
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    ]);
    const card = (await screen.findByText('deed-a.pdf · page 1')).closest('section')!;
    expect(within(card).getByText(/matches more than one place/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));
    expect(onConfirm.mock.calls[0][0][0].title.titleAddress).toEqual({});
  });

  describe('address candidates', () => {
    const candidates = [
      {
        subDistrict: '120101',
        district: '1201',
        province: '12',
        postcode: '11000',
        subDistrictName: 'Candsub One',
        districtName: 'Canddistrict One',
        provinceName: 'Candprovince One',
      },
      {
        subDistrict: '130101',
        district: '1301',
        province: '13',
        postcode: '12000',
        subDistrictName: 'Candsub Two',
        districtName: 'Canddistrict Two',
        provinceName: 'Candprovince Two',
      },
    ];
    const unresolved = {
      subDistrictName: 'Rawname',
      districtName: null,
      provinceName: null,
      subDistrict: null,
      district: null,
      province: null,
      postcode: null,
    };
    const NONE = /None \(fill it in the form\)/;

    const openWith = async (titleAddress: object | null) => {
      server.use(
        http.post('*/requests/titles/ocr-preview', () =>
          HttpResponse.json({
            deeds: [{ ...response.deeds[0], titleAddress }],
            skippedPages: [],
          }),
        ),
      );
      const view = open();
      await view.user.upload(screen.getByTestId('deed-file-input'), [
        new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
      ]);
      const card = (await screen.findByText('deed-a.pdf · page 1')).closest('section')!;
      return { ...view, card };
    };

    it('puts the picked candidate into the added row, and never into DOPA', async () => {
      const { user, card, onConfirm } = await openWith({
        ...unresolved,
        status: 'Ambiguous',
        candidates,
      });
      expect(within(card).getByText(/pick the right one/)).toBeInTheDocument();
      expect(within(card).getByText('Rawname')).toBeInTheDocument();

      await user.click(within(card).getByRole('button', { name: NONE }));
      await user.click(
        screen.getByRole('option', { name: 'Candsub Two / Canddistrict Two / Candprovince Two' }),
      );
      expect(within(card).getByText('Matched to the address list')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));
      const row = onConfirm.mock.calls[0][0][0];
      expect(row.title.titleAddress).toEqual({
        subDistrict: '130101',
        district: '1301',
        province: '13',
        postcode: '12000',
      });
      expect(row.subDistrictName).toBe('Candsub Two');
      expect(row.districtName).toBe('Canddistrict Two');
      expect(row.provinceName).toBe('Candprovince Two');
      expect(row.dopaSubDistrictName).toBeNull();
      expect(row.title.dopaAddress).toBeUndefined();
    });

    it('leaves the address unresolved when nothing is picked, or the pick is cleared', async () => {
      const { user, card, onConfirm } = await openWith({
        ...unresolved,
        status: 'NotFound',
        candidates,
      });
      expect(within(card).getByText(/pick from the nearby matches/)).toBeInTheDocument();

      await user.click(within(card).getByRole('button', { name: NONE }));
      await user.click(screen.getByRole('option', { name: /Candsub One/ }));
      await user.click(within(card).getByRole('button', { name: /Candsub One/ }));
      await user.click(screen.getByRole('option', { name: NONE }));
      expect(within(card).getByText(/pick from the nearby matches/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));
      const row = onConfirm.mock.calls[0][0][0];
      expect(row.title.titleAddress).toEqual({});
      expect(row.subDistrictName).toBeNull();
    });

    it('shows no picker when the reader sends no candidates', async () => {
      const { card } = await openWith({ ...unresolved, status: 'Ambiguous' });
      expect(
        within(card).getByText(/matches more than one place — fill it in the form/),
      ).toBeInTheDocument();
      expect(
        within(card).queryByText('Sub-district / District / Province'),
      ).not.toBeInTheDocument();
    });
  });

  describe('condominium titles', () => {
    const condo = {
      kind: 'Condo',
      source: { fileName: 'condo-a.pdf', pageNumber: 1 },
      fields: {
        titleNumber: { value: '9001, 9002', status: 'Read', crop: CROP },
        titleType: { value: null, status: 'NotFound', crop: null },
        condoName: { value: 'Testcondo Residence', status: 'Read', crop: CROP },
        buildingNumber: { value: 'A', status: 'Read', crop: CROP },
        floorNumber: { value: '7', status: 'Read', crop: CROP },
        roomNumber: { value: '70/7', status: 'Read', crop: CROP },
        condoRegistrationNumber: { value: '123', status: 'Uncertain', crop: CROP },
        usableArea: { value: '35.25', status: 'Read', crop: CROP },
        ownerName: { value: 'Somying Testcase', status: 'Read', crop: CROP },
      },
      titleAddress: null,
    };

    const openWith = async (
      deeds: object[],
      skippedPages: object[] = [],
      allowed?: ReadonlySet<string> | null,
    ) => {
      useParameterStore
        .getState()
        .setParameters([
          param('01', 'Land'),
          param('08', 'Condominium'),
          param('28', 'Condominium (leasehold)'),
        ] as never);
      server.use(
        http.post('*/requests/titles/ocr-preview', () =>
          HttpResponse.json({ deeds, skippedPages }),
        ),
      );
      const view = open(allowed);
      await view.user.upload(screen.getByTestId('deed-file-input'), [
        new File(['x'], 'a.pdf', { type: 'application/pdf' }),
      ]);
      await screen.findAllByText(/· page 1/);
      return view;
    };

    it('shows both pickers for a mixed result, only the deed picker for deeds alone', async () => {
      const mixed = await openWith([response.deeds[0], condo]);
      expect(screen.getByText('Collateral type (applied to every deed)')).toBeInTheDocument();
      expect(
        screen.getByText('Condominium type (applied to every condo unit)'),
      ).toBeInTheDocument();
      mixed.unmount();

      await openWith([response.deeds[0]]);
      expect(screen.getByText('Collateral type (applied to every deed)')).toBeInTheDocument();
      expect(
        screen.queryByText('Condominium type (applied to every condo unit)'),
      ).not.toBeInTheDocument();
    });

    it('falls back to the allowed codes of a family the add menu has none of, preselected', async () => {
      // Only the legacy leasehold condo (28) is allowed: it is not on the add menu, but it is offered.
      const { user, onConfirm } = await openWith([condo], [], new Set(['28']));
      expect(screen.getByRole('button', { name: /28 - Condominium \(leasehold\)/ })).toBeVisible();
      await user.click(screen.getByRole('button', { name: /28 - Condominium \(leasehold\)/ }));
      expect(screen.queryByRole('option', { name: /08 - / })).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));
      expect(onConfirm.mock.calls[0][0][0].title.collateralType).toBe('28');
    });

    it('offers the whole land family when the request allows none of it', async () => {
      // Allowed: condos only. A deed card still needs a land type, so the full list is shown
      // (a type the request forbids; the form's own rules flag it after adding).
      await openWith([response.deeds[0]], [], new Set(['08', '33']));
      expect(screen.getByRole('button', { name: /01 - Land/ })).toBeVisible();
    });

    it('shows and sends an offered type when the parameters arrive after the step opened', async () => {
      server.use(
        http.post('*/requests/titles/ocr-preview', () =>
          HttpResponse.json({ deeds: [response.deeds[0]], skippedPages: [] }),
        ),
      );
      useParameterStore.getState().setParameters([]);
      const { user, onConfirm } = open(new Set(['02']));
      await user.upload(
        screen.getByTestId('deed-file-input'),
        new File(['x'], 'a.pdf', { type: 'application/pdf' }),
      );
      await screen.findByText('deed-a.pdf · page 1');

      act(() =>
        useParameterStore
          .getState()
          .setParameters([param('01', 'Land'), param('02', 'Land and building')] as never),
      );

      expect(await screen.findByRole('button', { name: /02 - Land and building/ })).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Add 1 deed' }));
      expect(onConfirm.mock.calls[0][0][0].title.collateralType).toBe('02');
    });

    it('maps a condo card into a condo row with the condo type, leaving DOPA empty', async () => {
      const { user, onConfirm } = await openWith([response.deeds[0], condo]);
      const card = screen.getByText('condo-a.pdf · page 1').closest('section')!;
      // The deed-only boxes are not on a condo card; the condo ones are, with no per-field warning.
      expect(within(card).queryByLabelText('Book Number')).not.toBeInTheDocument();
      expect(within(card).getByLabelText('Condo Name')).toHaveValue('Testcondo Residence');
      expect(within(card).queryByText('Check / fill in')).not.toBeInTheDocument();

      // The legacy leasehold type (28) is not on the request page's add menu, so it is not offered.
      await user.click(screen.getByRole('button', { name: /08 - Condominium/ }));
      expect(await screen.findByRole('option', { name: /08 - Condominium/ })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /28 - / })).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Add 2 deeds' }));

      const [deedRow, condoRow] = onConfirm.mock.calls[0][0];
      expect(deedRow.title.collateralType).toBe('01');
      expect(condoRow).toMatchObject({
        sheet: 'condo-a.pdf',
        incomplete: true,
        dopaSubDistrictName: null,
        title: {
          collateralType: '08',
          titleType: '',
          titleNumber: '9001, 9002',
          condoName: 'Testcondo Residence',
          buildingNumber: 'A',
          floorNumber: '7',
          roomNumber: '70/7',
          condoRegistrationNumber: '123',
          usableArea: 35.25,
          ownerName: 'Somying Testcase',
          titleAddress: {},
        },
      });
      expect(condoRow.title.dopaAddress).toBeUndefined();
      expect(condoRow.title.bookNumber).toBeUndefined();
    });

    it('lists the back of a condo title among the skipped pages', async () => {
      await openWith([condo], [{ fileName: 'condo-a.pdf', pageNumber: 2, reason: 'CondoBack' }]);
      expect(
        screen.getByText(/condo-a\.pdf · page 2 — Back of a condominium title/),
      ).toBeInTheDocument();
    });
  });

  it('states the limits in the drop zone', () => {
    open();
    expect(
      screen.getByText(
        'JPG, PNG or PDF · up to 10 files · up to 100 MB each · up to 100 MB and 50 pages in all',
      ),
    ).toBeInTheDocument();
  });

  it('refuses a single file over the per-file cap, naming the new limit', async () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    const { user } = open();
    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 101 * 1024 * 1024 });

    await user.upload(screen.getByTestId('deed-file-input'), big);

    await waitFor(() => expect(error).toHaveBeenCalledWith('big.pdf: file must not exceed 100 MB'));
  });

  it('sends the files with no total deadline (the shared 10 s cap would cut a slow read)', async () => {
    server.use(http.post('*/requests/titles/ocr-preview', () => HttpResponse.json(response)));
    const post = vi.spyOn(axios, 'post');
    const { user } = open();

    await user.upload(
      screen.getByTestId('deed-file-input'),
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    );
    await screen.findByText('deed-a.pdf · page 1');

    const call = post.mock.calls.find(([url]) => String(url).includes('ocr-preview'));
    expect(call?.[2]).toMatchObject({ timeout: 0 });
  });

  it('shows a busy reader (503) as its own message, keeps the files, and lets the user try again', async () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    let calls = 0;
    server.use(
      http.post('*/requests/titles/ocr-preview', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ detail: 'The reader is busy with another user' }, { status: 503 })
          : HttpResponse.json(response);
      }),
    );
    const { user } = open();

    await user.upload(
      screen.getByTestId('deed-file-input'),
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    );

    await waitFor(() => expect(error).toHaveBeenCalledWith('The reader is busy with another user'));
    // Still in the dialog's picker, with the file remembered
    expect(screen.getByTestId('deed-file-input')).toBeInTheDocument();
    expect(screen.getByText('Selected: deed-a.pdf')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('deed-a.pdf · page 1')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  describe('stopping a reading in progress', () => {
    /** A request that never answers: it ends only when its signal is aborted, as a real one would. */
    const hangUntilAborted = () => {
      const seen: { signal?: AbortSignal } = {};
      const post = vi.spyOn(axios, 'post').mockImplementation(
        (_url, _data, config) =>
          new Promise((_resolve, reject) => {
            seen.signal = config?.signal as AbortSignal;
            seen.signal.addEventListener('abort', () => reject(new Error('canceled')));
          }),
      );
      return { seen, post };
    };
    const startReading = async (
      user: ReturnType<typeof open>['user'],
      post: { mock: { calls: unknown[] } },
    ) => {
      await user.upload(
        screen.getByTestId('deed-file-input'),
        new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
      );
      await waitFor(() => expect(post.mock.calls.length).toBeGreaterThan(0));
    };

    it('aborts the request, closes the dialog and shows no error when Cancel is pressed', async () => {
      const error = vi.spyOn(toast, 'error').mockReturnValue('');
      const { seen, post } = hangUntilAborted();
      const { user, onClose } = open();
      await startReading(user, post);
      expect(seen.signal?.aborted).toBe(false);

      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(seen.signal?.aborted).toBe(true);
      expect(onClose).toHaveBeenCalled();
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(error).not.toHaveBeenCalled();
    });

    it('aborts the request, without an error, when the dialog goes away mid-reading', async () => {
      const error = vi.spyOn(toast, 'error').mockReturnValue('');
      const { seen, post } = hangUntilAborted();
      const { user, unmount } = open();
      await startReading(user, post);

      unmount();

      expect(seen.signal?.aborted).toBe(true);
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(error).not.toHaveBeenCalled();
    });

    it('tells the user that cancelling or closing stops the reading', async () => {
      const { post } = hangUntilAborted();
      const { user } = open();
      await startReading(user, post);
      expect(
        screen.getByText(
          'This may take a moment — cancelling or closing this window stops the reading.',
        ),
      ).toBeInTheDocument();
    });
  });

  it('refuses more files than the reader takes, without calling the server', async () => {
    const called = vi.fn();
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    server.use(
      http.post('*/requests/titles/ocr-preview', () => {
        called();
        return HttpResponse.json(response);
      }),
    );
    const { user } = open();

    await user.upload(
      screen.getByTestId('deed-file-input'),
      Array.from(
        { length: 11 },
        (_, i) => new File(['x'], `d${i}.pdf`, { type: 'application/pdf' }),
      ),
    );

    await waitFor(() => expect(error).toHaveBeenCalledWith('Choose up to 10 files at a time'));
    expect(called).not.toHaveBeenCalled();
  });

  it('refuses files whose sizes add up past the total cap, without calling the server', async () => {
    const called = vi.fn();
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    server.use(
      http.post('*/requests/titles/ocr-preview', () => {
        called();
        return HttpResponse.json(response);
      }),
    );
    const { user } = open();
    // Four 30 MB files: each under the per-file cap, 120 MB together. Sized without allocating.
    const big = (name: string) => {
      const file = new File(['x'], name, { type: 'application/pdf' });
      Object.defineProperty(file, 'size', { value: 30 * 1024 * 1024 });
      return file;
    };

    await user.upload(
      screen.getByTestId('deed-file-input'),
      ['a', 'b', 'c', 'd'].map(n => big(`${n}.pdf`)),
    );

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('The files together must not exceed 100 MB'),
    );
    expect(called).not.toHaveBeenCalled();
  });

  it('still shows the message the server sends with a 400', async () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    server.use(
      http.post('*/requests/titles/ocr-preview', () =>
        HttpResponse.json({ detail: 'Too many pages in total' }, { status: 400 }),
      ),
    );
    const { user } = open();

    await user.upload(
      screen.getByTestId('deed-file-input'),
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    );

    await waitFor(() => expect(error).toHaveBeenCalledWith('Too many pages in total'));
  });

  it('shows why a stalled upload stopped, not "could not read the file"', async () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    vi.spyOn(axios, 'post').mockRejectedValue(new TransferStalledError('upload', 'waiting'));
    const { user } = open();

    await user.upload(
      screen.getByTestId('deed-file-input'),
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    );

    await waitFor(() => expect(error).toHaveBeenCalled());
    expect(error).toHaveBeenCalledWith(
      new TransferStalledError('upload', 'waiting').apiError.detail,
    );
  });

  it('offers only the collateral types the request allows, and starts on the first of them', async () => {
    server.use(http.post('*/requests/titles/ocr-preview', () => HttpResponse.json(response)));
    // Only "Land and building" (02) is allowed in the land family
    const { user } = render(
      <TitleImportDialog
        mode="deed"
        isOpen
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        allowed={new Set(['02', '08'])}
      />,
    );

    await user.upload(
      screen.getByTestId('deed-file-input'),
      new File(['x'], 'deed-a.pdf', { type: 'application/pdf' }),
    );
    await screen.findByText('deed-a.pdf · page 1');

    await user.click(screen.getByRole('button', { name: /02 - Land and building/ }));
    expect(screen.queryByRole('option', { name: /^01 - Land$/ })).not.toBeInTheDocument();
  });
});

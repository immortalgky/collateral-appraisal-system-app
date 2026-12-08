import { useMutation } from '@tanstack/react-query';
import axios from '@shared/api/axiosInstance';
import { downloadBlob, uploadForm } from '@shared/api/blobTransfer';
import type { RequestTitleDtoType } from '../schemas/form';

/**
 * Worksheets the importer understands. All real estate shares the Property sheet — the collateral
 * type on each row decides which of its columns apply — while the movables keep their own, because
 * none of their fields overlap with a deed or a building.
 */
export const TITLE_IMPORT_SHEETS = ['Property', 'Vehicle', 'Vessel', 'Machine'] as const;

export type TitleImportSheet = (typeof TITLE_IMPORT_SHEETS)[number];

export interface TitleImportRowError {
  sheet: string;
  /** Spreadsheet row number — row 1 is the header, so this is what the user sees in Excel. */
  rowNumber: number;
  column: string | null;
  message: string;
}

export interface TitleImportRow {
  sheet: string;
  rowNumber: number;
  /** Ready to drop into the `titles` field array, minus the display-only address names. */
  title: Partial<RequestTitleDtoType>;
  subDistrictName: string | null;
  districtName: string | null;
  provinceName: string | null;
  dopaSubDistrictName: string | null;
  dopaDistrictName: string | null;
  dopaProvinceName: string | null;
  /**
   * Set by readers that cannot finish a title on their own (the deed reader leaves the DOPA address
   * and more to the user). The form adds it without the strict parse, and Save validates it as usual.
   */
  incomplete?: boolean;
  /** The deed's own pages, to be attached to the title once it is added (deed reader only). */
  attachment?: DeedPageSource;
}

/** Part of an uploaded file: these 1-based pages of it. */
export interface DeedPageSource {
  file: File;
  pages: number[];
}

export interface TitleImportPreview {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: TitleImportRow[];
  errors: TitleImportRowError[];
  /** Worksheets the file carried that the importer does not recognise. */
  ignoredSheets: string[];
  /**
   * Columns a row needed that the uploaded sheet does not have. Deleting columns you do not use is
   * supported, so this lists only what was actually reached and found absent — dropping "Notes"
   * from a land file names it once here instead of once per row.
   */
  missingColumns: string[];
}

/**
 * axiosInstance sets a global 10 s timeout, which suits ordinary JSON calls and not a workbook
 * being parsed server-side. Without an override the request aborts mid-flight and surfaces as a
 * parse failure, sending the user off to fix a file that was never read.
 *
 * The calls that carry the file itself use blobTransfer instead, which watches for idle time
 * rather than capping the total — a slow line and a dead one need telling apart.
 */
const IMPORT_TIMEOUT_MS = 120_000;

/**
 * Downloads the blank template and hands it to the browser.
 *
 * Returned as a blob rather than a plain link so the request carries the auth header like every
 * other call; an <a href> would hit the endpoint unauthenticated.
 */
export const useDownloadTitleImportTemplate = () =>
  useMutation({
    mutationFn: async (): Promise<void> => {
      const { data } = await downloadBlob('/requests/titles/import-template');

      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'request-titles-template.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();

      // Deferred, matching the rest of the app (documents.ts, useAppointmentLetter): revoking in
      // a finally right after click() can pull the blob out from under a browser that is still
      // resolving it, and the download then fails silently.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  });

/**
 * Parses an uploaded workbook. Nothing is saved — the response is a preview the user confirms,
 * after which the rows go into the on-screen form and are saved with the request itself.
 */
export const useTitleImportFilePreview = () =>
  useMutation({
    mutationFn: async (file: File): Promise<TitleImportPreview> => {
      const formData = new FormData();
      formData.append('file', file);

      const { data } = await uploadForm<TitleImportPreview>(
        '/requests/titles/import-preview',
        formData,
        { label: file.name },
      );
      return data;
    },
  });

/** Same parse, same response, for cells pasted straight out of Excel. */
export const useTitleImportPastePreview = () =>
  useMutation({
    mutationFn: async (params: {
      sheet: TitleImportSheet;
      tsv: string;
    }): Promise<TitleImportPreview> => {
      const { data } = await axios.post<TitleImportPreview>(
        '/requests/titles/import-preview/paste',
        params,
        { timeout: IMPORT_TIMEOUT_MS },
      );
      return data;
    },
  });

// --- Deed reader (OCR) ------------------------------------------------------------------------

export const DEED_OCR_LIMITS = {
  maxFiles: 10,
  maxFileBytes: 100 * 1024 * 1024,
  /** Per request, like the server's own cap. */
  maxTotalBytes: 100 * 1024 * 1024,
  /** Pages across the request, counted by the server (shown in the hint; the browser cannot count them). */
  maxPages: 50,
  accept: '.jpg,.jpeg,.png,.pdf',
} as const;

/** Read = one place; CrossChecked = two places agree; Uncertain / NotFound = the user must look. */
export type DeedFieldStatus = 'Read' | 'CrossChecked' | 'Uncertain' | 'NotFound';

export const DEED_FIELD_NAMES = [
  'titleNumber',
  'bookNumber',
  'pageNumber',
  'rawang',
  'landParcelNumber',
  'surveyNumber',
  'areaRai',
  'areaNgan',
  'areaSquareWa',
  'ownerName',
] as const;

export type DeedFieldName = (typeof DEED_FIELD_NAMES)[number];

/** A condominium title (อ.ช.2) card's fields, named as in the title form. */
export const CONDO_FIELD_NAMES = [
  'titleNumber',
  'condoName',
  'buildingNumber',
  'floorNumber',
  'roomNumber',
  'condoRegistrationNumber',
  'usableArea',
  'ownerName',
] as const;

export type CondoFieldName = (typeof CONDO_FIELD_NAMES)[number];

/** Every field either kind of card can carry. */
export type DeedOcrFieldName = DeedFieldName | CondoFieldName;

/** Where one reading of the deed number came from. */
export type DeedCandidateSource = 'Margin' | 'Box' | 'BackHeader';

/** One reading of the deed number, offered when the places that carry it disagree. */
export interface DeedOcrCandidate {
  value: string;
  crop: string | null;
  source: DeedCandidateSource;
}

export interface DeedOcrField {
  value: string | number | null;
  status: DeedFieldStatus;
  /** On `titleNumber` only, when its sources disagree: `value` is the majority reading, and these let the user switch. */
  candidates?: DeedOcrCandidate[];
  /** `data:image/jpeg;base64,...` of the spot on the page the value was read from. */
  crop: string | null;
}

/** One place on the address list: codes for the form, names to show. */
export interface DeedOcrAddressCandidate {
  subDistrict: string | null;
  district: string | null;
  province: string | null;
  postcode: string | null;
  subDistrictName: string | null;
  districtName: string | null;
  provinceName: string | null;
}

export interface DeedOcrAddress extends DeedOcrAddressCandidate {
  status: 'Resolved' | 'NotFound' | 'Ambiguous';
  /** Sent for Ambiguous, and for NotFound when near matches exist: the user picks one. */
  candidates?: DeedOcrAddressCandidate[];
}

export interface DeedOcrDeed {
  /** Absent means a land deed. */
  kind?: 'Deed' | 'Condo';
  /** 1-based pages of `source.fileName` that make up this title: the front, then its backs. */
  pages?: number[];
  source: { fileName: string; pageNumber: number };
  /** `titleType` (condo cards) is the deed type code, used for the row and not shown. */
  fields: Partial<Record<DeedOcrFieldName | 'titleType', DeedOcrField>>;
  titleAddress: DeedOcrAddress | null;
}

export interface DeedOcrSkippedPage {
  fileName: string;
  pageNumber: number;
  /**
   * DeedBackUsed is not a skip: a back page that was used to confirm the deed number.
   * DuplicateDeed: the same deed scanned twice; this copy was dropped.
   */
  reason: 'DeedBack' | 'DeedBackUsed' | 'CondoBack' | 'NotADeed' | 'Unreadable' | 'DuplicateDeed';
}

export interface DeedOcrPreview {
  deeds: DeedOcrDeed[];
  skippedPages: DeedOcrSkippedPage[];
}

/**
 * Reads deed images / PDFs server-side. Nothing is saved — the response is a list the user
 * corrects and confirms. OCR runs about 1-3 s a page (up to 50 pages), so this goes through
 * blobTransfer, which waits on the server instead of cutting the call at a fixed deadline.
 */
export const useDeedOcrPreview = () =>
  useMutation({
    // `signal` stops the request (and so the server's reading) when the user cancels or leaves.
    mutationFn: async ({
      files,
      signal,
    }: {
      files: File[];
      signal?: AbortSignal;
    }): Promise<DeedOcrPreview> => {
      const formData = new FormData();
      files.forEach(file => formData.append('files', file));

      const { data } = await uploadForm<DeedOcrPreview>('/requests/titles/ocr-preview', formData, {
        label: files.length === 1 ? files[0].name : `${files.length} deed files`,
        signal,
      });
      return data;
    },
  });

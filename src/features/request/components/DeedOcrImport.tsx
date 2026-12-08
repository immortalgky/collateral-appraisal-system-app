import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import Icon from '@/shared/components/Icon';
import LoadingSpinner from '@/shared/components/LoadingSpinner';
import { Dropdown, TextInput } from '@/shared/components/inputs';
import { useParametersByGroup } from '@/shared/utils/parameterUtils';
import { CONDO_TITLE_NUMBER_MAX, CONDO_TYPES, LAND_TITLE_NUMBER_MAX } from '../configs/fields';
import {
  ADD_CODES,
  addableCodes,
  defaultTitleType,
  isLandFamily,
  titleFamily,
} from '../utils/titleList';
import {
  CONDO_FIELD_NAMES,
  DEED_FIELD_NAMES,
  DEED_OCR_LIMITS,
  type DeedFieldName,
  type DeedOcrFieldName,
  type DeedOcrAddressCandidate,
  type DeedOcrDeed,
  type DeedOcrPreview,
  type TitleImportRow,
} from '../api/titleImport';

/** Land (01): the code the request page's "add" menu opens with, and what a deed is. */
const DEFAULT_DEED_COLLATERAL = ADD_CODES[0];

/**
 * The form's own limits for each field. They cap what the user types; a prefilled value longer
 * than its limit is kept exactly as read, and Save's validation flags it.
 */
const MAX_LENGTH: Record<DeedOcrFieldName, number> = {
  titleNumber: LAND_TITLE_NUMBER_MAX,
  bookNumber: 10,
  pageNumber: 10,
  rawang: 30,
  landParcelNumber: 10,
  surveyNumber: 10,
  areaRai: 5,
  areaNgan: 1,
  areaSquareWa: 5,
  ownerName: 100,
  condoName: 100,
  buildingNumber: 30,
  floorNumber: 10,
  roomNumber: 10,
  condoRegistrationNumber: 10,
  usableArea: 10,
};

const FIELD_LABEL_KEY = {
  titleNumber: 'fields.titleNumber',
  bookNumber: 'fields.bookNumber',
  pageNumber: 'fields.pageNumber',
  rawang: 'fields.rawang',
  landParcelNumber: 'fields.landParcelNumber',
  surveyNumber: 'fields.surveyNumber',
  areaRai: 'fields.rai',
  areaNgan: 'fields.ngan',
  areaSquareWa: 'fields.sqWa',
  ownerName: 'fields.owner',
  condoName: 'fields.condoName',
  buildingNumber: 'fields.buildingNumber',
  floorNumber: 'fields.floorNumber',
  roomNumber: 'fields.roomNumber',
  condoRegistrationNumber: 'fields.condoRegistrationNumber',
  usableArea: 'fields.usageAreaSqM',
} as const satisfies Record<DeedOcrFieldName, string>;

const isCondo = (deed: DeedOcrDeed) => deed.kind === 'Condo';
/** A condominium's title number is a list of land titles, so it may run longer than a deed's. */
const maxLengthOf = (name: DeedOcrFieldName, deed: DeedOcrDeed) =>
  name === 'titleNumber' && isCondo(deed) ? CONDO_TITLE_NUMBER_MAX : MAX_LENGTH[name];

const AREA_FIELDS: DeedFieldName[] = ['areaRai', 'areaNgan', 'areaSquareWa'];
const PLAIN_FIELDS = DEED_FIELD_NAMES.filter(name => !AREA_FIELDS.includes(name));

/** Only an inline image is ever drawn: a crop comes from the server but ends up in an <img src>. */
const INLINE_IMAGE = 'data:image/';

/** A decorative thumbnail (the text beside it says what it is); nothing when there is no image. */
function InlineImage({ src, className }: { src: string | null; className: string }) {
  return src?.startsWith(INLINE_IMAGE) ? <img src={src} alt="" className={className} /> : null;
}

type Values = Record<DeedOcrFieldName, string>;

interface Card {
  id: number;
  deed: DeedOcrDeed;
  values: Values;
  /** Index into the deed's address candidates the user picked; null leaves the address to the form. */
  pickedAddress: number | null;
}

const valuesOf = (deed: DeedOcrDeed): Values =>
  Object.fromEntries(
    [...new Set([...DEED_FIELD_NAMES, ...CONDO_FIELD_NAMES])].map(name => [
      name,
      String(deed.fields[name]?.value ?? ''),
    ]),
  ) as Values;

const toNumber = (text: string): number | null => {
  const n = Number(text.replace(/,/g, '').trim());
  return text.trim() === '' || !Number.isFinite(n) ? null : n;
};

/**
 * One deed as the Excel importer's row shape, so the form takes it through the same path.
 *
 * The DOPA address is deliberately never filled: it is the owner's registered address, which a
 * deed does not carry, and copying the deed's address there would be a wrong answer that looks
 * right. The title address is used only when the reader matched it to exactly one place, or the
 * user picked one of its candidates.
 */
function deedToImportRow(
  deed: DeedOcrDeed,
  values: Values,
  collateralType: string,
  pickedAddress: DeedOcrAddressCandidate | null,
  files: File[],
): TitleImportRow {
  const address = deed.titleAddress?.status === 'Resolved' ? deed.titleAddress : pickedAddress;
  const text = (name: DeedOcrFieldName) => values[name].trim();
  // A condominium card carries its own fields; the deed-only ones stay at the form's defaults.
  const readType = deed.fields.titleType;
  const readTitleType =
    readType?.status !== 'NotFound' && readType?.value ? String(readType.value) : '';
  const own: Partial<TitleImportRow['title']> = isCondo(deed)
    ? {
        // Left empty when unread: a deed type on a condominium would be wrong data, so the user picks it.
        titleType: readTitleType,
        titleNumber: text('titleNumber') || null,
        condoName: text('condoName'),
        buildingNumber: text('buildingNumber'),
        floorNumber: text('floorNumber'),
        roomNumber: text('roomNumber'),
        condoRegistrationNumber: text('condoRegistrationNumber'),
        usableArea: toNumber(values.usableArea),
        ownerName: text('ownerName'),
      }
    : {
        titleType: defaultTitleType(collateralType),
        titleNumber: text('titleNumber') || null,
        bookNumber: text('bookNumber'),
        pageNumber: text('pageNumber'),
        rawang: text('rawang'),
        landParcelNumber: text('landParcelNumber'),
        surveyNumber: text('surveyNumber'),
        areaRai: toNumber(values.areaRai),
        areaNgan: toNumber(values.areaNgan),
        areaSquareWa: toNumber(values.areaSquareWa),
        ownerName: text('ownerName'),
      };

  // By name; two files of one name leave no telling which is meant, so then nothing is attached.
  const named = files.filter(file => file.name === deed.source.fileName);
  const attachment =
    named.length === 1 && deed.pages?.length ? { file: named[0], pages: deed.pages } : undefined;

  return {
    sheet: deed.source.fileName,
    rowNumber: deed.source.pageNumber,
    incomplete: true,
    attachment,
    title: {
      collateralType,
      ...own,
      titleAddress: address
        ? {
            subDistrict: address.subDistrict ?? '',
            district: address.district ?? '',
            province: address.province ?? '',
            postcode: address.postcode ?? '',
          }
        : {},
    },
    subDistrictName: address?.subDistrictName ?? null,
    districtName: address?.districtName ?? null,
    provinceName: address?.provinceName ?? null,
    dopaSubDistrictName: null,
    dopaDistrictName: null,
    dopaProvinceName: null,
  };
}

/**
 * The codes of one family a picker offers: those on the request page's add menu (`ADD_CODES`)
 * that the request allows; failing that, the family's codes the request does allow (so the picker
 * never preselects a type the request forbids); failing that the whole family. When everything is
 * allowed (`allowed` null) the first step already applies, so the pickers show the add menu's own
 * codes (01/02/29 for land, 08 for condo), not the whole family. The whole-family case can offer
 * a type the request forbids, because a deed card still needs some type, and the form's own rules
 * then flag it.
 */
function offeredCodes(
  inFamily: (code: string) => boolean,
  params: { code: string }[],
  allowed: ReadonlySet<string> | null,
): string[] {
  const added = [...addableCodes(allowed)].filter(inFamily);
  if (added.length > 0) return added;
  const family = params.map(p => p.code).filter(inFamily);
  const permitted = allowed ? family.filter(code => allowed.has(code)) : [];
  return permitted.length > 0 ? permitted : family;
}

const toOption = (p: { code: string; description: string }) => ({
  value: p.code,
  label: p.description,
});

const buttonPrimary =
  'px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors';

// --- Step 1: pick the files -------------------------------------------------------------------

interface DeedPickerProps {
  isBusy: boolean;
  onFiles: (files: File[]) => void;
  /** Files whose reading failed, kept so the user can run it again without choosing them anew. */
  retryFiles?: File[];
}

/** Drop zone / picker for the deed images. While the server reads them it shows the wait instead. */
export function DeedPicker({ isBusy, onFiles, retryFiles = [] }: DeedPickerProps) {
  const { t } = useTranslation('request');
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (isBusy) {
    return (
      <div
        role="status"
        className="flex flex-col items-center justify-center gap-2 px-6 py-10 rounded-lg border border-(--palette-line)"
      >
        <LoadingSpinner size="md" text={t('titleImport.deed.reading')} />
        <p className="text-xs text-(--palette-gray-500)">{t('titleImport.deed.readingHint')}</p>
      </div>
    );
  }

  return (
    <div
      onDragOver={e => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={e => {
        e.preventDefault();
        setIsDragging(false);
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length > 0) onFiles(files);
      }}
      className={clsx(
        'flex flex-col items-center justify-center gap-3 px-6 py-10 rounded-lg border-2 border-dashed transition-colors',
        isDragging
          ? 'border-primary bg-primary/5'
          : 'border-(--palette-line-strong) bg-(--palette-surface-2)',
      )}
    >
      <Icon style="solid" name="images" className="size-8! text-(--palette-gray-400)" />
      <p className="text-sm text-(--palette-gray-600)">{t('titleImport.deed.dropHint')}</p>
      <button type="button" onClick={() => inputRef.current?.click()} className={buttonPrimary}>
        {t('titleImport.deed.chooseFiles')}
      </button>
      <p className="text-xs text-(--palette-gray-400)">
        {t('titleImport.deed.limits', {
          files: DEED_OCR_LIMITS.maxFiles,
          mb: DEED_OCR_LIMITS.maxFileBytes / (1024 * 1024),
          totalMb: DEED_OCR_LIMITS.maxTotalBytes / (1024 * 1024),
          pages: DEED_OCR_LIMITS.maxPages,
        })}
      </p>
      {retryFiles.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <p className="text-xs text-(--palette-gray-600)">
            {t('titleImport.deed.selectedFiles', {
              names: retryFiles.map(file => file.name).join(', '),
            })}
          </p>
          <button
            type="button"
            onClick={() => onFiles(retryFiles)}
            className="px-3 py-1.5 text-sm font-medium text-(--palette-gray-600) bg-(--palette-surface-3) rounded-lg hover:bg-(--palette-line) transition-colors"
          >
            {t('titleImport.deed.retry')}
          </button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={DEED_OCR_LIMITS.accept}
        data-testid="deed-file-input"
        className="hidden"
        onChange={e => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) onFiles(files);
          // Clear it so choosing the same files twice still fires onChange.
          e.target.value = '';
        }}
      />
    </div>
  );
}

// --- Step 2: check what was read --------------------------------------------------------------

interface DeedPreviewStepProps {
  result: DeedOcrPreview;
  /** The files the result was read from, to find each deed's pages in. */
  files: File[];
  onBack: () => void;
  onCancel: () => void;
  onConfirm: (rows: TitleImportRow[]) => void;
  /** Codes the request's property types allow (null: all), so the type pickers match the add menu. */
  allowed?: ReadonlySet<string> | null;
}

/** One card per deed: edit the values, compare with the crop, drop what is not wanted, then add. */
export function DeedPreviewStep({
  result,
  files,
  onBack,
  onCancel,
  onConfirm,
  allowed = null,
}: DeedPreviewStepProps) {
  const { t } = useTranslation(['request', 'common']);
  const [cards, setCards] = useState<Card[]>(() =>
    result.deeds.map((deed, id) => ({
      id,
      deed,
      values: valuesOf(deed),
      pickedAddress: null,
    })),
  );
  // A back page that confirmed a deed number is not a skip: it did its job, so it is listed apart.
  const used = result.skippedPages.filter(page => page.reason === 'DeedBackUsed');
  const skipped = result.skippedPages.filter(page => page.reason !== 'DeedBackUsed');
  const collateralTypes = useParametersByGroup('CollateralType');
  // The pickers offer what the add menu offers (see `offeredCodes`).
  const landCodes = useMemo(
    () => offeredCodes(code => isLandFamily(titleFamily(code)), collateralTypes, allowed),
    [collateralTypes, allowed],
  );
  const condoCodes = useMemo(
    () => offeredCodes(code => CONDO_TYPES.includes(code), collateralTypes, allowed),
    [collateralTypes, allowed],
  );
  // What the user picked, if anything; what is shown and sent is `typeShown`: one of the rendered
  // options, re-derived when the parameters arrive after this step opened. While the parameter list
  // is empty there are no options, so it falls back to 01/08 until it loads.
  const [pickedLand, setPickedLand] = useState<string>(DEFAULT_DEED_COLLATERAL);
  const [pickedCondo, setPickedCondo] = useState<string>(CONDO_TYPES[0]);
  // Each kind of card takes the type from its own picker, shown only when there is such a card.
  const hasCondo = result.deeds.some(isCondo);
  const showDeedPicker = !hasCondo || result.deeds.some(deed => !isCondo(deed));

  // A deed is land, with or without a building on it — the other families have no deed to read.
  const typeOptions = useMemo(
    () => collateralTypes.filter(p => landCodes.includes(p.code)).map(toOption),
    [collateralTypes, landCodes],
  );

  const typeShown = (options: { value: string }[], picked: string, preferred: string) =>
    options.some(option => option.value === picked)
      ? picked
      : options.some(option => option.value === preferred)
        ? preferred
        : (options[0]?.value ?? preferred);

  const setValue = (id: number, name: DeedOcrFieldName, value: string) =>
    setCards(prev =>
      prev.map(card =>
        card.id === id ? { ...card, values: { ...card.values, [name]: value } } : card,
      ),
    );

  const setPickedAddress = (id: number, pickedAddress: number | null) =>
    setCards(prev => prev.map(card => (card.id === id ? { ...card, pickedAddress } : card)));

  const condoOptions = useMemo(
    () => collateralTypes.filter(p => condoCodes.includes(p.code)).map(toOption),
    [collateralTypes, condoCodes],
  );

  const collateralType = typeShown(typeOptions, pickedLand, DEFAULT_DEED_COLLATERAL);
  const condoType = typeShown(condoOptions, pickedCondo, CONDO_TYPES[0]);

  const handleConfirm = () =>
    onConfirm(
      cards.map(card =>
        deedToImportRow(
          card.deed,
          card.values,
          isCondo(card.deed) ? condoType : collateralType,
          card.deed.titleAddress?.candidates?.[card.pickedAddress ?? -1] ?? null,
          files,
        ),
      ),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm text-(--palette-gray-500) hover:text-(--palette-ink)"
        >
          <Icon style="solid" name="arrow-left" className="size-3.5!" />
          {t('titleImport.chooseAnother')}
        </button>
        <div className="flex w-full flex-wrap justify-end gap-3">
          {showDeedPicker && (
            <div className="w-full max-w-sm">
              <Dropdown
                label={t('titleImport.deed.collateralType')}
                options={typeOptions}
                value={collateralType}
                onChange={value => setPickedLand(value ?? DEFAULT_DEED_COLLATERAL)}
                showPlaceholderOption={false}
              />
            </div>
          )}
          {hasCondo && (
            <div className="w-full max-w-sm">
              <Dropdown
                label={t('titleImport.deed.collateralTypeCondo')}
                options={condoOptions}
                value={condoType}
                onChange={value => setPickedCondo(value ?? CONDO_TYPES[0])}
                showPlaceholderOption={false}
              />
            </div>
          )}
        </div>
      </div>

      {result.deeds.length === 0 && (
        <p className="py-6 text-center text-sm text-(--palette-gray-400)">
          {t('titleImport.deed.noDeeds')}
        </p>
      )}
      {result.deeds.length > 0 && cards.length === 0 && (
        <p className="py-6 text-center text-sm text-(--palette-gray-400)">
          {t('titleImport.deed.allRemoved')}
        </p>
      )}

      <div className="flex flex-col gap-3 overflow-auto max-h-[50vh] pr-1">
        {cards.length > 0 && (
          <p
            role="note"
            className="flex items-start gap-2 rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-sm text-(--palette-ink)"
          >
            <Icon
              style="solid"
              name="circle-info"
              className="mt-0.5 size-3.5! shrink-0 text-info"
            />
            {t('titleImport.deed.ocrHint')}
          </p>
        )}
        {cards.map(card => (
          <DeedCard
            key={card.id}
            card={card}
            onChange={(name, value) => setValue(card.id, name, value)}
            onPickAddress={index => setPickedAddress(card.id, index)}
            onRemove={() => setCards(prev => prev.filter(c => c.id !== card.id))}
          />
        ))}

        {used.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="text-xs font-medium text-(--palette-ink)">
              {t('titleImport.deed.usedTitle', { count: used.length })}
            </h3>
            <ul className="text-xs text-(--palette-gray-500)">
              {used.map((page, at) => (
                <li
                  key={`${page.fileName}-${page.pageNumber}-${at}`}
                  className="flex items-center gap-1.5"
                >
                  <Icon style="solid" name="check" className="size-3! text-success shrink-0" />
                  {t('titleImport.deed.skippedPage', {
                    file: page.fileName,
                    page: page.pageNumber,
                  })}
                  {' — '}
                  {t('titleImport.deed.reason.DeedBackUsed')}
                </li>
              ))}
            </ul>
          </div>
        )}

        {skipped.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="text-xs font-medium text-(--palette-ink)">
              {t('titleImport.deed.skippedTitle', { count: skipped.length })}
            </h3>
            <ul className="text-xs text-(--palette-gray-500) list-disc pl-4">
              {skipped.map((page, at) => (
                <li key={`${page.fileName}-${page.pageNumber}-${at}`}>
                  {t('titleImport.deed.skippedPage', {
                    file: page.fileName,
                    page: page.pageNumber,
                  })}
                  {' — '}
                  {t(`titleImport.deed.reason.${page.reason}`)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="text-xs text-(--palette-gray-500)">{t('titleImport.deed.afterAdd')}</p>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-(--palette-line-soft)">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-(--palette-gray-600) bg-(--palette-surface-3) rounded-lg hover:bg-(--palette-line) transition-colors"
        >
          {t('common:actions.cancel')}
        </button>
        <button
          type="button"
          disabled={cards.length === 0}
          onClick={handleConfirm}
          className={buttonPrimary}
        >
          {t('titleImport.deed.confirm', { count: cards.length })}
        </button>
      </div>
    </div>
  );
}

interface DeedCardProps {
  card: Card;
  onChange: (name: DeedOcrFieldName, value: string) => void;
  onPickAddress: (index: number | null) => void;
  onRemove: () => void;
}

function DeedCard({ card, onChange, onPickAddress, onRemove }: DeedCardProps) {
  const { t } = useTranslation('request');
  const { deed, values } = card;
  // One crop is enlarged at a time; the key is the field names that share it.
  const [expanded, setExpanded] = useState<string | null>(null);
  const source = t('titleImport.deed.source', {
    file: deed.source.fileName,
    page: deed.source.pageNumber,
  });

  const fieldInput = (name: DeedOcrFieldName) => {
    const field = deed.fields[name];
    const label = t(FIELD_LABEL_KEY[name]);
    const candidates = name === 'titleNumber' ? (field?.candidates ?? []) : [];

    return (
      <>
        <TextInput
          label={label}
          aria-label={label}
          value={values[name]}
          maxLength={maxLengthOf(name, deed)}
          onChange={e => onChange(name, e.target.value)}
          labelAddon={<StatusMark crossChecked={field?.status === 'CrossChecked'} />}
        />
        {candidates.length > 0 && (
          <div className="mt-1.5">
            <p className="text-xs text-(--palette-ink-2)">{t('titleImport.deed.candidatesHint')}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {candidates.map(candidate => {
                const sourceName = t(`titleImport.deed.candidateSource.${candidate.source}`);
                return (
                  <button
                    key={`${candidate.source}-${candidate.value}`}
                    type="button"
                    aria-pressed={values[name] === candidate.value}
                    aria-label={t('titleImport.deed.candidate', {
                      value: candidate.value,
                      source: sourceName,
                    })}
                    onClick={() => onChange(name, candidate.value)}
                    className="flex items-center gap-2 rounded-md border border-(--palette-input-edge) bg-(--form-input-bg) px-2 py-1 text-left hover:border-(--palette-input-edge-hover) aria-pressed:border-primary"
                  >
                    <InlineImage
                      src={candidate.crop}
                      className="h-6 max-w-20 shrink-0 object-contain bg-white"
                    />
                    <span className="flex flex-col">
                      <span className="text-sm font-medium text-(--palette-ink)">
                        {candidate.value}
                      </span>
                      <span className="text-xs text-(--palette-ink-2)">{sourceName}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </>
    );
  };

  // Both sit beside their input so the eye does not have to leave the row. A click on the crop
  // opens it at natural size right under the row, with the input still editable above it.
  const withCrop = (names: DeedOcrFieldName[], input: React.ReactNode) => {
    const crop = names.map(n => deed.fields[n]?.crop).find(Boolean) ?? null;
    const key = names.join('/');
    const alt = names.map(n => t(FIELD_LABEL_KEY[n])).join(' / ');
    const inline = crop?.startsWith(INLINE_IMAGE) ? crop : null;
    const isOpen = expanded === key && inline !== null;
    const toggle = () => setExpanded(isOpen ? null : key);
    return (
      <div>
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">{input}</div>
          <CropImage crop={crop} alt={alt} expanded={isOpen} onToggle={toggle} />
        </div>
        {isOpen && (
          <button
            type="button"
            onClick={toggle}
            aria-label={`${t('titleImport.deed.collapseCrop')} (${alt})`}
            className="mt-2 block max-w-full cursor-zoom-out overflow-auto rounded-md border border-(--palette-line) bg-white"
          >
            <img
              src={inline ?? undefined}
              alt={t('titleImport.deed.cropAlt', { field: alt })}
              className="h-auto max-w-full"
            />
          </button>
        )}
      </div>
    );
  };

  return (
    <section className="rounded-lg border border-(--palette-line) p-3">
      <div className="flex items-center justify-between gap-2 pb-2">
        <h3 className="text-sm font-semibold text-(--palette-ink) truncate">{source}</h3>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${t('titleImport.deed.remove')} (${source})`}
          title={t('titleImport.deed.remove')}
          className="flex size-6 items-center justify-center rounded-md text-(--palette-gray-400) hover:bg-danger/10 hover:text-danger"
        >
          <Icon style="solid" name="trash" className="size-3.5!" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-4 gap-y-3">
        {isCondo(deed) ? (
          CONDO_FIELD_NAMES.map(name => <div key={name}>{withCrop([name], fieldInput(name))}</div>)
        ) : (
          <>
            {PLAIN_FIELDS.map(name => (
              <div key={name}>{withCrop([name], fieldInput(name))}</div>
            ))}

            {/* The three area boxes are read from one spoken-words line, so they share its crop. */}
            <div className="lg:col-span-2">
              {withCrop(
                AREA_FIELDS,
                <div className="grid grid-cols-3 gap-3">
                  {AREA_FIELDS.map(name => (
                    <div key={name}>{fieldInput(name)}</div>
                  ))}
                </div>,
              )}
            </div>
          </>
        )}

        <div className="lg:col-span-2">
          <AddressRead
            address={deed.titleAddress}
            picked={card.pickedAddress}
            onPick={onPickAddress}
          />
        </div>
      </div>
    </section>
  );
}

/**
 * Only a positive mark: two places on the deed agree. Nothing flags a doubtful field, since the
 * reader can be confidently wrong and an unmarked field must not look checked (see the banner).
 */
function StatusMark({ crossChecked }: { crossChecked: boolean }) {
  const { t } = useTranslation('request');

  if (!crossChecked) return null;
  return (
    <span title={t('titleImport.deed.crossChecked')} className="text-success">
      <Icon style="solid" name="check" className="size-3!" />
      <span className="sr-only">{t('titleImport.deed.crossChecked')}</span>
    </span>
  );
}

interface CropImageProps {
  crop: string | null;
  alt: string;
  expanded: boolean;
  onToggle: () => void;
}

function CropImage({ crop, alt, expanded, onToggle }: CropImageProps) {
  const { t } = useTranslation('request');
  const box =
    'flex h-ctl w-40 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white';

  if (!crop?.startsWith(INLINE_IMAGE)) {
    return (
      <div className={clsx(box, 'border-(--palette-line)')}>
        <span className="text-xs text-(--palette-gray-400)">{t('titleImport.deed.noCrop')}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={`${t(expanded ? 'titleImport.deed.collapseCrop' : 'titleImport.deed.expandCrop')} (${alt})`}
      className={clsx(
        box,
        'cursor-zoom-in hover:border-(--palette-input-edge-hover)',
        expanded ? 'border-primary' : 'border-(--palette-line)',
      )}
    >
      <img
        src={crop}
        alt={t('titleImport.deed.cropAlt', { field: alt })}
        className="max-h-full max-w-full object-contain"
      />
    </button>
  );
}

/**
 * The address the reader matched, as names. When it could not settle on one place but offers
 * candidates, the user can pick one here; otherwise a miss is completed in the form's picker.
 */
function AddressRead({
  address,
  picked,
  onPick,
}: {
  address: DeedOcrDeed['titleAddress'];
  picked: number | null;
  onPick: (index: number | null) => void;
}) {
  const { t } = useTranslation('request');
  const candidates = address?.status === 'Resolved' ? [] : (address?.candidates ?? []);
  const status = picked === null ? (address?.status ?? 'NotFound') : 'Resolved';
  // The user's pick replaces the top-level reading, which is the unresolved one.
  const shown = picked === null ? address : (candidates[picked] ?? address);
  const names = [shown?.subDistrictName, shown?.districtName, shown?.provinceName]
    .filter(Boolean)
    .join(' / ');
  const options = candidates.map((c, index) => ({
    value: String(index),
    label: [c.subDistrictName, c.districtName, c.provinceName].filter(Boolean).join(' / '),
  }));
  const message =
    status === 'Resolved'
      ? t('titleImport.deed.addressResolved')
      : status === 'NotFound'
        ? t(
            candidates.length > 0
              ? 'titleImport.deed.addressNearby'
              : 'titleImport.deed.addressNotFound',
          )
        : t(
            candidates.length > 0
              ? 'titleImport.deed.addressPick'
              : 'titleImport.deed.addressAmbiguous',
          );

  return (
    <div>
      <span className="block mb-1 text-xs font-medium text-(--palette-ink)">
        {t('titleImport.deed.address')}
      </span>
      {names && <p className="text-sm text-(--palette-ink)">{names}</p>}
      <p
        className={clsx(
          'inline-flex items-center gap-1 text-xs',
          status === 'Resolved' ? 'text-(--palette-ink-2)' : 'text-amber-600 dark:text-amber-400',
        )}
      >
        {status === 'Resolved' ? (
          <Icon style="solid" name="check" className="size-3! text-success" />
        ) : (
          <Icon style="solid" name="triangle-exclamation" className="size-3!" />
        )}
        {message}
      </p>
      {candidates.length > 0 && (
        <div className="mt-1.5 max-w-md">
          <Dropdown
            label={t('titleImport.deed.addressPickLabel')}
            options={options}
            value={picked === null ? null : String(picked)}
            onChange={value => onPick(value === null || value === '' ? null : Number(value))}
            placeholder={t('titleImport.deed.addressNoPick')}
            showValuePrefix={false}
          />
        </div>
      )}
    </div>
  );
}

import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useFormContext } from 'react-hook-form';
import { useAuthStore } from '@features/auth/store.ts';
import { runLimited } from '@shared/utils/runLimited';
import { MAX_UPLOAD_BYTES, useUploadDocument } from '../api';
import type { DeedPageSource } from '../api/titleImport';
import { getDocumentCategory, type UploadedDocument } from '../types/document';
import { makeUploadedRow } from '../utils/carryForward';
import { DEED_DOCUMENT_TYPE, deedAttachmentFile, type DeedSourceCache } from '../utils/deedPages';
import {
  placeInFlight,
  revertInFlight,
  splitUploadable,
  startInFlight,
  UPLOAD_CONCURRENCY,
} from '../utils/uploadFiles';

export interface DeedAttachment {
  /** Index of the title in the form's `titles`. */
  index: number;
  source: DeedPageSource;
}

/**
 * Attaches each added title's deed pages as its title document (D013), through the same rows and
 * upload as a manual attach: the row goes into the title's documents at once, marked uploading (so
 * the page's "wait for uploads" guards cover it), and is taken back out if it fails. A failure
 * costs only that attachment, with a toast; the title stays and the others carry on.
 */
export function useDeedAttachments(getOrCreateSession?: () => Promise<string>) {
  const { t } = useTranslation('request');
  const { getValues, setValue } = useFormContext();
  const currentUser = useAuthStore(state => state.user);
  const { mutateAsync: uploadDocument } = useUploadDocument();

  const update = (
    index: number,
    updater: (docs: UploadedDocument[]) => UploadedDocument[],
    dirty = true,
  ) => {
    const path = `titles.${index}.documents`;
    setValue(path, updater(getValues(path) || []), { shouldDirty: dirty });
  };

  const prepare = (
    { index, source }: DeedAttachment,
    readFile: (source: DeedPageSource) => Promise<File>,
  ): (() => Promise<boolean>) => {
    const slot =
      ((getValues(`titles.${index}.documents`) || []) as UploadedDocument[]).find(
        doc => doc.documentType === DEED_DOCUMENT_TYPE && !doc.fileName && !doc.isUploading,
      ) ?? null;
    const flight = startInFlight(getValues(`titles.${index}.documents`) || [], slot);
    const failed = () =>
      toast.error(t('titleImport.deed.attachFailed', { name: source.file.name }));

    update(
      index,
      docs =>
        placeInFlight(
          docs,
          flight,
          makeUploadedRow({
            id: flight.slot?.id || null,
            titleId: flight.slot?.titleId || getValues(`titles.${index}.id`) || null,
            documentType: DEED_DOCUMENT_TYPE,
            fileName: source.file.name,
            prefix: flight.slot?.prefix || null,
            notes: flight.slot?.notes || null,
            isRequired: flight.slot?.isRequired ?? false,
            uploadedBy: currentUser?.username || 'anonymous',
            uploadedByName: currentUser?.name || 'Anonymous',
            isUploading: true,
            displayName: flight.slot?.displayName,
            rowId: flight.key,
          }),
        ),
      false,
    );
    const revert = () => update(index, docs => revertInFlight(docs, flight), false);

    return async () => {
      try {
        const file = await readFile(source);
        const { skipped } = splitUploadable([file], MAX_UPLOAD_BYTES);
        if (skipped.length > 0) {
          revert();
          toast.error(t('toasts.uploadFilesSkipped', { n: 1, names: file.name }));
          return false;
        }
        update(
          index,
          docs =>
            docs.map(doc =>
              doc.rowId === flight.key ? { ...doc, file, fileName: file.name } : doc,
            ),
          false,
        );

        const uploaded = await uploadDocument({
          uploadSessionId: await getOrCreateSession!(),
          file,
          documentType: DEED_DOCUMENT_TYPE,
          documentCategory: getDocumentCategory(DEED_DOCUMENT_TYPE),
        });
        update(index, docs =>
          docs.map(doc =>
            doc.rowId === flight.key
              ? {
                  ...doc,
                  documentId: uploaded.documentId,
                  fileName: uploaded.fileName,
                  isUploading: false,
                }
              : doc,
          ),
        );
        return true;
      } catch {
        revert();
        failed();
        return false;
      }
    };
  };

  return async (attachments: DeedAttachment[]) => {
    // The page always passes its lazy get-or-create (a new request gets its session at the first
    // upload, here too). Only a form shown outside its page has none; read-only forms never import.
    if (!getOrCreateSession || attachments.length === 0) return;
    // One parse per source file for this batch; it goes out of scope with the batch.
    const sourceCache: DeedSourceCache = new Map();
    // A file's parse is let go after its last deed, not held until the slowest upload ends.
    const remaining = new Map<File, number>();
    attachments.forEach(({ source }) =>
      remaining.set(source.file, (remaining.get(source.file) ?? 0) + 1),
    );
    const readFile = async (source: DeedPageSource) => {
      try {
        return await deedAttachmentFile(source, sourceCache);
      } finally {
        const left = (remaining.get(source.file) ?? 1) - 1;
        remaining.set(source.file, left);
        if (left <= 0) sourceCache.delete(source.file);
      }
    };
    // Every row goes in before any file moves (`prepare` runs eagerly here, the uploads only when
    // `runLimited` starts them), so the whole batch counts as uploading from the start.
    await runLimited(
      attachments.map(attachment => prepare(attachment, readFile)),
      UPLOAD_CONCURRENCY,
    );
  };
}

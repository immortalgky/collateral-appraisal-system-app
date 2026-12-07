import { z } from 'zod';
import { MAX_BANK_LENGTH } from './utils/units';

export type SaleErrorKey = 'purchaseByRequired' | 'loanBankRequired' | 'loanBankTooLong';

/**
 * Sale status as the page edits it (inline and bulk share these rules, which are the server's):
 * a sold unit needs a purchase method, and a loan needs its bank.
 */
export const unitSaleSchema = z
  .object({
    isSold: z.boolean(),
    purchaseBy: z.enum(['Cash', 'Loan']).nullable(),
    loanBankName: z.string().nullable(),
  })
  .superRefine((s, ctx) => {
    if (s.isSold && !s.purchaseBy) {
      ctx.addIssue({ code: 'custom', message: 'purchaseByRequired', path: ['purchaseBy'] });
    } else if (s.purchaseBy === 'Loan' && !s.loanBankName?.trim()) {
      ctx.addIssue({ code: 'custom', message: 'loanBankRequired', path: ['loanBankName'] });
    } else if ((s.loanBankName?.trim().length ?? 0) > MAX_BANK_LENGTH) {
      ctx.addIssue({ code: 'custom', message: 'loanBankTooLong', path: ['loanBankName'] });
    }
  });

/** The i18n key (under errors.validation) for the first rule a sale broke. */
export const saleErrorKey = (error: z.ZodError): SaleErrorKey =>
  error.issues[0].message as SaleErrorKey;

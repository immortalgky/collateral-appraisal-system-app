import type { SaveMachineCostItemInput } from '../api';
import { isMachineRowLocked, type MachineryRowFormType } from '../schemas/costMachineForm';

/**
 * One table row as the save request wants it.
 *
 * A locked row (price certification withdrawn, or not found) sends no FMV: the server sums only
 * items that have one, so the machine drops out of the group total while its inputs stay. Its RCN,
 * life span and insurance value are the appraiser's own figures and are sent as they are, so
 * re-certifying the price finds them still there. (What a locked row insures is the server's call:
 * a row with no FMV adds nothing, whatever is stored against it.)
 */
export function toSaveMachineCostItem(
  row: MachineryRowFormType,
  index: number,
): SaveMachineCostItemInput {
  return {
    id: row.id ?? null,
    appraisalPropertyId: row.appraisalPropertyId,
    displaySequence: index + 1,
    // `?? null` so an empty cell is sent as an explicit null rather than dropped from the JSON.
    rcnReplacementCost: row.rcn ?? null,
    lifeSpanYears: row.lifeSpan ?? null,
    conditionFactor: row.conditionFactor ?? 0,
    functionalObsolescence: row.functionalObsolescence ?? 1,
    economicObsolescence: row.economicObsolescence ?? 1,
    fairMarketValue: isMachineRowLocked(row.machine) ? null : (row.fmv ?? null),
    // null is "use FMV": a cleared box is sent as null, never 0.
    insuranceValue: row.insuranceValue ?? null,
    marketDemandAvailable: row.marketDemand === 'Y',
    notes: row.notes || null,
  };
}

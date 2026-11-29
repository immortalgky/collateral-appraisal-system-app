/**
 * Property type codes (see propertyTypeConfig) that carry a building or condo: B, L+B, the condo
 * unit (U) and its lease twin (LSU, which writes the same condo detail row), and the lease-building types.
 */
const BUILDING_TYPES = new Set(['B', 'LB', 'U', 'LSU', 'LSB', 'LS']);
/** Machinery, vehicles and vessels are insured as machinery. */
const MACHINERY_TYPES = new Set(['MAC', 'VEH', 'VES']);

/**
 * Which insurance figures of an appraisal apply, from the property types it holds: the building
 * figure for building or condo collateral, the machinery figure for machinery. Land alone has neither.
 */
export function insuranceLinesFor(propertyTypes: readonly (string | null | undefined)[]) {
  const types = propertyTypes.filter((t): t is string => !!t);
  return {
    hasBuilding: types.some(t => BUILDING_TYPES.has(t)),
    hasMachinery: types.some(t => MACHINERY_TYPES.has(t)),
  };
}

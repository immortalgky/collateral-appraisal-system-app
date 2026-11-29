type MachineDetail = { registrationStatus?: unknown; sequenceInGroup?: unknown };

const seq = (d: MachineDetail) =>
  typeof d.sequenceInGroup === 'number' ? d.sequenceInGroup : Number.POSITIVE_INFINITY;

/**
 * The order the appraisal book prints machines in (CostMachineSectionLoader): registered machines
 * first, then the group's own order (`sequenceInGroup`). For `Array.sort`, which is stable, so
 * machines that tie keep the order they came in.
 */
export function compareMachines(a: MachineDetail, b: MachineDetail): number {
  const registered = Number(b.registrationStatus === true) - Number(a.registrationStatus === true);
  return registered || seq(a) - seq(b);
}

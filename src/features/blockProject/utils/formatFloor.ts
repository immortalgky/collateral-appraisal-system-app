/**
 * "12A (13)": the floor name with the level the price is calculated from, when they differ.
 * Same output as the backend's ProjectUnit.FormatFloor, so both sides of a floor diff read alike.
 */
export function formatFloor(
  floorNumber: string | null | undefined,
  floorLevel: number | null | undefined,
): string | null {
  if (!floorNumber) return null;
  return floorLevel == null || floorNumber === String(floorLevel)
    ? floorNumber
    : `${floorNumber} (${floorLevel})`;
}

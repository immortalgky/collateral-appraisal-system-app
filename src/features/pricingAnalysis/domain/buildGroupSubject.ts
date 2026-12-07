// Property types that carry a building (LS = lease land and building). Condo units (U / LSU) deliberately do not count.
const BUILDING_TYPES = new Set(['B', 'LB', 'LSB', 'LS']);

const num = (v: unknown): number | undefined => {
  if (v == null || v === '') return undefined;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
};

/**
 * The "subject" the WQS / SAG / DC panels price against. Starts from the single property the
 * panels used to pick, then overrides the area/building figures with group-wide values so a
 * multi-property group is priced on its total, not on its first plot. A figure no property
 * carries is left as the base value — never invented as 0.
 *
 * The aggregated figures are the same for both approaches. The cost approach only differs in the
 * base: it picks a land property (L / LSL) for the non-aggregated fields.
 */
export function buildGroupSubject(
  properties: Record<string, unknown>[] | undefined,
  isCostApproach: boolean,
): Record<string, unknown> | undefined {
  const base = isCostApproach
    ? (properties?.find(p => p.propertyType === 'L' || p.propertyType === 'LSL') ?? properties?.[0])
    : properties?.[0];
  if (!properties || !base) return undefined;

  const overrides: Record<string, number> = {};
  const set = (
    key: string,
    values: (number | undefined)[],
    reduce: (a: number, b: number) => number,
  ) => {
    const present = values.filter((v): v is number => v !== undefined);
    if (present.length) overrides[key] = present.reduce(reduce);
  };
  const add = (a: number, b: number) => a + b;

  set(
    'totalLandAreaInSqWa',
    properties.map(p => num(p.totalLandAreaInSqWa)),
    add,
  );
  set(
    'netLandAreaInSqWa',
    properties.map(p => num(p.netLandAreaInSqWa) ?? num(p.totalLandAreaInSqWa)),
    add,
  );

  set(
    'totalBuildingArea',
    properties.map(p => num(p.totalBuildingArea)),
    add,
  );
  set(
    'buildingAge',
    properties.map(p => num(p.buildingAge)),
    (a, b) => Math.max(a, b),
  );
  const buildings = properties.filter(p => BUILDING_TYPES.has(p.propertyType as string)).length;
  if (buildings) overrides.totalBuilding = buildings;

  return { ...base, ...overrides };
}

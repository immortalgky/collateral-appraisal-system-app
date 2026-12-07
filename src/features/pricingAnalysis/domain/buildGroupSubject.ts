// Property types that carry a building (LS = lease land and building). Condo units (U / LSU) deliberately do not count.
const BUILDING_TYPES = new Set(['B', 'LB', 'LSB', 'LS']);

// 4 dp matches decimal(18,4) storage and still clears float noise (1.37 + 45.65).
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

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
    finish: (n: number) => number = n => n,
  ) => {
    const present = values.filter((v): v is number => v !== undefined);
    if (present.length) overrides[key] = finish(present.reduce(reduce));
  };
  const add = (a: number, b: number) => a + b;

  set(
    'totalLandAreaInSqWa',
    properties.map(p => num(p.totalLandAreaInSqWa)),
    add,
    round4,
  );
  set(
    'netLandAreaInSqWa',
    properties.map(p => num(p.netLandAreaInSqWa) ?? num(p.totalLandAreaInSqWa)),
    add,
    round4,
  );

  set(
    'totalBuildingArea',
    properties.map(p => num(p.totalBuildingArea)),
    add,
    round4,
  );
  set(
    'buildingAge',
    properties.map(p => num(p.buildingAge)),
    (a, b) => Math.max(a, b),
  );
  const buildings = properties.filter(p => BUILDING_TYPES.has(p.propertyType as string)).length;
  // 0 is a real count when the group holds land but no building; condo-only / machinery-only / flat project-model subjects stay unset.
  if (buildings || properties.some(p => p.propertyType === 'L' || p.propertyType === 'LSL'))
    overrides.totalBuilding = buildings;

  return { ...base, ...overrides };
}

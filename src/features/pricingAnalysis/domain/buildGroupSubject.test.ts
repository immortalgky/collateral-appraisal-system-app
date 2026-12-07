import { describe, expect, it } from 'vitest';
import { buildGroupSubject } from './buildGroupSubject';

describe('buildGroupSubject', () => {
  it('sums land areas across plots (net falls back to total per property)', () => {
    const s = buildGroupSubject(
      [
        { propertyType: 'L', totalLandAreaInSqWa: 450, netLandAreaInSqWa: 450 },
        { propertyType: 'L', totalLandAreaInSqWa: '450', netLandAreaInSqWa: null },
      ],
      false,
    );
    expect(s?.totalLandAreaInSqWa).toBe(900);
    expect(s?.netLandAreaInSqWa).toBe(900);
  });

  it('rounds summed areas to 4 decimals (no float noise, keeps storage precision)', () => {
    expect(
      buildGroupSubject([{ propertyType: 'B', totalBuildingArea: 245.375 }], false)
        ?.totalBuildingArea,
    ).toBe(245.375);
    const s = buildGroupSubject(
      [
        { propertyType: 'L', totalLandAreaInSqWa: 1.37, totalBuildingArea: 1.37 },
        { propertyType: 'L', totalLandAreaInSqWa: 45.65, totalBuildingArea: 45.65 },
      ],
      false,
    );
    expect(s).toMatchObject({
      totalLandAreaInSqWa: 47.02,
      netLandAreaInSqWa: 47.02,
      totalBuildingArea: 47.02,
    });
  });

  it('keeps a single property unchanged', () => {
    const p = {
      propertyType: 'LB',
      totalLandAreaInSqWa: 100,
      netLandAreaInSqWa: 0,
      totalBuildingArea: 80,
      buildingAge: 7,
    };
    const s = buildGroupSubject([p], false);
    expect(s).toMatchObject({
      totalLandAreaInSqWa: 100,
      netLandAreaInSqWa: 0,
      totalBuildingArea: 80,
      buildingAge: 7,
      totalBuilding: 1,
    });
  });

  it('takes the max building age and counts building properties', () => {
    const s = buildGroupSubject(
      [
        { propertyType: 'B', buildingAge: 5 },
        { propertyType: 'LB', buildingAge: 12 },
        { propertyType: 'LS' },
        { propertyType: 'U' },
      ],
      false,
    );
    expect(s?.buildingAge).toBe(12);
    expect(s?.totalBuilding).toBe(3);
    expect(
      buildGroupSubject(
        [
          { propertyType: 'B', buildingAge: 5 },
          { propertyType: 'LSB', buildingAge: 12 },
        ],
        false,
      )?.buildingAge,
    ).toBe(12);
  });

  it('leaves a field no property carries at the base value, not 0', () => {
    const s = buildGroupSubject([{ propertyType: 'L', totalLandAreaInSqWa: 10 }], false);
    expect(s).not.toHaveProperty('totalBuildingArea');
    expect(s?.totalBuilding).toBe(0);
    expect(buildGroupSubject([{ totalLandAreaInSqWa: 10 }], false)).not.toHaveProperty(
      'totalBuilding',
    );
    expect(
      buildGroupSubject([{ propertyType: 'L' }, { propertyType: 'MAC' }], false)?.totalBuilding,
    ).toBe(0);
    expect(
      buildGroupSubject([{ propertyType: 'U' }, { propertyType: 'U' }], false),
    ).not.toHaveProperty('totalBuilding');
    const withBase = buildGroupSubject([{ propertyType: 'L', totalBuildingArea: null }], false);
    expect(withBase?.totalBuildingArea).toBeNull();
  });

  it('cost approach picks the land property as base for non-aggregated fields', () => {
    const s = buildGroupSubject(
      [
        { propertyType: 'B', name: 'building' },
        { propertyType: 'LSL', name: 'land' },
      ],
      true,
    );
    expect(s?.name).toBe('land');
    expect(s?.propertyType).toBe('LSL');
    expect(buildGroupSubject(undefined, true)).toBeUndefined();
  });

  it('cost approach aggregates land and building figures like the market approach', () => {
    const props = [
      { propertyType: 'LB', totalLandAreaInSqWa: 50, totalBuildingArea: 80, buildingAge: 9 },
      { propertyType: 'L', totalLandAreaInSqWa: 100, totalBuildingArea: 5, buildingAge: 2 },
    ];
    const cost = buildGroupSubject(props, true);
    const market = buildGroupSubject(props, false);
    const aggregated = {
      totalLandAreaInSqWa: 150,
      netLandAreaInSqWa: 150,
      totalBuildingArea: 85,
      buildingAge: 9,
      totalBuilding: 1,
    };
    expect(cost).toMatchObject(aggregated);
    expect(market).toMatchObject(aggregated);
    expect(cost?.propertyType).toBe('L');
    expect(market?.propertyType).toBe('LB');
  });

  it('cost approach with no land property aggregates over the group (base = first property)', () => {
    const s = buildGroupSubject(
      [
        { propertyType: 'LB', name: 'first', totalLandAreaInSqWa: 100, totalBuildingArea: 80 },
        { propertyType: 'LB', name: 'second', totalLandAreaInSqWa: 50 },
      ],
      true,
    );
    expect(s?.name).toBe('first');
    expect(s?.totalLandAreaInSqWa).toBe(150);
    expect(s?.netLandAreaInSqWa).toBe(150);
    expect(s?.totalBuildingArea).toBe(80);
    expect(s?.totalBuilding).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import {
  countByTarget,
  countUnder,
  DOCUMENTS_PANE,
  PROJECT_PANES,
  filterByKind,
  groupByDay,
  latestOf,
  targetOf,
  entryKind,
  propertyFieldLabel,
  VALUATION_PANE,
  valuationFieldOf,
} from './correctionHistory';

// Local time, so the day boundaries hold in whatever timezone the test runs in.
const at = (day: number, hour: number) => new Date(2026, 8, day, hour).toISOString();
const row = (id: string, appraisalPropertyId: string | null, changedAt: string) => ({
  id,
  appraisalPropertyId,
  changedAt,
});

const rows = [
  row('a', 'p1', at(18, 11)),
  row('b', null, at(29, 9)),
  row('c', 'p1', at(29, 10)),
  row('d', 'p2', at(22, 15)),
];

describe('targetOf', () => {
  it('maps a null property id to the documents entry', () => {
    expect(targetOf(rows[1])).toBe(DOCUMENTS_PANE);
    expect(targetOf(rows[0])).toBe('p1');
  });
});

describe('valuation rows', () => {
  const valuation = {
    ...row('v', null, at(29, 12)),
    propertyType: 'VALUATION',
    changes: [{ field: 'Valuation.InsuranceValue', from: '500', to: '600' }],
  };

  it('belong to the valuation entry, not to the documents entry', () => {
    expect(targetOf(valuation)).toBe(VALUATION_PANE);
    expect(countByTarget([...rows, valuation]).get(VALUATION_PANE)).toBe(1);
    expect(countByTarget([...rows, valuation]).get(DOCUMENTS_PANE)).toBe(1);
    expect(latestOf([...rows, valuation], VALUATION_PANE)?.id).toBe('v');
  });

  it('name their audit paths with the page fields, and leave every other path alone', () => {
    expect(valuationFieldOf('Valuation.InsuranceValue')).toBe('insuranceValue');
    expect(valuationFieldOf('Valuation.ValuationDate')).toBe('valuationDate');
    // A column the page does not show, and a property path with the same field name.
    expect(valuationFieldOf('Valuation.AppraisedValue')).toBeUndefined();
    expect(valuationFieldOf('Building.InsuranceValue')).toBeUndefined();
  });

  it('have their own filter and label, not a document action', () => {
    expect(filterByKind([...rows, valuation], 'valuation').map(r => r.id)).toEqual(['v']);
    expect(filterByKind([...rows, valuation], 'documents').map(r => r.id)).toEqual(['b']);
    expect(entryKind(valuation)).toBe('valuation');
  });
});

describe('countByTarget', () => {
  it('counts rows per property and lumps document rows together', () => {
    expect(countByTarget(rows)).toEqual(
      new Map([
        ['p1', 2],
        [DOCUMENTS_PANE, 1],
        ['p2', 1],
      ]),
    );
  });

  it('is empty for no rows', () => {
    expect(countByTarget([]).size).toBe(0);
  });
});

describe('latestOf', () => {
  it('picks the newest row overall regardless of input order', () => {
    expect(latestOf(rows)?.id).toBe('c');
  });

  it('picks the newest row for one target', () => {
    expect(latestOf(rows, 'p2')?.id).toBe('d');
    expect(latestOf(rows, DOCUMENTS_PANE)?.id).toBe('b');
  });

  it('is undefined when the target has no rows', () => {
    expect(latestOf(rows, 'p9')).toBeUndefined();
    expect(latestOf([])).toBeUndefined();
  });
});

describe('filterByKind', () => {
  it('keeps everything for "all"', () => {
    expect(filterByKind(rows, 'all')).toHaveLength(4);
  });

  it('splits property rows from document rows', () => {
    expect(filterByKind(rows, 'property').map(r => r.id)).toEqual(['a', 'c', 'd']);
    expect(filterByKind(rows, 'documents').map(r => r.id)).toEqual(['b']);
  });
});

describe('groupByDay', () => {
  it('groups newest day first and newest row first within a day', () => {
    const groups = groupByDay(rows);
    expect(groups.map(g => g.items.map(r => r.id))).toEqual([['c', 'b'], ['d'], ['a']]);
    expect(groups.map(g => g.day)).toEqual(['2026-09-29', '2026-09-22', '2026-09-18']);
  });

  it('does not mutate its input', () => {
    const copy = [...rows];
    groupByDay(rows);
    expect(rows).toEqual(copy);
  });

  it('is empty for no rows', () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe('entryKind', () => {
  it('does not call a document row with no changes a notification', () => {
    expect(entryKind({ appraisalPropertyId: null, changes: [] })).not.toBe('notify');
  });

  const doc = (changes: { field: string; from: string | null; to: string | null }[]) => ({
    appraisalPropertyId: null,
    changes,
  });

  it('classifies each kind of row', () => {
    expect(entryKind({ appraisalPropertyId: 'p1', changes: [] })).toBe('property');
    expect(
      entryKind(
        doc([
          { field: 'AppraisalSummary', from: null, to: 'Regeneration requested' },
          { field: 'ExternalNotification', from: null, to: 'LOS' },
        ]),
      ),
    ).toBe('regenerate');
    expect(entryKind(doc([{ field: 'ExternalNotification', from: null, to: 'LOS' }]))).toBe(
      'notify',
    );
    expect(entryKind(doc([{ field: 'D005', from: null, to: 'a.pdf' }]))).toBe('attach');
    expect(entryKind(doc([{ field: 'D007', from: 'old.pdf', to: null }]))).toBe('delete');
    expect(entryKind(doc([{ field: 'D005', from: 'a.pdf', to: 'b.pdf' }]))).toBe('replace');
    // Replace across two types: one key loses its file, the other gains one.
    expect(
      entryKind(
        doc([
          { field: 'D005', from: 'a.pdf', to: null },
          { field: 'D006', from: null, to: 'b.pdf' },
        ]),
      ),
    ).toBe('replace');
  });
});

describe('propertyFieldLabel', () => {
  it('uses the edit form label for the last path segment', () => {
    expect(propertyFieldLabel('Land.LandOffice')).toBe('Land Office');
    expect(propertyFieldLabel('Land.Title[5f1c].TitleNumber')).toBe('Title Number');
  });

  it('keeps DOPA fields apart from their title-address twins', () => {
    expect(propertyFieldLabel('Land.SubDistrict')).toBe('Sub District');
    expect(propertyFieldLabel('Land.DopaSubDistrict')).toBe('Sub District (DOPA)');
  });

  it('humanizes a field no form labels', () => {
    expect(propertyFieldLabel('Land.SomethingNew')).toBe('Something New');
  });

  it('names the table and the row before the column', () => {
    expect(propertyFieldLabel('Land.Titles[#1234].Rai')).toBe('Land titles #1234 · Rai');
    expect(propertyFieldLabel('Titles[#1234].Ngan')).toBe('Land titles #1234 · Ngan');
  });

  it('keeps a business key that contains dots whole', () => {
    expect(propertyFieldLabel('Land.Titles[#12.5].Rai')).toBe('Land titles #12.5 · Rai');
  });

  it('shows a row position as it stands in the audit path, which counts from 1', () => {
    expect(propertyFieldLabel('Land.Deductions[1].AreaInSqWa')).toBe(
      'Land area deductions #1 · Area In Sq Wa',
    );
  });

  it('labels a whole row added or removed by its table and row', () => {
    expect(propertyFieldLabel('Land.Deductions[2]')).toBe('Land area deductions #2');
    expect(propertyFieldLabel('Land.Titles[#1234]')).toBe('Land titles #1234');
  });

  it('names every table on the way to a nested row', () => {
    const path = 'Building.DepreciationDetails[1].DepreciationPeriods[2].DepreciationPerYear';
    expect(propertyFieldLabel(path)).toBe('Depreciation #1 · Periods #2 · Depreciation Per Year');
  });

  it('ignores the row id older audit rows recorded', () => {
    expect(propertyFieldLabel('Land.Title[5f1c-0a].Rai')).toBe('Rai');
  });

  it('keeps the DOPA suffix on a column inside a row', () => {
    expect(propertyFieldLabel('Land.Titles[#1].DopaSubDistrict')).toBe(
      'Land titles #1 · Sub District (DOPA)',
    );
  });
});

describe('project entries', () => {
  const project = (id: string, propertyType: string, targetId: string | null = null) => ({
    id,
    appraisalPropertyId: null,
    propertyType,
    targetId,
    changedAt: at(20, 9),
  });
  const projectRows = [
    project('i', 'PROJECT'),
    project('m1', 'PROJECT_MODEL', 'model-1'),
    project('m2', 'PROJECT_MODEL', 'model-2'),
    project('u', 'PROJECT_UNIT_PRICE'),
    { ...row('doc', null, at(20, 10)), propertyType: 'DOCUMENT' },
  ];

  it('maps each project row to its rail entry, a model or tower to its own row', () => {
    expect(projectRows.map(targetOf)).toEqual([
      PROJECT_PANES.info,
      `${PROJECT_PANES.models}:model-1`,
      `${PROJECT_PANES.models}:model-2`,
      PROJECT_PANES.unitPrice,
      DOCUMENTS_PANE,
    ]);
  });

  it('counts a list entry with every row under it', () => {
    const counts = countByTarget(projectRows);
    expect(countUnder(counts, PROJECT_PANES.models)).toBe(2);
    expect(countUnder(counts, PROJECT_PANES.towers)).toBe(0);
    expect(countUnder(counts, PROJECT_PANES.info)).toBe(1);
  });

  it('filters project rows apart from property and document rows', () => {
    expect(filterByKind(projectRows, 'project').map(r => r.id)).toEqual(['i', 'm1', 'm2', 'u']);
    expect(filterByKind(projectRows, 'documents').map(r => r.id)).toEqual(['doc']);
    expect(filterByKind(projectRows, 'property')).toEqual([]);
  });

  it('labels a project row as a project correction', () => {
    expect(
      entryKind({ appraisalPropertyId: null, propertyType: 'PROJECT_LAND', changes: [] }),
    ).toBe('project');
  });

  it('names a row keyed by unit or model', () => {
    expect(propertyFieldLabel('UnitPrices.#12 A-101.IsCorner')).toBe(
      'Unit Prices #12 A-101 · Is Corner',
    );
  });

  it('keeps a row key that holds dots or brackets whole', () => {
    expect(propertyFieldLabel('Assumption.ModelAssumptions.#Type 2.5.CoverageAmount')).toBe(
      'Model Assumptions #Type 2.5 · Coverage Amount',
    );
    expect(propertyFieldLabel('UnitPrices.#12 A[2].5.IsCorner')).toBe(
      'Unit Prices #12 A[2].5 · Is Corner',
    );
  });
});

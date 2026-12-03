import { describe, expect, it } from 'vitest';
import { compareMachines } from './machineOrder';

const names = (rows: { n: string; registrationStatus?: boolean; sequenceInGroup?: number }[]) =>
  [...rows].sort(compareMachines).map(r => r.n);

describe('compareMachines', () => {
  it('puts registered machines first, then the group order inside each bucket', () => {
    // The API lists them in no particular order.
    const rows = [
      { n: 'บด', registrationStatus: false, sequenceInGroup: 12 },
      { n: 'ฉีด 380', registrationStatus: true, sequenceInGroup: 3 },
      { n: 'อัดลม', registrationStatus: false, sequenceInGroup: 10 },
      { n: 'ฉีด 160', registrationStatus: true, sequenceInGroup: 1 },
      { n: 'หุ่นยนต์', registrationStatus: false, sequenceInGroup: 7 },
      { n: 'ไฟฟ้า 180', registrationStatus: true, sequenceInGroup: 5 },
    ];
    expect(names(rows)).toEqual(['ฉีด 160', 'ฉีด 380', 'ไฟฟ้า 180', 'หุ่นยนต์', 'อัดลม', 'บด']);
  });

  it('follows the group order even when it interleaves registered and not', () => {
    expect(
      names([
        { n: 'b', registrationStatus: false, sequenceInGroup: 1 },
        { n: 'a', registrationStatus: true, sequenceInGroup: 2 },
      ]),
    ).toEqual(['a', 'b']);
  });

  it('is stable for ties, and puts a machine with no sequence last in its bucket', () => {
    expect(
      names([
        { n: 'x', registrationStatus: true },
        { n: 'y', registrationStatus: true, sequenceInGroup: 1 },
        { n: 'z', registrationStatus: true },
      ]),
    ).toEqual(['y', 'x', 'z']);
    // A missing or null status reads as not registered.
    expect(
      names([
        { n: 'p', sequenceInGroup: 1 },
        { n: 'q', registrationStatus: true, sequenceInGroup: 2 },
      ]),
    ).toEqual(['q', 'p']);
  });
});
